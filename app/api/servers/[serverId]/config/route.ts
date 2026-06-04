import { NextRequest, NextResponse } from 'next/server';
import { AzureServerConfigService } from '@/lib/azure/server-config';
import { parseResourceId } from '@/lib/azure/utils';
import { authorizeSubscriptionPermission, toAuthorizationResponse } from '@/lib/auth/authorization';
import { toAzureApiErrorResponse } from '@/lib/api/azure-route-errors';
import type { ServerConfiguration, ApiResponse } from '@/types/azure';

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ serverId: string }> }
) {
  try {
    const { serverId } = await params;
    const resourceId = decodeURIComponent(serverId);
    const { subscriptionId } = parseResourceId(resourceId);

    const authorization = await authorizeSubscriptionPermission(subscriptionId, 'canRead');
    const authorizationResponse = toAuthorizationResponse(authorization);
    if (authorizationResponse) {
      return authorizationResponse;
    }

    const service = new AzureServerConfigService();
    const config = await service.getServerConfiguration(resourceId);

    return NextResponse.json({
      data: config,
    } satisfies ApiResponse<ServerConfiguration>);
  } catch (err) {
    console.error('GET /api/servers/[serverId]/config error:', err);
    return toAzureApiErrorResponse(err, 'Failed to get server configuration');
  }
}
