import { describe, expect, it } from 'vitest';
import { isHttpsUrl } from '@/lib/security/remote-url';

describe('isHttpsUrl', () => {
  it('accepts https URLs', () => {
    expect(isHttpsUrl('https://example.com/file.log')).toBe(true);
  });

  it('rejects non-https URLs', () => {
    expect(isHttpsUrl('http://example.com/file.log')).toBe(false);
    expect(isHttpsUrl('file:///tmp/file.log')).toBe(false);
  });

  it('rejects invalid URLs', () => {
    expect(isHttpsUrl('not a url')).toBe(false);
  });
});
