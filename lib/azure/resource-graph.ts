import { ResourceGraphClient } from '@azure/arm-resourcegraph';
import { getCredential } from '@/lib/auth/session';
import { getAllProviders } from '@/lib/azure/providers';
import type { AzureDatabaseServer, AzurePostgreSQLServer, DatabaseType } from '@/types/azure';

interface ResourceGraphResult {
  id: string;
  name: string;
  type: string;
  location: string;
  resourceGroup: string;
  subscriptionId: string;
  sku: { name: string; tier: string };
  properties_version: string;
  properties_state: string;
  properties_fullyQualifiedDomainName?: string;
  properties_administratorLogin?: string;
  properties_storage?: {
    storageMB: number;
    backupRetentionDays: number;
    geoRedundantBackup: boolean;
  };
  properties_highAvailability?: { mode: string; state: string };
  tags?: Record<string, string>;
}

const SERVER_QUERY_FIELDS = `
  id,
  name,
  type,
  location,
  resourceGroup,
  subscriptionId,
  sku,
  properties.version,
  properties.state,
  properties.fullyQualifiedDomainName,
  properties.administratorLogin,
  properties.storage,
  properties.highAvailability,
  tags
`;

function getDatabaseTypeFromResourceType(resourceType: string): DatabaseType {
  if (resourceType.toLowerCase().includes('microsoft.dbformysql')) return 'mysql';
  return 'postgresql';
}

function mapResourceToServer(r: ResourceGraphResult): AzureDatabaseServer {
  return {
    id: r.id,
    name: r.name,
    location: r.location,
    resourceGroup: r.resourceGroup,
    subscriptionId: r.subscriptionId,
    databaseType: getDatabaseTypeFromResourceType(r.type || r.id),
    sku: r.sku,
    version: r.properties_version,
    state: r.properties_state as AzureDatabaseServer['state'],
    fullyQualifiedDomainName: r.properties_fullyQualifiedDomainName,
    administratorLogin: r.properties_administratorLogin,
    storageProfile: r.properties_storage,
    highAvailability: r.properties_highAvailability,
    tags: r.tags,
  };
}

let _client: ResourceGraphClient | null = null;

function getClient(): ResourceGraphClient {
  if (!_client) {
    _client = new ResourceGraphClient(getCredential());
  }
  return _client;
}

export class AzureResourceGraphService {
  /**
   * Discover ALL registered database server types (PostgreSQL, MySQL, etc.)
   * Uses the provider registry to build the type filter dynamically.
   */
  async discoverAllDatabaseServers(
    subscriptionIds: string[]
  ): Promise<AzureDatabaseServer[]> {
    const client = getClient();
    const providers = getAllProviders();
    const typeList = providers.map((p) => `"${p.resourceType}"`).join(', ');

    const query = `
      Resources
      | where type in~ (${typeList})
      | project ${SERVER_QUERY_FIELDS}
    `;

    const result = await client.resources({
      subscriptions: subscriptionIds,
      query,
    });

    return ((result.data || []) as ResourceGraphResult[]).map(mapResourceToServer);
  }

  /** Backward-compat wrapper — discovers all database servers. */
  async discoverPostgreSQLServers(
    subscriptionIds: string[]
  ): Promise<AzurePostgreSQLServer[]> {
    return this.discoverAllDatabaseServers(subscriptionIds);
  }

  async getServerDetails(
    resourceId: string
  ): Promise<AzureDatabaseServer | null> {
    const client = getClient();
    const providers = getAllProviders();
    const typeList = providers.map((p) => `"${p.resourceType}"`).join(', ');

    const query = `
      Resources
      | where id =~ "${resourceId}"
      | where type in~ (${typeList})
      | project ${SERVER_QUERY_FIELDS}
    `;

    const result = await client.resources({ query });
    const rows = (result.data || []) as ResourceGraphResult[];

    if (rows.length === 0) return null;
    return mapResourceToServer(rows[0]);
  }
}
