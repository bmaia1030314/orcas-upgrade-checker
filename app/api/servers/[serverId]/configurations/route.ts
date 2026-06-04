import { NextRequest, NextResponse } from 'next/server';
import { listParameters } from '@/lib/azure/configurations';
import { parseResourceId } from '@/lib/azure/utils';
import { authorizeSubscriptionPermission, toAuthorizationResponse } from '@/lib/auth/authorization';
import { toAzureApiErrorResponse } from '@/lib/api/azure-route-errors';
import type { ApiResponse, ServerParameter } from '@/types/azure';

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ serverId: string }> }
) {
  try {
    const { serverId } = await params;
    const resourceId = decodeURIComponent(serverId);
    const { subscriptionId, resourceGroup, serverName, databaseType } = parseResourceId(resourceId);

    const authorization = await authorizeSubscriptionPermission(subscriptionId, 'canRead');
    const authorizationResponse = toAuthorizationResponse(authorization);
    if (authorizationResponse) {
      return authorizationResponse;
    }

    const parameters = await listParameters(subscriptionId, resourceGroup, serverName);

    return NextResponse.json({
      data: parameters,
      databaseType,
    } satisfies ApiResponse<ServerParameter[]> & { databaseType: string });
  } catch (err) {
    console.error('GET /api/servers/[serverId]/configurations error:', err);
    return toAzureApiErrorResponse(err, 'Failed to list server parameters');
  }
}
