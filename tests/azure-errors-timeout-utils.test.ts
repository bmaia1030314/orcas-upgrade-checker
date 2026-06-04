import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  AzureRequestTimeoutError,
  createAbortTimeout,
  rethrowAbortAsTimeout,
} from '@/lib/azure/errors';

describe('azure timeout utilities', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('aborts when timeout elapses', async () => {
    vi.useFakeTimers();
    const timeout = createAbortTimeout(25);

    expect(timeout.controller.signal.aborted).toBe(false);

    await vi.advanceTimersByTimeAsync(25);
    expect(timeout.controller.signal.aborted).toBe(true);
  });

  it('does not abort when timeout is cleared early', async () => {
    vi.useFakeTimers();
    const timeout = createAbortTimeout(25);

    timeout.clear();
    await vi.advanceTimersByTimeAsync(25);

    expect(timeout.controller.signal.aborted).toBe(false);
  });

  it('rethrows timeout error for abort failures', () => {
    const abortError = new Error('aborted');
    abortError.name = 'AbortError';
    const timeoutError = new AzureRequestTimeoutError('listing Azure subscriptions', 30_000);

    try {
      rethrowAbortAsTimeout(abortError, timeoutError);
      throw new Error('Expected timeout throw');
    } catch (error) {
      expect(error).toBe(timeoutError);
    }
  });

  it('rethrows the original error for non-abort failures', () => {
    const originalError = new Error('network down');
    const timeoutError = new AzureRequestTimeoutError('listing Azure subscriptions', 30_000);

    try {
      rethrowAbortAsTimeout(originalError, timeoutError);
      throw new Error('Expected original throw');
    } catch (error) {
      expect(error).toBe(originalError);
    }
  });
});
