import { NextResponse } from 'next/server';
import { getPermissions } from '@/lib/azure/permissions';
import type { UserPermissions } from '@/lib/azure/permissions';
import type { ApiResponse } from '@/types/azure';

type BooleanPermissionKey = {
  [K in keyof UserPermissions]-?: UserPermissions[K] extends boolean ? K : never;
}[keyof UserPermissions];

export type PermissionRequirement = BooleanPermissionKey;

type AllowedAuthorization = { allowed: true };
type DeniedAuthorization = {
  allowed: false;
  status: 401 | 403;
  error: string;
};

export type AuthorizationResult = AllowedAuthorization | DeniedAuthorization;

const PERMISSION_LABELS: Record<PermissionRequirement, string> = {
  canRead: 'read server data',
  canModifyServers: 'modify servers',
  canModifyFirewall: 'modify firewall rules',
  canModifyParameters: 'modify server parameters',
  canRestore: 'restore servers',
  canManageAlerts: 'manage alerts',
  canViewCosts: 'view costs',
  canDeleteResources: 'delete resources',
};

export async function authorizeSubscriptionPermission(
  subscriptionId: string,
  requiredPermission: PermissionRequirement,
): Promise<AuthorizationResult> {
  const permissions = await getPermissions(subscriptionId);

  if (permissions.error) {
    return {
      allowed: false,
      status: 401,
      error: `Unable to verify permissions for subscription '${subscriptionId}': ${permissions.error}`,
    };
  }

  if (!permissions.canRead) {
    return {
      allowed: false,
      status: 403,
      error: `Access denied for subscription '${subscriptionId}'.`,
    };
  }

  if (!permissions[requiredPermission]) {
    return {
      allowed: false,
      status: 403,
      error: `Forbidden: missing permission to ${PERMISSION_LABELS[requiredPermission]} for subscription '${subscriptionId}'.`,
    };
  }

  return { allowed: true };
}

export async function authorizeSubscriptionsPermission(
  subscriptionIds: string[],
  requiredPermission: PermissionRequirement,
): Promise<AuthorizationResult> {
  const uniqueSubscriptionIds = [...new Set(subscriptionIds.filter(Boolean))];
  const checks = await Promise.all(
    uniqueSubscriptionIds.map((subscriptionId) =>
      authorizeSubscriptionPermission(subscriptionId, requiredPermission),
    ),
  );

  const denied = checks.find((check) => !check.allowed);
  if (denied) {
    return denied;
  }

  return { allowed: true };
}

export function toAuthorizationResponse(
  authorization: AuthorizationResult,
): NextResponse<ApiResponse<never>> | null {
  if (authorization.allowed) {
    return null;
  }

  return NextResponse.json(
    { error: authorization.error } satisfies ApiResponse<never>,
    { status: authorization.status },
  );
}
