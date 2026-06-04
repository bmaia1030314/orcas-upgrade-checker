import { NextRequest, NextResponse } from 'next/server';
import { AzureResourceGraphService } from '@/lib/azure/resource-graph';
import { authorizeSubscriptionsPermission, toAuthorizationResponse } from '@/lib/auth/authorization';
import type { ServerListResponse, ApiResponse } from '@/types/azure';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const subscriptionIds = searchParams.get('subscriptionIds');

    if (!subscriptionIds) {
      return NextResponse.json(
        { error: 'Missing required query parameter: subscriptionIds' } satisfies ApiResponse<never>,
        { status: 400 }
      );
    }

    const ids = subscriptionIds.split(',').map((id) => id.trim()).filter(Boolean);
    if (ids.length === 0) {
      return NextResponse.json(
        { error: 'subscriptionIds must contain at least one subscription ID' } satisfies ApiResponse<never>,
        { status: 400 }
      );
    }

    const authorization = await authorizeSubscriptionsPermission(ids, 'canRead');
    const authorizationResponse = toAuthorizationResponse(authorization);
    if (authorizationResponse) {
      return authorizationResponse;
    }

    const service = new AzureResourceGraphService();
    const servers = await service.discoverPostgreSQLServers(ids);

    return NextResponse.json({
      data: { servers },
    } satisfies ApiResponse<ServerListResponse>, {
      headers: { 'Cache-Control': 'private, no-cache' },
    });
  } catch (err) {
    console.error('GET /api/servers error:', err);
    const message = err instanceof Error ? err.message : 'Failed to discover servers';
    const isAuthError = message.includes('az login') || message.includes('CredentialUnavailable') || message.includes('authentication');
    return NextResponse.json(
      {
        error: isAuthError
          ? "Not connected to Azure. Run 'az login' first."
          : message,
      } satisfies ApiResponse<never>,
      { status: isAuthError ? 401 : 500 }
    );
  }
}
