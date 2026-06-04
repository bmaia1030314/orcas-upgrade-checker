import { NextResponse } from 'next/server';
import { AzureSubscriptionService } from '@/lib/azure/subscriptions';
import {
  isAzureAuthenticationFailure,
  isAzureTimeoutFailure,
} from '@/lib/azure/errors';
import type { SubscriptionListResponse, ApiResponse } from '@/types/azure';

export async function GET() {
  try {
    const service = new AzureSubscriptionService();
    const subscriptions = await service.listSubscriptions();

    return NextResponse.json({
      data: { subscriptions },
    } satisfies ApiResponse<SubscriptionListResponse>);
  } catch (err) {
    console.error('GET /api/subscriptions error:', err);

    const message = err instanceof Error ? err.message : 'Failed to list subscriptions';
    const isAuthError = isAzureAuthenticationFailure(err);
    const isTimeoutError = isAzureTimeoutFailure(err);

    return NextResponse.json(
      {
        error: isAuthError
          ? "Unable to authenticate with Azure quickly enough. Run 'az login' and ensure Azure CLI responds, then refresh."
          : isTimeoutError
            ? 'Azure is taking too long to respond. Please retry in a moment.'
            : message,
      } satisfies ApiResponse<never>,
      { status: isAuthError ? 401 : isTimeoutError ? 504 : 500 }
    );
  }
}
