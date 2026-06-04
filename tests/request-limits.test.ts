import { describe, expect, it } from 'vitest';
import {
  InvalidRequestError,
  PayloadTooLargeError,
  readJsonFromStreamWithLimit,
  readStreamBufferWithLimit,
} from '@/lib/security/request-limits';

function streamFromChunks(chunks: Uint8Array[]): ReadableStream<Uint8Array> {
  return new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks) {
        controller.enqueue(chunk);
      }
      controller.close();
    },
  });
}

describe('readStreamBufferWithLimit', () => {
  it('returns stream content when under limit', async () => {
    const stream = streamFromChunks([
      new TextEncoder().encode('hello'),
      new TextEncoder().encode(' world'),
    ]);

    const result = await readStreamBufferWithLimit(stream, 1024, 'Payload');

    expect(result.toString('utf-8')).toBe('hello world');
  });

  it('throws PayloadTooLargeError when exceeding limit', async () => {
    const stream = streamFromChunks([new Uint8Array(10)]);

    await expect(readStreamBufferWithLimit(stream, 5, 'Payload')).rejects.toBeInstanceOf(
      PayloadTooLargeError,
    );
  });
});

describe('readJsonFromStreamWithLimit', () => {
  it('parses valid JSON body', async () => {
    const stream = streamFromChunks([new TextEncoder().encode('{"content":"ok"}')]);

    const result = await readJsonFromStreamWithLimit<{ content: string }>(stream, 1024);

    expect(result).toEqual({ content: 'ok' });
  });

  it('throws InvalidRequestError for invalid JSON', async () => {
    const stream = streamFromChunks([new TextEncoder().encode('{invalid')]);

    await expect(readJsonFromStreamWithLimit(stream, 1024)).rejects.toBeInstanceOf(
      InvalidRequestError,
    );
  });
});
