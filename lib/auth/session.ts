import { AzureCliCredential } from "@azure/identity";
import type { TokenCredential } from "@azure/identity";
import {
  createAbortTimeout,
  AzureAuthenticationError,
  AzureAuthTimeoutError,
  rethrowAbortAsTimeout,
} from '@/lib/azure/errors';

const DEFAULT_SCOPES = ["https://management.azure.com/.default"];
export const DEFAULT_TOKEN_TIMEOUT_MS = 25_000;

let _credential: AzureCliCredential | null = null;

/**
 * Returns a shared AzureCliCredential singleton.
 * Uses `az login` tokens directly — skips slow probes for env vars, managed identity, VS Code, etc.
 */
export function getCredential(): TokenCredential {
  if (!_credential) {
    _credential = new AzureCliCredential();
  }
  return _credential;
}

/**
 * Gets a bearer token string from AzureCliCredential.
 * Falls back to the ARM management scope if none is provided.
 */
export async function getAccessToken(
  scopes: string[] = DEFAULT_SCOPES,
  options?: { timeoutMs?: number }
): Promise<string> {
  const credential = getCredential();
  const timeoutMs = options?.timeoutMs ?? DEFAULT_TOKEN_TIMEOUT_MS;
  const timeout = createAbortTimeout(timeoutMs);

  try {
    const tokenResponse = await credential.getToken(scopes, {
      abortSignal: timeout.controller.signal,
    });

    if (!tokenResponse) {
      throw new AzureAuthenticationError("Failed to acquire Azure access token. Run 'az login' first.");
    }
    return tokenResponse.token;
  } catch (error) {
    rethrowAbortAsTimeout(error, new AzureAuthTimeoutError(timeoutMs));
  } finally {
    timeout.clear();
  }
}

/**
 * Tests whether az login credentials are valid by attempting to get a token.
 */
export async function validateAzureConnection(): Promise<{
  connected: boolean;
  error?: string;
}> {
  try {
    await getAccessToken();
    return { connected: true };
  } catch (err) {
    return {
      connected: false,
      error:
        err instanceof Error
          ? err.message
          : "Failed to authenticate with Azure — run `az login` first",
    };
  }
}
