import { NextRequest, NextResponse } from 'next/server';
import { parseResourceId } from '@/lib/azure/utils';
import { authorizeSubscriptionPermission, toAuthorizationResponse } from '@/lib/auth/authorization';
import { runMySQLUpgradeChecks } from '@/lib/azure/mysql-upgrade-readiness';
import { NO_STORE_CACHE_HEADERS, apiErrorResponse, toAzureApiErrorResponse } from '@/lib/api/azure-route-errors';
import type { UpgradeReadinessReport, ApiResponse } from '@/types/azure';

/** GET /api/servers/[serverId]/mysql-upgrade-readiness — MySQL upgrade readiness checks. */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ serverId: string }> }
) {
  try {
    const { serverId } = await params;
    const resourceId = decodeURIComponent(serverId);
    const { subscriptionId, databaseType } = parseResourceId(resourceId);

    if (databaseType !== 'mysql') {
      return apiErrorResponse('This endpoint only supports MySQL Flexible Servers', 400);
    }

    const authorization = await authorizeSubscriptionPermission(subscriptionId, 'canRead');
    const authorizationResponse = toAuthorizationResponse(authorization);
    if (authorizationResponse) {
      return authorizationResponse;
    }

    const { searchParams } = new URL(request.url);
    const targetVersion = searchParams.get('targetVersion') ?? undefined;

    const report = await runMySQLUpgradeChecks(resourceId, targetVersion);

    return NextResponse.json(
      { data: report } satisfies ApiResponse<UpgradeReadinessReport>,
      { headers: NO_STORE_CACHE_HEADERS },
    );
  } catch (err) {
    console.error('GET /api/servers/[serverId]/mysql-upgrade-readiness error:', err);
    return toAzureApiErrorResponse(err, 'Failed to run MySQL upgrade readiness checks');
  }
}
