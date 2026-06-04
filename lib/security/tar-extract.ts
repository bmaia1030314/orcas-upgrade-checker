import { extract as tarExtract } from 'tar-stream';
import { Readable } from 'stream';
import { gunzipSync } from 'zlib';
import { isTextContent } from '@/lib/azure/log-content';
import { InvalidRequestError, PayloadTooLargeError } from './request-limits';

const MAX_TOTAL_EXTRACTED_BYTES = 16 * 1024 * 1024; // 16 MB
const MAX_ENTRY_BYTES = 8 * 1024 * 1024; // 8 MB
const MAX_ENTRIES = 200;

export async function extractTarGzTextSafely(gzBuffer: Buffer): Promise<string> {
  const tarBuffer = gunzipSync(gzBuffer);

  return new Promise((resolve, reject) => {
    const extractor = tarExtract();
    const parts: string[] = [];
    let totalExtractedBytes = 0;
    let entryCount = 0;
    let failed = false;

    const fail = (error: Error) => {
      if (failed) {
        return;
      }
      failed = true;
      reject(error);
    };

    extractor.on('entry', (header, stream, next) => {
      if (failed) {
        stream.resume();
        return;
      }

      entryCount += 1;
      if (entryCount > MAX_ENTRIES) {
        fail(new InvalidRequestError(`Archive contains too many entries (max ${MAX_ENTRIES}).`));
        stream.resume();
        return;
      }

      if (header.type !== 'file' || !header.name) {
        stream.resume();
        return;
      }

      const chunks: Buffer[] = [];
      let entryBytes = 0;

      stream.on('data', (chunk: Buffer) => {
        if (failed) {
          return;
        }

        entryBytes += chunk.byteLength;
        totalExtractedBytes += chunk.byteLength;

        if (entryBytes > MAX_ENTRY_BYTES) {
          fail(new PayloadTooLargeError(`Archive entry '${header.name}' exceeds ${MAX_ENTRY_BYTES} bytes.`));
          stream.destroy();
          return;
        }

        if (totalExtractedBytes > MAX_TOTAL_EXTRACTED_BYTES) {
          fail(
            new PayloadTooLargeError(
              `Archive extracted data exceeds ${MAX_TOTAL_EXTRACTED_BYTES} bytes.`,
            ),
          );
          stream.destroy();
          return;
        }

        chunks.push(chunk);
      });

      stream.on('end', () => {
        if (failed) {
          return;
        }

        const raw = Buffer.concat(chunks);
        if (isTextContent(raw)) {
          const content = raw
            .toString('utf-8')
            .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, '');
          parts.push(`=== ${header.name} ===\n${content}`);
        } else {
          parts.push(`=== ${header.name} === [binary file, ${raw.length} bytes — skipped]`);
        }

        next();
      });

      stream.on('error', fail);
    });

    extractor.on('finish', () => {
      if (!failed) {
        resolve(parts.join('\n\n'));
      }
    });

    extractor.on('error', fail);

    Readable.from(tarBuffer).pipe(extractor);
  });
}
