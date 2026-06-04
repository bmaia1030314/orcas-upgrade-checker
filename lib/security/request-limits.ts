export class PayloadTooLargeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PayloadTooLargeError';
  }
}

export class InvalidRequestError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidRequestError';
  }
}

export async function readStreamBufferWithLimit(
  stream: ReadableStream<Uint8Array> | null,
  maxBytes: number,
  payloadName = 'Payload',
): Promise<Buffer> {
  if (!stream) {
    return Buffer.alloc(0);
  }

  const reader = stream.getReader();
  const chunks: Buffer[] = [];
  let totalBytes = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) {
      break;
    }

    const chunk = Buffer.from(value);
    totalBytes += chunk.byteLength;

    if (totalBytes > maxBytes) {
      throw new PayloadTooLargeError(`${payloadName} exceeds ${maxBytes} bytes.`);
    }

    chunks.push(chunk);
  }

  return Buffer.concat(chunks);
}

export async function readJsonFromStreamWithLimit<T>(
  stream: ReadableStream<Uint8Array> | null,
  maxBytes: number,
): Promise<T> {
  const body = await readStreamBufferWithLimit(stream, maxBytes, 'Request body');

  if (body.length === 0) {
    throw new InvalidRequestError('Request body is required.');
  }

  try {
    return JSON.parse(body.toString('utf-8')) as T;
  } catch {
    throw new InvalidRequestError('Request body must be valid JSON.');
  }
}
