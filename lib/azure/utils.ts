import type { DatabaseType } from '@/types/azure';

/**
 * Parses an Azure resource ID into its component parts.
 * Supports both PostgreSQL and MySQL flexible server resource IDs.
 * Expected formats:
 *   /subscriptions/{sub}/resourceGroups/{rg}/providers/Microsoft.DBforPostgreSQL/flexibleServers/{name}
 *   /subscriptions/{sub}/resourceGroups/{rg}/providers/Microsoft.DBforMySQL/flexibleServers/{name}
 */
export function parseResourceId(resourceId: string): {
  subscriptionId: string;
  resourceGroup: string;
  serverName: string;
  databaseType: DatabaseType;
  resourceProvider: string;
} {
  const lower = resourceId.toLowerCase();
  const subMatch = lower.match(/\/subscriptions\/([^/]+)/);
  const rgMatch = lower.match(/\/resourcegroups\/([^/]+)/);
  // Support both /flexibleservers/ and /servers/ patterns
  const nameMatch = lower.match(/\/(?:flexible)?servers\/([^/]+)(?:\/|$)/);

  if (!subMatch || !rgMatch || !nameMatch) {
    throw new Error(`Invalid Azure resource ID: ${resourceId}`);
  }

  // Detect database type and resource provider from the resource ID
  let databaseType: DatabaseType = 'postgresql';
  let resourceProvider = 'Microsoft.DBforPostgreSQL';
  if (lower.includes('microsoft.dbformysql')) {
    databaseType = 'mysql';
    resourceProvider = 'Microsoft.DBforMySQL';
  }

  // Return using original casing by extracting at the same positions
  const subIdx = lower.indexOf('/subscriptions/') + '/subscriptions/'.length;
  const rgIdx = lower.indexOf('/resourcegroups/') + '/resourcegroups/'.length;
  const nameIdx = lower.indexOf(nameMatch[0]) + nameMatch[0].indexOf(nameMatch[1]);

  return {
    subscriptionId: resourceId.substring(subIdx, subIdx + subMatch[1].length),
    resourceGroup: resourceId.substring(rgIdx, rgIdx + rgMatch[1].length),
    serverName: resourceId.substring(nameIdx, nameIdx + nameMatch[1].length),
    databaseType,
    resourceProvider,
  };
}
