import { NextRequest, NextResponse } from 'next/server';
import { getParameter, updateParameter } from '@/lib/azure/configurations';
import { parseResourceId } from '@/lib/azure/utils';
import { authorizeSubscriptionPermission, toAuthorizationResponse } from '@/lib/auth/authorization';
import {
  apiErrorResponse,
  resolveErrorMessage,
  toAzureApiErrorResponse,
} from '@/lib/api/azure-route-errors';
import type { ApiResponse, ServerParameter } from '@/types/azure';

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ serverId: string; parameterName: string }> }
) {
  try {
    const { serverId, parameterName } = await params;
    const resourceId = decodeURIComponent(serverId);
    const decodedParamName = decodeURIComponent(parameterName);
    const { subscriptionId, resourceGroup, serverName, databaseType } = parseResourceId(resourceId);

    const authorization = await authorizeSubscriptionPermission(subscriptionId, 'canRead');
    const authorizationResponse = toAuthorizationResponse(authorization);
    if (authorizationResponse) {
      return authorizationResponse;
    }

    const parameter = await getParameter(
      subscriptionId,
      resourceGroup,
      serverName,
      decodedParamName
    );

    return NextResponse.json({
      data: parameter,
      databaseType,
    } satisfies ApiResponse<ServerParameter>);
  } catch (err) {
    console.error('GET /api/servers/[serverId]/configurations/[parameterName] error:', err);
    return toAzureApiErrorResponse(err, 'Failed to get parameter');
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ serverId: string; parameterName: string }> }
) {
  try {
    const { serverId, parameterName } = await params;
    const resourceId = decodeURIComponent(serverId);
    const decodedParamName = decodeURIComponent(parameterName);
    const { subscriptionId, resourceGroup, serverName, databaseType } = parseResourceId(resourceId);

    const authorization = await authorizeSubscriptionPermission(subscriptionId, 'canModifyParameters');
    const authorizationResponse = toAuthorizationResponse(authorization);
    if (authorizationResponse) {
      return authorizationResponse;
    }

    const body = await request.json();
    const { value } = body as { value: string };

    if (value === undefined || value === null) {
      return apiErrorResponse('Missing required field: value', 400);
    }

    await updateParameter(
      subscriptionId,
      resourceGroup,
      serverName,
      decodedParamName,
      String(value)
    );

    // Return updated parameter
    const updated = await getParameter(
      subscriptionId,
      resourceGroup,
      serverName,
      decodedParamName
    );

    return NextResponse.json({
      data: updated,
      databaseType,
    } satisfies ApiResponse<ServerParameter>);
  } catch (err) {
    console.error('PATCH /api/servers/[serverId]/configurations/[parameterName] error:', err);

    const message = resolveErrorMessage(err, 'Failed to update parameter');

    // Validation errors from the service should be 400
    const isValidationError =
      message.includes('read-only') ||
      message.includes('not in allowed values') ||
      message.includes('outside allowed range');

    if (isValidationError) {
      return apiErrorResponse(message, 400);
    }

    return toAzureApiErrorResponse(err, 'Failed to update parameter');
  }
}
