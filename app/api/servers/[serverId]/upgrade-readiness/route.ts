import { NextRequest, NextResponse } from 'next/server';
import { parseResourceId } from '@/lib/azure/utils';
import { authorizeSubscriptionPermission, toAuthorizationResponse } from '@/lib/auth/authorization';
import { runUpgradeReadinessChecks } from '@/lib/azure/upgrade-readiness';
import { NO_STORE_CACHE_HEADERS, toAzureApiErrorResponse } from '@/lib/api/azure-route-errors';
import type { UpgradeReadinessReport, ApiResponse } from '@/types/azure';

/** GET /api/servers/[serverId]/upgrade-readiness — Major version upgrade readiness checks. */
export async function GET(
  request: NextRequest,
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

    const { searchParams } = new URL(request.url);
    const targetVersion = searchParams.get('targetVersion') ?? undefined;

    const report = await runUpgradeReadinessChecks(resourceId, targetVersion);

    return NextResponse.json(
      { data: report } satisfies ApiResponse<UpgradeReadinessReport>,
      { headers: NO_STORE_CACHE_HEADERS },
    );
  } catch (err) {
    console.error('GET /api/servers/[serverId]/upgrade-readiness error:', err);
    return toAzureApiErrorResponse(err, 'Failed to run upgrade readiness checks');
  }
}
