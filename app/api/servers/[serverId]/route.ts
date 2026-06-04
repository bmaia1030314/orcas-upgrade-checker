import { NextRequest, NextResponse } from 'next/server';
import { getProviderForResourceId } from '@/lib/azure/providers/registry';
import { authorizeSubscriptionPermission, toAuthorizationResponse } from '@/lib/auth/authorization';
import { parseResourceId } from '@/lib/azure/utils';
import {
  NO_STORE_CACHE_HEADERS,
  apiErrorResponse,
  toAzureApiErrorResponse,
} from '@/lib/api/azure-route-errors';
import {
  InvalidRequestError,
  PayloadTooLargeError,
  readJsonFromStreamWithLimit,
} from '@/lib/security/request-limits';
import {
  createServerLifecycleSuccessMessage,
  getServerLifecycleActionAvailability,
  isServerLifecycleAction,
  normalizeServerLifecycleState,
} from '@/lib/azure/server-lifecycle';
import type {
  ApiResponse,
  AzureDatabaseServer,
  ServerLifecycleAction,
  ServerLifecycleActionRequest,
  ServerLifecycleActionResponse,
} from '@/types/azure';

const MAX_SERVER_ACTION_REQUEST_BYTES = 1_024;
export const SERVER_LIFECYCLE_ACTIONS = ['start', 'stop', 'restart'] as const satisfies readonly ServerLifecycleAction[];
const SERVER_LIFECYCLE_ACTIONS_TEXT = SERVER_LIFECYCLE_ACTIONS.join(', ');

export function parseServerLifecycleAction(action: unknown): ServerLifecycleAction {
  if (typeof action !== 'string') {
    throw new InvalidRequestError('Field "action" must be a string.');
  }

  const normalizedAction = action.trim();
  if (!normalizedAction) {
    throw new InvalidRequestError('Field "action" must be a non-empty string.');
  }

  if (!isServerLifecycleAction(normalizedAction)) {
    throw new InvalidRequestError(
      `Unsupported action "${normalizedAction}". Supported actions: ${SERVER_LIFECYCLE_ACTIONS_TEXT}.`,
    );
  }

  return normalizedAction;
}

export function parseServerLifecycleActionRequest(body: unknown): ServerLifecycleActionRequest {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new InvalidRequestError('Request body must be a JSON object with an "action" field.');
  }

  const { action } = body as { action?: unknown };
  if (action === undefined) {
    throw new InvalidRequestError('Missing required field: action');
  }

  return {
    action: parseServerLifecycleAction(action),
  };
}

function toServerResponse(
  raw: Record<string, unknown>,
  {
    resourceId,
    resourceGroup,
    subscriptionId,
    serverName,
    databaseType,
  }: {
    resourceId: string;
    resourceGroup: string;
    subscriptionId: string;
    serverName: string;
    databaseType: AzureDatabaseServer['databaseType'];
  },
): AzureDatabaseServer {
  return {
    id: (raw.id as string) ?? resourceId,
    name: (raw.name as string) ?? serverName,
    location: (raw.location as string) ?? '',
    resourceGroup,
    subscriptionId,
    databaseType,
    sku: {
      name: (raw.sku as Record<string, string>)?.name ?? '',
      tier: (raw.sku as Record<string, string>)?.tier ?? '',
    },
    version: (raw.version as string) ?? '',
    state: ((raw.state as string) || 'Unknown') as AzureDatabaseServer['state'],
    fullyQualifiedDomainName: (raw.fullyQualifiedDomainName as string) ?? undefined,
    administratorLogin: (raw.administratorLogin as string) ?? undefined,
    storageProfile: raw.storage
      ? {
          storageMB: ((raw.storage as Record<string, number>).storageSizeGB ?? 0) * 1024,
          backupRetentionDays: (raw.backup as Record<string, number>)?.backupRetentionDays ?? 7,
          geoRedundantBackup: (raw.backup as Record<string, string>)?.geoRedundantBackup === 'Enabled',
        }
      : undefined,
    highAvailability: raw.highAvailability
      ? {
          mode: (raw.highAvailability as Record<string, string>).mode ?? 'Disabled',
          state: (raw.highAvailability as Record<string, string>).state ?? 'NotEnabled',
        }
      : undefined,
    tags: (raw.tags as Record<string, string>) ?? undefined,
  };
}

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ serverId: string }> },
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

    const provider = getProviderForResourceId(resourceId);
    const raw = await provider.getServerDetails(subscriptionId, resourceGroup, serverName);

    if (!raw) {
      return apiErrorResponse('Server not found', 404);
    }

    const server = toServerResponse(raw, {
      resourceId,
      resourceGroup,
      subscriptionId,
      serverName,
      databaseType,
    });

    return NextResponse.json(
      {
        data: server,
      } satisfies ApiResponse<AzureDatabaseServer>,
      {
        headers: NO_STORE_CACHE_HEADERS,
      },
    );
  } catch (err) {
    console.error('GET /api/servers/[serverId] error:', err);
    return toAzureApiErrorResponse(err, 'Failed to get server details');
  }
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ serverId: string }> },
) {
  try {
    const { serverId } = await params;
    const resourceId = decodeURIComponent(serverId);
    const { subscriptionId, resourceGroup, serverName, databaseType } = parseResourceId(resourceId);

    const authorization = await authorizeSubscriptionPermission(subscriptionId, 'canModifyServers');
    const authorizationResponse = toAuthorizationResponse(authorization);
    if (authorizationResponse) {
      return authorizationResponse;
    }

    const body = await readJsonFromStreamWithLimit<{ action?: unknown }>(
      request.body,
      MAX_SERVER_ACTION_REQUEST_BYTES,
    );
    const action = parseServerLifecycleActionRequest(body).action;
    const provider = getProviderForResourceId(resourceId);
    const beforeRaw = await provider.getServerDetails(subscriptionId, resourceGroup, serverName);

    if (!beforeRaw) {
      return apiErrorResponse('Server not found', 404);
    }

    const previousState = normalizeServerLifecycleState(beforeRaw.state as string | undefined);
    const actionAvailability = getServerLifecycleActionAvailability(previousState, action);
    if (!actionAvailability.enabled) {
      return NextResponse.json(
        {
          error: actionAvailability.reason ?? `Action "${action}" is not allowed from state "${previousState}".`,
        } satisfies ApiResponse<never>,
        { status: 409 },
      );
    }

    await provider.performServerLifecycleAction(subscriptionId, resourceGroup, serverName, action);

    const afterRaw = await provider.getServerDetails(subscriptionId, resourceGroup, serverName);
    const currentState = normalizeServerLifecycleState((afterRaw?.state as string | undefined) ?? previousState);

    const response: ServerLifecycleActionResponse = {
      serverId: resourceId,
      serverName,
      databaseType,
      action,
      previousState,
      currentState,
      message: createServerLifecycleSuccessMessage(action, serverName, currentState),
      timestamp: new Date().toISOString(),
    };

    return NextResponse.json(
      { data: response } satisfies ApiResponse<ServerLifecycleActionResponse>,
      { status: 200 },
    );
  } catch (err) {
    console.error('POST /api/servers/[serverId] error:', err);

    if (err instanceof InvalidRequestError) {
      return apiErrorResponse(err.message, 400);
    }

    if (err instanceof PayloadTooLargeError) {
      return apiErrorResponse(err.message, 413);
    }
    return toAzureApiErrorResponse(err, 'Failed to execute server lifecycle action');
  }
}
