import { beforeEach, describe, expect, it, vi } from 'vitest';

const azureCliCredentialCtorMock = vi.fn();
const getTokenMock = vi.fn();

vi.mock('@azure/identity', () => {
  class AzureCliCredential {
    constructor() {
      azureCliCredentialCtorMock();
    }

    getToken(...args: unknown[]) {
      return getTokenMock(...args);
    }
  }

  return { AzureCliCredential };
});

async function loadSessionModule() {
  vi.resetModules();
  return import('@/lib/auth/session');
}

describe('auth session helpers', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useRealTimers();
  });

  it('reuses a singleton Azure CLI credential instance', async () => {
    const { getCredential } = await loadSessionModule();

    const first = getCredential();
    const second = getCredential();

    expect(first).toBe(second);
    expect(azureCliCredentialCtorMock).toHaveBeenCalledTimes(1);
  });

  it('returns token string when Azure CLI credential resolves', async () => {
    const { getAccessToken } = await loadSessionModule();
    getTokenMock.mockResolvedValueOnce({ token: 'token-123' });

    await expect(getAccessToken(['scope-a'])).resolves.toBe('token-123');
    expect(getTokenMock).toHaveBeenCalledWith(
      ['scope-a'],
      expect.objectContaining({
        abortSignal: expect.any(AbortSignal),
      }),
    );
  });

  it('throws an authentication error when token response is empty', async () => {
    const { getAccessToken } = await loadSessionModule();
    getTokenMock.mockResolvedValueOnce(null);

    await expect(getAccessToken()).rejects.toMatchObject({
      name: 'AzureAuthenticationError',
    });
  });

  it('fails with timeout error when token request exceeds timeout', async () => {
    vi.useFakeTimers();
    const { getAccessToken } = await loadSessionModule();
    getTokenMock.mockImplementation((_: unknown, options?: { abortSignal?: AbortSignal }) => {
      return new Promise((_, reject) => {
        options?.abortSignal?.addEventListener('abort', () => {
          const abortError = new Error('aborted');
          abortError.name = 'AbortError';
          reject(abortError);
        });
      });
    });

    const tokenPromise = getAccessToken(undefined, { timeoutMs: 50 });
    const rejectionAssertion = expect(tokenPromise).rejects.toMatchObject({
      name: 'AzureAuthTimeoutError',
      timeoutMs: 50,
    });

    await vi.advanceTimersByTimeAsync(50);
    await rejectionAssertion;
  });

  it('returns connected false with explicit error when validation fails', async () => {
    const { validateAzureConnection } = await loadSessionModule();
    getTokenMock.mockRejectedValueOnce(new Error("Run 'az login' first"));

    await expect(validateAzureConnection()).resolves.toEqual({
      connected: false,
      error: "Run 'az login' first",
    });
  });
});
