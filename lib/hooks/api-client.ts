type ErrorResponse = {
  error?: string;
  message?: string;
};

type ApiEnvelope<T> = {
  data: T;
};

export function buildServerApiPath(serverId: string): string {
  return `/api/servers/${encodeURIComponent(serverId)}`;
}

export function buildServerApiEndpoint(serverId: string, suffix: string): string {
  return `${buildServerApiPath(serverId)}${suffix}`;
}

async function throwApiError(response: Response, fallbackMessage: string): Promise<never> {
  let message = fallbackMessage;
  try {
    const body = (await response.json()) as ErrorResponse;
    message = body.error ?? body.message ?? fallbackMessage;
  } catch {
    // Keep fallback message when response body is not JSON.
  }
  throw new Error(message);
}

export async function fetchApiEnvelope<T>(
  url: string,
  init?: RequestInit,
  fallbackMessage = 'Request failed',
): Promise<T> {
  const response = await fetch(url, init);
  if (!response.ok) {
    await throwApiError(response, fallbackMessage);
  }
  const json = (await response.json()) as ApiEnvelope<T>;
  return json.data;
}

export async function fetchApiText(
  url: string,
  fallbackMessage = 'Request failed',
): Promise<string> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 120_000); // 2 min — log files can be large

  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) {
      await throwApiError(response, fallbackMessage);
    }
    return await response.text();
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error('Request timed out. The server took too long to respond.');
    }
    throw err;
  } finally {
    clearTimeout(timeoutId);
  }
}
