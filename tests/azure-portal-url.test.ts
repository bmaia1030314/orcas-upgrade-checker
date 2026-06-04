import { describe, expect, it } from 'vitest';
import { buildAzurePortalResourceUrl } from '@/lib/azure/portal';

describe('buildAzurePortalResourceUrl', () => {
  it('builds portal resource overview URL from full resource id', () => {
    const resourceId =
      '/subscriptions/sub-123/resourceGroups/rg1/providers/Microsoft.DBforPostgreSQL/flexibleServers/pg01';

    expect(buildAzurePortalResourceUrl(resourceId)).toBe(
      'https://portal.azure.com/#resource/subscriptions/sub-123/resourceGroups/rg1/providers/Microsoft.DBforPostgreSQL/flexibleServers/pg01/overview',
    );
  });

  it('normalizes missing leading slash in resource id', () => {
    const resourceId =
      'subscriptions/sub-123/resourceGroups/rg1/providers/Microsoft.DBforMySQL/flexibleServers/mysql01';

    expect(buildAzurePortalResourceUrl(resourceId)).toBe(
      'https://portal.azure.com/#resource/subscriptions/sub-123/resourceGroups/rg1/providers/Microsoft.DBforMySQL/flexibleServers/mysql01/overview',
    );
  });
});
