export const AZURE_NOT_CONNECTED_MESSAGE = "Not connected to Azure. Run 'az login' first.";
export const AZURE_TIMEOUT_MESSAGE = 'Azure is taking too long to respond. Please retry in a moment.';

export function toErrorMessage(error: unknown, fallback = ''): string {
  if (error instanceof Error) {
    return error.message;
  }

  if (typeof error === 'string') {
    return error;
  }

  if (error === null || error === undefined) {
    return fallback;
  }

  return String(error);
}

export function isAbortError(error: unknown): boolean {
  return (
    (error instanceof DOMException && error.name === 'AbortError') ||
    (error instanceof Error && error.name === 'AbortError')
  );
}

export function createAbortTimeout(timeoutMs: number): {
  controller: AbortController;
  clear: () => void;
} {
  const controller = new AbortController();
  const timeoutHandle = setTimeout(() => {
    controller.abort();
  }, timeoutMs);

  return {
    controller,
    clear: () => {
      clearTimeout(timeoutHandle);
    },
  };
}

export function rethrowAbortAsTimeout(error: unknown, timeoutError: Error): never {
  if (isAbortError(error)) {
    throw timeoutError;
  }

  throw error;
}

export class AzureAuthenticationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AzureAuthenticationError';
  }
}

export class AzureAuthTimeoutError extends AzureAuthenticationError {
  readonly timeoutMs: number;

  constructor(timeoutMs: number) {
    super(
      `Timed out while acquiring Azure access token after ${Math.round(
        timeoutMs / 1000,
      )}s. Ensure Azure CLI is responsive and run 'az login'.`,
    );
    this.name = 'AzureAuthTimeoutError';
    this.timeoutMs = timeoutMs;
  }
}

export class AzureRequestTimeoutError extends Error {
  readonly timeoutMs: number;
  readonly operation: string;

  constructor(operation: string, timeoutMs: number) {
    super(`Timed out while ${operation} after ${Math.round(timeoutMs / 1000)}s.`);
    this.name = 'AzureRequestTimeoutError';
    this.operation = operation;
    this.timeoutMs = timeoutMs;
  }
}

export function isAzureAuthenticationFailure(error: unknown): boolean {
  if (error instanceof AzureAuthenticationError || error instanceof AzureAuthTimeoutError) {
    return true;
  }

  const normalized = toErrorMessage(error).toLowerCase();
  return (
    normalized.includes('az login') ||
    normalized.includes('credentialunavailable') ||
    normalized.includes('authentication') ||
    normalized.includes('acquiring azure access token') ||
    normalized.includes('azure cli is responsive')
  );
}

export function isAzureTimeoutFailure(error: unknown): boolean {
  if (error instanceof AzureAuthTimeoutError || error instanceof AzureRequestTimeoutError) {
    return true;
  }

  const normalized = toErrorMessage(error).toLowerCase();
  return normalized.includes('timed out') || normalized.includes('timeout');
}
