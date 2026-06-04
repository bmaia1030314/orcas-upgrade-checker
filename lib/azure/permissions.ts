import { AuthorizationManagementClient } from '@azure/arm-authorization';
import { getCredential, getAccessToken } from '@/lib/auth/session';

// --- Types ---

export interface UserPermissions {
  subscriptionId: string;
  canRead: boolean;
  canModifyServers: boolean;
  canModifyFirewall: boolean;
  canModifyParameters: boolean;
  canRestore: boolean;
  canManageAlerts: boolean;
  canViewCosts: boolean;
  canDeleteResources: boolean;
  role: 'Reader' | 'Contributor' | 'Owner' | 'Custom';
  roleAssignments: { roleName: string; scope: string }[];
  error?: string;
}

// --- Well-known Azure built-in role definition IDs ---

const BUILTIN_ROLES = {
  reader: 'acdd72a7-3385-48ef-bd42-f606fba81ae7',
  contributor: 'b24988ac-6180-42a0-ab88-20f7382dd24c',
  owner: '8e3af657-a8ff-443c-a75c-2fe8c4bcb635',
  monitoringContributor: '749f88d5-cbae-40b8-bcfc-e573ddc772fa',
  monitoringReader: '43d0d8ad-25c7-4714-9337-8ba259a9fe05',
  costManagementReader: '72fafb9e-0641-4937-9268-a91bfd8191a3',
} as const;

// --- TTL cache ---

interface CacheEntry {
  permissions: UserPermissions;
  expiresAt: number;
}

const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes
const cache = new Map<string, CacheEntry>();

// --- Helpers ---

/** Extract the `oid` (object ID) claim from the current az login JWT. */
export function extractPrincipalId(token: string): string {
  const parts = token.split('.');
  if (parts.length < 2) {
    throw new Error('Invalid JWT: expected at least 2 segments');
  }
  const payload = JSON.parse(Buffer.from(parts[1], 'base64').toString());
  const oid: unknown = payload.oid;
  if (typeof oid !== 'string' || !oid) {
    throw new Error('JWT does not contain an oid claim');
  }
  return oid;
}

/** Extract the role definition GUID from a fully-qualified roleDefinitionId. */
function roleGuid(roleDefinitionId: string): string {
  const parts = roleDefinitionId.split('/');
  return parts[parts.length - 1];
}

/** Derive a human-readable aggregate role label. */
function deriveRole(
  roleGuids: Set<string>
): 'Owner' | 'Contributor' | 'Reader' | 'Custom' {
  if (roleGuids.has(BUILTIN_ROLES.owner)) return 'Owner';
  if (roleGuids.has(BUILTIN_ROLES.contributor)) return 'Contributor';
  if (roleGuids.has(BUILTIN_ROLES.reader)) return 'Reader';
  return 'Custom';
}

/** Map a set of built-in role GUIDs to capability flags. */
function mapCapabilities(roleGuids: Set<string>, customActions: string[]) {
  const isOwner = roleGuids.has(BUILTIN_ROLES.owner);
  const isContributor = roleGuids.has(BUILTIN_ROLES.contributor);
  const isReader = roleGuids.has(BUILTIN_ROLES.reader);
  const isMonitoringContributor = roleGuids.has(BUILTIN_ROLES.monitoringContributor);
  const isCostReader = roleGuids.has(BUILTIN_ROLES.costManagementReader);

  const contributorOrAbove = isOwner || isContributor;

  // Custom role action matching
  const hasAction = (pattern: string) =>
    customActions.some(
      (a) => a === pattern || a === '*' || (pattern.endsWith('/*') && a.startsWith(pattern.replace('/*', '/')))
    );

  return {
    canRead: isOwner || isContributor || isReader || roleGuids.size > 0,
    canModifyServers: contributorOrAbove || hasAction('Microsoft.DBforPostgreSQL/flexibleServers/write'),
    canModifyFirewall:
      contributorOrAbove || hasAction('Microsoft.DBforPostgreSQL/flexibleServers/firewallRules/*'),
    canModifyParameters:
      contributorOrAbove || hasAction('Microsoft.DBforPostgreSQL/flexibleServers/configurations/*'),
    canRestore: contributorOrAbove || hasAction('Microsoft.DBforPostgreSQL/flexibleServers/write'),
    canManageAlerts:
      isOwner || isContributor || isMonitoringContributor || hasAction('Microsoft.Insights/alertRules/*'),
    canViewCosts:
      isOwner || isContributor || isCostReader || hasAction('Microsoft.CostManagement/*/read'),
    canDeleteResources: isOwner || hasAction('Microsoft.DBforPostgreSQL/flexibleServers/delete'),
  };
}

/** Return an empty, error-flagged permissions object. */
function errorPermissions(subscriptionId: string, error: string): UserPermissions {
  return {
    subscriptionId,
    canRead: false,
    canModifyServers: false,
    canModifyFirewall: false,
    canModifyParameters: false,
    canRestore: false,
    canManageAlerts: false,
    canViewCosts: false,
    canDeleteResources: false,
    role: 'Custom',
    roleAssignments: [],
    error,
  };
}

// --- Main entry point ---

export async function getPermissions(
  subscriptionId: string
): Promise<UserPermissions> {
  // Check cache
  const cached = cache.get(subscriptionId);
  if (cached && Date.now() < cached.expiresAt) {
    return cached.permissions;
  }

  try {
    // 1. Get the current principal's object ID from the JWT
    const token = await getAccessToken();
    const principalId = extractPrincipalId(token);

    // 2. List role assignments for this principal in the subscription
    const client = new AuthorizationManagementClient(
      getCredential(),
      subscriptionId
    );

    const roleGuids = new Set<string>();
    const roleAssignments: { roleName: string; scope: string }[] = [];
    const customActions: string[] = [];

    for await (const assignment of client.roleAssignments.listForSubscription({
      filter: `principalId eq '${principalId}'`,
    })) {
      const defId = assignment.roleDefinitionId ?? '';
      const guid = roleGuid(defId);
      roleGuids.add(guid);

      // Resolve role name for known built-ins; otherwise look up definition
      let roleName = 'Custom';
      for (const [name, id] of Object.entries(BUILTIN_ROLES)) {
        if (id === guid) {
          roleName = name.charAt(0).toUpperCase() + name.slice(1);
          break;
        }
      }

      // For custom roles, fetch the definition to inspect actions
      if (roleName === 'Custom') {
        try {
          const def = await client.roleDefinitions.getById(defId);
          roleName = def.roleName ?? 'Custom';
          for (const perm of def.permissions ?? []) {
            customActions.push(...(perm.actions ?? []));
          }
        } catch {
          // Permission to read role definition may be absent — ignore
        }
      }

      roleAssignments.push({
        roleName,
        scope: assignment.scope ?? '',
      });
    }

    // 3. If no assignments found, fall back to Reader (safe default)
    if (roleAssignments.length === 0) {
      const defaultPerms: UserPermissions = {
        subscriptionId,
        canRead: true,
        canModifyServers: false,
        canModifyFirewall: false,
        canModifyParameters: false,
        canRestore: false,
        canManageAlerts: false,
        canViewCosts: false,
        canDeleteResources: false,
        role: 'Reader',
        roleAssignments: [],
      };
      cache.set(subscriptionId, {
        permissions: defaultPerms,
        expiresAt: Date.now() + CACHE_TTL_MS,
      });
      return defaultPerms;
    }

    // 4. Map roles → capability flags
    const capabilities = mapCapabilities(roleGuids, customActions);
    const permissions: UserPermissions = {
      subscriptionId,
      ...capabilities,
      role: deriveRole(roleGuids),
      roleAssignments,
    };

    cache.set(subscriptionId, {
      permissions,
      expiresAt: Date.now() + CACHE_TTL_MS,
    });

    return permissions;
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Unknown error fetching permissions';
    return errorPermissions(subscriptionId, message);
  }
}

/** Clear the permissions cache (useful in tests or after role changes). */
export function clearPermissionsCache(): void {
  cache.clear();
}
