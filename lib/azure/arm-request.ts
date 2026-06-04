import {
  createAbortTimeout,
  AzureRequestTimeoutError,
  rethrowAbortAsTimeout,
} from '@/lib/azure/errors';

export const DEFAULT_ARM_REQUEST_TIMEOUT_MS = 30_000;

interface AzureArmRequestOptions extends Omit<RequestInit, 'headers'> {
  token: string;
  operation: string;
  timeoutMs?: number;
  headers?: HeadersInit;
}

function toAzureRequestHeaders(token: string, headers?: HeadersInit): Headers {
  const merged = new Headers(headers);
  if (!merged.has('Authorization')) {
    merged.set('Authorization', `Bearer ${token}`);
  }
  if (!merged.has('Content-Type')) {
    merged.set('Content-Type', 'application/json');
  }
  return merged;
}

export async function fetchAzureArm(
  url: string,
  {
    token,
    operation,
    timeoutMs = DEFAULT_ARM_REQUEST_TIMEOUT_MS,
    headers,
    ...init
  }: AzureArmRequestOptions,
): Promise<Response> {
  const timeout = createAbortTimeout(timeoutMs);

  try {
    return await fetch(url, {
      ...init,
      signal: timeout.controller.signal,
      headers: toAzureRequestHeaders(token, headers),
    });
  } catch (error) {
    rethrowAbortAsTimeout(error, new AzureRequestTimeoutError(operation, timeoutMs));
  } finally {
    timeout.clear();
  }
}

export async function throwForAzureArmResponse(
  response: Response,
  errorPrefix: string,
): Promise<void> {
  if (response.ok) {
    return;
  }

  const body = await response.text().catch(() => '');
  const bodySuffix = body ? ` — ${body}` : '';
  throw new Error(`${errorPrefix}: ${response.status} ${response.statusText}${bodySuffix}`);
}
