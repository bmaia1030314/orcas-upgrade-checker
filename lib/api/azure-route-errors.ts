import { NextResponse } from 'next/server';
import {
  AZURE_NOT_CONNECTED_MESSAGE,
  AZURE_TIMEOUT_MESSAGE,
  isAzureAuthenticationFailure,
  isAzureTimeoutFailure,
  toErrorMessage,
} from '@/lib/azure/errors';
import type { ApiResponse } from '@/types/azure';

export const NO_STORE_CACHE_HEADERS = {
  'Cache-Control': 'no-cache, no-store, must-revalidate',
} as const;

export function apiErrorResponse(
  error: string,
  status: number,
): NextResponse<ApiResponse<never>> {
  return NextResponse.json(
    { error } satisfies ApiResponse<never>,
    { status },
  );
}

export function resolveErrorMessage(error: unknown, fallbackMessage: string): string {
  const resolved = toErrorMessage(error, fallbackMessage);
  return resolved || fallbackMessage;
}

export function toAzureApiErrorResponse(
  error: unknown,
  fallbackMessage: string,
): NextResponse<ApiResponse<never>> {
  if (isAzureAuthenticationFailure(error)) {
    return apiErrorResponse(AZURE_NOT_CONNECTED_MESSAGE, 401);
  }

  if (isAzureTimeoutFailure(error)) {
    return apiErrorResponse(AZURE_TIMEOUT_MESSAGE, 504);
  }

  return apiErrorResponse(resolveErrorMessage(error, fallbackMessage), 500);
}
