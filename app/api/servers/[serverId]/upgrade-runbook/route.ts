import { NextRequest, NextResponse } from 'next/server';
import { parseResourceId } from '@/lib/azure/utils';
import { authorizeSubscriptionPermission, toAuthorizationResponse } from '@/lib/auth/authorization';
import { runUpgradeReadinessChecks } from '@/lib/azure/upgrade-readiness';
import { runMySQLUpgradeChecks } from '@/lib/azure/mysql-upgrade-readiness';
import { createUpgradeRunbook } from '@/lib/azure/upgrade-runbook';
import { NO_STORE_CACHE_HEADERS, toAzureApiErrorResponse } from '@/lib/api/azure-route-errors';
import type { UpgradeRunbook, ApiResponse } from '@/types/azure';

/** GET /api/servers/[serverId]/upgrade-runbook — Build ordered major-upgrade runbook from readiness checks. */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ serverId: string }> },
) {
  try {
    const { serverId } = await params;
    const resourceId = decodeURIComponent(serverId);
    const { subscriptionId, databaseType } = parseResourceId(resourceId);

    const authorization = await authorizeSubscriptionPermission(subscriptionId, 'canRead');
    const authorizationResponse = toAuthorizationResponse(authorization);
    if (authorizationResponse) {
      return authorizationResponse;
    }

    const { searchParams } = new URL(request.url);
    const targetVersion = searchParams.get('targetVersion') ?? undefined;

    const readinessReport = databaseType === 'mysql'
      ? await runMySQLUpgradeChecks(resourceId, targetVersion)
      : await runUpgradeReadinessChecks(resourceId, targetVersion);

    const runbook = createUpgradeRunbook(readinessReport, databaseType);

    return NextResponse.json(
      { data: runbook } satisfies ApiResponse<UpgradeRunbook>,
      { headers: NO_STORE_CACHE_HEADERS },
    );
  } catch (err) {
    console.error('GET /api/servers/[serverId]/upgrade-runbook error:', err);
    return toAzureApiErrorResponse(err, 'Failed to generate upgrade runbook');
  }
}
