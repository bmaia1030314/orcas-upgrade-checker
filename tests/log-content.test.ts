import { describe, expect, it } from 'vitest';
import { isTextContent } from '@/lib/azure/log-content';

describe('isTextContent', () => {
  it('returns true for utf-8 text buffers', () => {
    const input = Buffer.from('Upgrade started\nAll checks passed\n', 'utf-8');

    expect(isTextContent(input)).toBe(true);
  });

  it('returns false for binary-like buffers with many control bytes', () => {
    const input = Buffer.from([0, 1, 2, 3, 4, 5, 6, 7, 8, 127, 128, 129, 130]);

    expect(isTextContent(input)).toBe(false);
  });
});
