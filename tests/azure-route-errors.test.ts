import { describe, expect, it } from 'vitest';
import {
  apiErrorResponse,
  resolveErrorMessage,
  toAzureApiErrorResponse,
} from '@/lib/api/azure-route-errors';
import {
  AZURE_NOT_CONNECTED_MESSAGE,
  AZURE_TIMEOUT_MESSAGE,
  AzureAuthenticationError,
  AzureRequestTimeoutError,
} from '@/lib/azure/errors';

describe('azure route error helpers', () => {
  it('builds explicit api error response payloads', async () => {
    const response = apiErrorResponse('Bad request', 400);

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({ error: 'Bad request' });
  });

  it('maps Azure authentication failures to 401 with stable message', async () => {
    const response = toAzureApiErrorResponse(
      new AzureAuthenticationError('token unavailable'),
      'fallback',
    );

    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toEqual({
      error: AZURE_NOT_CONNECTED_MESSAGE,
    });
  });

  it('maps Azure timeout failures to 504 with stable message', async () => {
    const response = toAzureApiErrorResponse(
      new AzureRequestTimeoutError('listing subscriptions', 30_000),
      'fallback',
    );

    expect(response.status).toBe(504);
    await expect(response.json()).resolves.toEqual({
      error: AZURE_TIMEOUT_MESSAGE,
    });
  });

  it('keeps non-Azure errors as 500 with fallback-aware message', async () => {
    const response = toAzureApiErrorResponse(new Error('boom'), 'fallback');

    expect(response.status).toBe(500);
    await expect(response.json()).resolves.toEqual({ error: 'boom' });
  });

  it('resolves error messages safely for unknown values', () => {
    expect(resolveErrorMessage(null, 'fallback')).toBe('fallback');
    expect(resolveErrorMessage(undefined, 'fallback')).toBe('fallback');
    expect(resolveErrorMessage('explicit', 'fallback')).toBe('explicit');
  });
});
