import { NextRequest, NextResponse } from 'next/server';
import { parseMySQLUpgradeReport } from '@/lib/azure/mysql-upgrade-report-parser';
import { parseResourceId } from '@/lib/azure/utils';
import { authorizeSubscriptionPermission, toAuthorizationResponse } from '@/lib/auth/authorization';
import { readJsonFromStreamWithLimit, InvalidRequestError, PayloadTooLargeError } from '@/lib/security/request-limits';
import { apiErrorResponse, toAzureApiErrorResponse } from '@/lib/api/azure-route-errors';
import type { MySQLUpgradeReport, ApiResponse } from '@/types/azure';

const MAX_REPORT_REQUEST_BYTES = 8 * 1024 * 1024; // 8 MB
const MAX_REPORT_CONTENT_CHARS = 2_000_000;

/** POST /api/servers/[serverId]/mysql-upgrade-report — Parse uploaded MySQL Shell report. */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ serverId: string }> }
) {
  try {
    const { serverId } = await params;
    const resourceId = decodeURIComponent(serverId);
    const { subscriptionId } = parseResourceId(resourceId);

    const authorization = await authorizeSubscriptionPermission(subscriptionId, 'canModifyServers');
    const authorizationResponse = toAuthorizationResponse(authorization);
    if (authorizationResponse) {
      return authorizationResponse;
    }

    const body = await readJsonFromStreamWithLimit<{ content?: unknown }>(
      request.body,
      MAX_REPORT_REQUEST_BYTES,
    );
    const content = body?.content;

    if (!content || typeof content !== 'string') {
      return apiErrorResponse('Request body must include a "content" field with the MySQL Shell report text', 400);
    }

    if (content.length > MAX_REPORT_CONTENT_CHARS) {
      return apiErrorResponse(`Report content exceeds ${MAX_REPORT_CONTENT_CHARS} characters.`, 413);
    }

    const report = parseMySQLUpgradeReport(content);

    return NextResponse.json(
      { data: report } satisfies ApiResponse<MySQLUpgradeReport>,
    );
  } catch (err) {
    console.error('POST /api/servers/[serverId]/mysql-upgrade-report error:', err);

    if (err instanceof InvalidRequestError) {
      return apiErrorResponse(err.message, 400);
    }

    if (err instanceof PayloadTooLargeError) {
      return apiErrorResponse(err.message, 413);
    }
    return toAzureApiErrorResponse(err, 'Failed to parse MySQL upgrade report');
  }
}
