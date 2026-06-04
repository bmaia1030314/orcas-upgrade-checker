/** Check if a buffer looks like printable text (allow some non-printable for newlines/tabs). */
export function isTextContent(buf: Buffer): boolean {
  const sample = buf.subarray(0, Math.min(buf.length, 512));
  let nonPrintable = 0;

  for (let i = 0; i < sample.length; i++) {
    const b = sample[i];
    // Allow tab (9), newline (10), carriage return (13), and printable ASCII (32-126)
    // Also allow common UTF-8 continuation bytes (128-255)
    if (b < 9 || (b > 13 && b < 32) || b === 127) {
      nonPrintable++;
    }
  }

  // If more than 10% is non-printable control chars, treat as binary
  return sample.length === 0 || nonPrintable / sample.length < 0.1;
}
