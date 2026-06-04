import { NextRequest, NextResponse } from 'next/server';
import { parseResourceId } from '@/lib/azure/utils';
import { authorizeSubscriptionPermission, toAuthorizationResponse } from '@/lib/auth/authorization';
import { PayloadTooLargeError, readJsonFromStreamWithLimit } from '@/lib/security/request-limits';
import {
  NO_STORE_CACHE_HEADERS,
  apiErrorResponse,
  toAzureApiErrorResponse,
} from '@/lib/api/azure-route-errors';
import {
  DryRunRequestError,
  deleteDryRunInstance,
  getDryRunJob,
  listDryRunJobsForServer,
  parseDryRunStartRequest,
  startDryRun,
} from '@/lib/azure/dry-run-workflow';
import type { ApiResponse, DryRunJob } from '@/types/azure';

const MAX_DRY_RUN_REQUEST_BYTES = 4 * 1024;

function getJobIdFromRequest(request: NextRequest): string {
  const { searchParams } = new URL(request.url);
  const rawJobId = searchParams.get('jobId');
  const jobId = rawJobId?.trim() ?? '';
  if (!jobId) {
    throw new DryRunRequestError('Query parameter "jobId" is required.', 400);
  }
  return jobId;
}

function getOptionalJobIdFromRequest(request: NextRequest): string | null {
  const { searchParams } = new URL(request.url);
  const rawJobId = searchParams.get('jobId');
  const jobId = rawJobId?.trim() ?? '';
  return jobId || null;
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ serverId: string }> },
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

    const body = await readJsonFromStreamWithLimit<{ targetVersion?: unknown }>(
      request.body,
      MAX_DRY_RUN_REQUEST_BYTES,
    );
    const parsed = parseDryRunStartRequest(body);
    const job = await startDryRun(resourceId, parsed);

    return NextResponse.json(
      { data: job } satisfies ApiResponse<DryRunJob>,
      { status: 202 },
    );
  } catch (error) {
    console.error('POST /api/servers/[serverId]/dry-run error:', error);

    if (error instanceof DryRunRequestError) {
      return apiErrorResponse(error.message, error.statusCode);
    }

    if (error instanceof PayloadTooLargeError) {
      return apiErrorResponse(error.message, 413);
    }

    return toAzureApiErrorResponse(error, 'Failed to start dry run.');
  }
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ serverId: string }> },
) {
  try {
    const { serverId } = await params;
    const resourceId = decodeURIComponent(serverId);
    const { subscriptionId } = parseResourceId(resourceId);
    const jobId = getOptionalJobIdFromRequest(request);

    const authorization = await authorizeSubscriptionPermission(subscriptionId, 'canRead');
    const authorizationResponse = toAuthorizationResponse(authorization);
    if (authorizationResponse) {
      return authorizationResponse;
    }

    let job: DryRunJob | null = null;
    if (jobId) {
      const requestedJob = getDryRunJob(jobId);
      if (requestedJob.sourceServerId !== resourceId) {
        throw new DryRunRequestError(`Dry run job "${jobId}" does not belong to this server.`, 404);
      }
      job = requestedJob;
    } else {
      const serverJobs = listDryRunJobsForServer(resourceId).sort((a, b) =>
        b.createdAt.localeCompare(a.createdAt),
      );
      job = serverJobs[0] ?? null;
    }

    return NextResponse.json(
      { data: job } satisfies ApiResponse<DryRunJob | null>,
      { headers: NO_STORE_CACHE_HEADERS },
    );
  } catch (error) {
    console.error('GET /api/servers/[serverId]/dry-run error:', error);

    if (error instanceof DryRunRequestError) {
      return apiErrorResponse(error.message, error.statusCode);
    }

    return toAzureApiErrorResponse(error, 'Failed to get dry run status.');
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ serverId: string }> },
) {
  try {
    const { serverId } = await params;
    const resourceId = decodeURIComponent(serverId);
    const { subscriptionId } = parseResourceId(resourceId);
    const jobId = getJobIdFromRequest(request);

    const authorization = await authorizeSubscriptionPermission(subscriptionId, 'canModifyServers');
    const authorizationResponse = toAuthorizationResponse(authorization);
    if (authorizationResponse) {
      return authorizationResponse;
    }

    const job = getDryRunJob(jobId);
    if (job.sourceServerId !== resourceId) {
      throw new DryRunRequestError(`Dry run job "${jobId}" does not belong to this server.`, 404);
    }

    const updatedJob = await deleteDryRunInstance(jobId);
    return NextResponse.json(
      { data: updatedJob } satisfies ApiResponse<DryRunJob>,
      { status: 200 },
    );
  } catch (error) {
    console.error('DELETE /api/servers/[serverId]/dry-run error:', error);

    if (error instanceof DryRunRequestError) {
      return apiErrorResponse(error.message, error.statusCode);
    }

    return toAzureApiErrorResponse(error, 'Failed to delete dry-run instance.');
  }
}
