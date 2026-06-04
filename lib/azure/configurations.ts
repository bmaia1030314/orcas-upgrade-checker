/**
 * Azure Configuration service for database Flexible Servers.
 *
 * Manages server parameters (configurations), change history,
 * and cross-server comparison.
 * Delegates to the DatabaseProvider pattern for multi-engine support.
 */

import { MonitorClient } from '@azure/arm-monitor';
import { getCredential } from '@/lib/auth/session';
import { getProviderForResourceId } from './providers';
import type {
  ServerParameter,
  ConfigChangeEvent,
  ConfigComparison,
} from '@/types/azure';

// --- Monitor client management (singleton per subscription, for Activity Log) ---

const monitorClients: Map<string, MonitorClient> = new Map();

function getMonitorClient(subscriptionId: string): MonitorClient {
  if (!monitorClients.has(subscriptionId)) {
    monitorClients.set(
      subscriptionId,
      new MonitorClient(getCredential(), subscriptionId)
    );
  }
  return monitorClients.get(subscriptionId)!;
}

// --- Exported service functions ---

/**
 * Lists all server parameters (configurations) for a database Flexible Server.
 * Delegates to the appropriate provider.
 */
export async function listParameters(
  subscriptionId: string,
  resourceGroup: string,
  serverName: string,
  resourceId?: string
): Promise<ServerParameter[]> {
  const rid = resourceId ?? `/subscriptions/${subscriptionId}/resourceGroups/${resourceGroup}/providers/Microsoft.DBforPostgreSQL/flexibleServers/${serverName}`;
  const provider = getProviderForResourceId(rid);
  return provider.listParameters(subscriptionId, resourceGroup, serverName);
}

/**
 * Gets a single server parameter by name.
 * Delegates to the provider's listParameters then filters.
 */
export async function getParameter(
  subscriptionId: string,
  resourceGroup: string,
  serverName: string,
  parameterName: string,
  resourceId?: string
): Promise<ServerParameter> {
  const rid = resourceId ?? `/subscriptions/${subscriptionId}/resourceGroups/${resourceGroup}/providers/Microsoft.DBforPostgreSQL/flexibleServers/${serverName}`;
  const provider = getProviderForResourceId(rid);

  const params = await provider.listParameters(subscriptionId, resourceGroup, serverName);
  const found = params.find((p) => p.name === parameterName);
  if (!found) {
    throw new Error(`Parameter '${parameterName}' not found on server '${serverName}'.`);
  }
  return found;
}

/**
 * Updates a server parameter value.
 * Validates against allowedValues before calling the API.
 * Delegates to the appropriate provider.
 */
export async function updateParameter(
  subscriptionId: string,
  resourceGroup: string,
  serverName: string,
  parameterName: string,
  value: string,
  resourceId?: string
): Promise<void> {
  const rid = resourceId ?? `/subscriptions/${subscriptionId}/resourceGroups/${resourceGroup}/providers/Microsoft.DBforPostgreSQL/flexibleServers/${serverName}`;
  const provider = getProviderForResourceId(rid);

  // Fetch current config to validate allowedValues
  const params = await provider.listParameters(subscriptionId, resourceGroup, serverName);
  const current = params.find((p) => p.name === parameterName);

  if (current) {
    if (current.isReadOnly) {
      throw new Error(`Parameter '${parameterName}' is read-only and cannot be modified.`);
    }

    if (current.allowedValues) {
      const allowed = current.allowedValues.split(',').map((v) => v.trim());
      // For numeric ranges like "0-100", check range bounds
      if (allowed.length === 1 && allowed[0].includes('-')) {
        const [min, max] = allowed[0].split('-').map(Number);
        const numValue = Number(value);
        if (!isNaN(min) && !isNaN(max) && !isNaN(numValue)) {
          if (numValue < min || numValue > max) {
            throw new Error(
              `Value '${value}' is outside allowed range ${min}-${max} for parameter '${parameterName}'.`
            );
          }
        }
      } else if (!allowed.includes(value)) {
        throw new Error(
          `Value '${value}' is not in allowed values [${current.allowedValues}] for parameter '${parameterName}'.`
        );
      }
    }
  }

  await provider.updateParameter(subscriptionId, resourceGroup, serverName, parameterName, value);
}

/**
 * Gets configuration change history from the Activity Log.
 * Queries for configuration write operations within the specified time window.
 */
export async function getConfigChangeHistory(
  subscriptionId: string,
  resourceGroup: string,
  serverName: string,
  hours: number = 24
): Promise<ConfigChangeEvent[]> {
  const client = getMonitorClient(subscriptionId);

  const now = new Date();
  const start = new Date(now.getTime() - hours * 60 * 60 * 1000);

  // Query for both PG and MySQL configuration write operations
  const filter =
    `eventTimestamp ge '${start.toISOString()}' and ` +
    `eventTimestamp le '${now.toISOString()}' and ` +
    `resourceGroupName eq '${resourceGroup}' and ` +
    `(resourceProvider eq 'Microsoft.DBforPostgreSQL' or resourceProvider eq 'Microsoft.DBforMySQL')`;

  const events: ConfigChangeEvent[] = [];

  for await (const event of client.activityLogs.list(filter)) {
    const resourceId = event.resourceId ?? '';
    const opName = event.operationName?.value ?? '';

    // Only include configuration write events for this server
    if (!opName.toLowerCase().includes('configurations/write')) continue;
    if (!resourceId.toLowerCase().includes(serverName.toLowerCase())) continue;

    const props = (event.properties ?? {}) as Record<string, string>;
    const parameterName = resourceId.split('/').pop() ?? '';

    events.push({
      timestamp: event.eventTimestamp?.toISOString() ?? new Date().toISOString(),
      parameterName,
      oldValue: props['previousValue'] ?? props['oldValue'] ?? '',
      newValue: props['newValue'] ?? props['updatedValue'] ?? '',
      caller: event.caller ?? '',
      operationName: event.operationName?.value ?? '',
    });
  }

  return events.sort(
    (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
  );
}

/**
 * Compares configurations across multiple servers.
 * Fetches all parameters for each server in parallel and flags differences.
 * Only returns parameters where at least one server has a different value.
 */
export async function compareConfigurations(
  servers: { subscriptionId: string; resourceGroup: string; serverName: string; resourceId?: string }[]
): Promise<ConfigComparison[]> {
  // Fetch all configurations in parallel
  const results = await Promise.all(
    servers.map(async (server) => {
      const params = await listParameters(
        server.subscriptionId,
        server.resourceGroup,
        server.serverName,
        server.resourceId
      );
      const serverId = server.resourceId ?? `/subscriptions/${server.subscriptionId}/resourceGroups/${server.resourceGroup}/providers/Microsoft.DBforPostgreSQL/flexibleServers/${server.serverName}`;
      return { serverId, serverName: server.serverName, params };
    })
  );

  // Build a map of parameterName → server values
  const paramMap = new Map<string, { serverId: string; serverName: string; value: string }[]>();

  for (const { serverId, serverName, params } of results) {
    for (const param of params) {
      if (!paramMap.has(param.name)) {
        paramMap.set(param.name, []);
      }
      paramMap.get(param.name)!.push({ serverId, serverName, value: param.value });
    }
  }

  // Filter to only parameters with differences
  const comparisons: ConfigComparison[] = [];

  for (const [parameterName, serverValues] of paramMap) {
    const uniqueValues = new Set(serverValues.map((sv) => sv.value));
    const hasDifferences = uniqueValues.size > 1;

    if (hasDifferences) {
      comparisons.push({ parameterName, servers: serverValues, hasDifferences });
    }
  }

  return comparisons.sort((a, b) => a.parameterName.localeCompare(b.parameterName));
}
