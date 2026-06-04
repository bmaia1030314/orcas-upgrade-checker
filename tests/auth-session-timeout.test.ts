import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const getTokenMock = vi.fn();

vi.mock('@azure/identity', () => {
  class AzureCliCredential {
    getToken(...args: unknown[]) {
      return getTokenMock(...args);
    }
  }

  return { AzureCliCredential };
});

describe('getAccessToken', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.resetModules();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('returns the token and passes an abort signal', async () => {
    getTokenMock.mockResolvedValue({ token: 'token-123' });

    const { getAccessToken } = await import('@/lib/auth/session');
    const token = await getAccessToken();

    expect(token).toBe('token-123');
    expect(getTokenMock).toHaveBeenCalledWith(
      ['https://management.azure.com/.default'],
      expect.objectContaining({
        abortSignal: expect.any(AbortSignal),
      }),
    );
  });

  it('throws AzureAuthTimeoutError when token acquisition aborts on timeout', async () => {
    vi.useFakeTimers();

    getTokenMock.mockImplementation(
      (_scopes: unknown, options?: { abortSignal?: AbortSignal }) =>
        new Promise((_resolve, reject) => {
          options?.abortSignal?.addEventListener('abort', () => {
            const abortError = new Error('Aborted by timeout');
            abortError.name = 'AbortError';
            reject(abortError);
          });
        }),
    );

    const { getAccessToken } = await import('@/lib/auth/session');
    const { AzureAuthTimeoutError } = await import('@/lib/azure/errors');
    const tokenPromise = getAccessToken(undefined, { timeoutMs: 5 });
    const timeoutAssertion = expect(tokenPromise).rejects.toBeInstanceOf(AzureAuthTimeoutError);

    await vi.advanceTimersByTimeAsync(5);
    await timeoutAssertion;
  });
});
