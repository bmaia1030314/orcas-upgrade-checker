import { describe, expect, it, vi } from 'vitest';
import {
  authorizeSubscriptionPermission,
  authorizeSubscriptionsPermission,
  toAuthorizationResponse,
} from '@/lib/auth/authorization';

vi.mock('@/lib/azure/permissions', () => ({
  getPermissions: vi.fn(),
}));

import { getPermissions } from '@/lib/azure/permissions';

const mockedGetPermissions = vi.mocked(getPermissions);

describe('authorizeSubscriptionPermission', () => {
  it('allows when required permission is granted', async () => {
    mockedGetPermissions.mockResolvedValue({
      subscriptionId: 'sub-1',
      canRead: true,
      canModifyServers: true,
      canModifyFirewall: false,
      canModifyParameters: false,
      canRestore: false,
      canManageAlerts: false,
      canViewCosts: false,
      canDeleteResources: false,
      role: 'Contributor',
      roleAssignments: [],
    });

    const result = await authorizeSubscriptionPermission('sub-1', 'canModifyServers');

    expect(result).toEqual({ allowed: true });
  });

  it('denies with 401 when permissions cannot be verified', async () => {
    mockedGetPermissions.mockResolvedValue({
      subscriptionId: 'sub-1',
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
      error: "Run 'az login' first",
    });

    const result = await authorizeSubscriptionPermission('sub-1', 'canRead');

    expect(result.allowed).toBe(false);
    if (!result.allowed) {
      expect(result.status).toBe(401);
      expect(result.error).toContain('Unable to verify permissions');
    }
  });

  it('denies with 403 when required permission is missing', async () => {
    mockedGetPermissions.mockResolvedValue({
      subscriptionId: 'sub-1',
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
    });

    const result = await authorizeSubscriptionPermission('sub-1', 'canModifyServers');

    expect(result.allowed).toBe(false);
    if (!result.allowed) {
      expect(result.status).toBe(403);
      expect(result.error).toContain('missing permission');
    }
  });
});

describe('authorizeSubscriptionsPermission', () => {
  it('returns first denied response across subscriptions', async () => {
    mockedGetPermissions.mockResolvedValueOnce({
      subscriptionId: 'sub-1',
      canRead: true,
      canModifyServers: true,
      canModifyFirewall: true,
      canModifyParameters: true,
      canRestore: true,
      canManageAlerts: true,
      canViewCosts: true,
      canDeleteResources: true,
      role: 'Owner',
      roleAssignments: [],
    });

    mockedGetPermissions.mockResolvedValueOnce({
      subscriptionId: 'sub-2',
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
    });

    const result = await authorizeSubscriptionsPermission(
      ['sub-1', 'sub-2'],
      'canModifyServers',
    );

    expect(result.allowed).toBe(false);
    if (!result.allowed) {
      expect(result.status).toBe(403);
    }
  });
});

describe('toAuthorizationResponse', () => {
  it('returns null for allowed authorization', () => {
    const response = toAuthorizationResponse({ allowed: true });
    expect(response).toBeNull();
  });

  it('returns error response for denied authorization', async () => {
    const response = toAuthorizationResponse({
      allowed: false,
      status: 403,
      error: 'Forbidden',
    });

    expect(response).not.toBeNull();
    expect(response?.status).toBe(403);
    await expect(response?.json()).resolves.toEqual({ error: 'Forbidden' });
  });
});
