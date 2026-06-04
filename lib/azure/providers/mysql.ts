/**
 * MySQL Flexible Server provider.
 *
 * Implements DatabaseProvider by wrapping @azure/arm-mysql-flexible.
 * Singleton SDK client per subscription.
 */

import { MySQLManagementFlexibleServerClient } from '@azure/arm-mysql-flexible';
import { getAccessToken, getCredential } from '@/lib/auth/session';
import { fetchAzureArm, throwForAzureArmResponse } from '@/lib/azure/arm-request';
import { parseResourceId } from '@/lib/azure/utils';
import type { DatabaseProvider, DatabaseType } from './types';
import type {
  ServerParameter,
  FirewallRule,
  BackupConfig,
  RestoreRequest,
  ServerLifecycleAction,
} from '@/types/azure';

const clients: Map<string, MySQLManagementFlexibleServerClient> = new Map();
const ARM_BASE = 'https://management.azure.com';
const MYSQL_API_VERSION = '2023-12-30';

function getClient(subscriptionId: string): MySQLManagementFlexibleServerClient {
  if (!clients.has(subscriptionId)) {
    clients.set(
      subscriptionId,
      new MySQLManagementFlexibleServerClient(getCredential(), subscriptionId)
    );
  }
  return clients.get(subscriptionId)!;
}

export class MySQLProvider implements DatabaseProvider {
  readonly type: DatabaseType = 'mysql';
  readonly resourceType = 'microsoft.dbformysql/flexibleservers';
  readonly displayName = 'Azure Database for MySQL';
  readonly icon = '🐬';
  readonly metricNamespace = 'Microsoft.DBforMySQL/flexibleServers';

  getResourceGraphFilter(): string {
    return 'type == "microsoft.dbformysql/flexibleservers"';
  }

  getMetricNames(): Record<string, string> {
    return {
      cpu_percent: 'cpu_percent',
      memory_percent: 'memory_percent',
      storage_percent: 'storage_percent',
      active_connections: 'active_connections',
      io_consumption_percent: 'io_consumption_percent',
      network_bytes_ingress: 'network_bytes_ingress',
      network_bytes_egress: 'network_bytes_egress',
      aborted_connections: 'aborted_connections',
      queries: 'Queries',
    };
  }

  // --- Server management ---

  async getServerDetails(
    subscriptionId: string,
    resourceGroup: string,
    serverName: string
  ): Promise<Record<string, unknown>> {
    const client = getClient(subscriptionId);
    const server = await client.servers.get(resourceGroup, serverName);
    return server as unknown as Record<string, unknown>;
  }

  async performServerLifecycleAction(
    subscriptionId: string,
    resourceGroup: string,
    serverName: string,
    action: ServerLifecycleAction
  ): Promise<void> {
    const client = getClient(subscriptionId);

    if (action === 'start') {
      await client.servers.beginStartAndWait(resourceGroup, serverName);
      return;
    }

    if (action === 'stop') {
      await client.servers.beginStopAndWait(resourceGroup, serverName);
      return;
    }

    await client.servers.beginRestartAndWait(resourceGroup, serverName, {});
  }

  async upgradeServerMajorVersion(
    subscriptionId: string,
    resourceGroup: string,
    serverName: string,
    targetVersion: string
  ): Promise<void> {
    const token = await getAccessToken();
    const url =
      `${ARM_BASE}/subscriptions/${subscriptionId}` +
      `/resourceGroups/${resourceGroup}` +
      `/providers/Microsoft.DBforMySQL/flexibleServers/${serverName}` +
      `?api-version=${MYSQL_API_VERSION}`;

    const response = await fetchAzureArm(url, {
      token,
      operation: `triggering MySQL major version upgrade for server '${serverName}'`,
      method: 'PATCH',
      body: JSON.stringify({
        properties: {
          version: targetVersion,
        },
      }),
    });
    await throwForAzureArmResponse(response, 'Failed to trigger MySQL major version upgrade');
  }

  async deleteServer(
    subscriptionId: string,
    resourceGroup: string,
    serverName: string
  ): Promise<void> {
    const client = getClient(subscriptionId);
    await client.servers.beginDeleteAndWait(resourceGroup, serverName);
  }

  // --- Configuration ---

  async listParameters(
    subscriptionId: string,
    resourceGroup: string,
    serverName: string
  ): Promise<ServerParameter[]> {
    const client = getClient(subscriptionId);
    const parameters: ServerParameter[] = [];

    for await (const config of client.configurations.listByServer(resourceGroup, serverName)) {
      parameters.push({
        name: config.name ?? '',
        value: config.value ?? '',
        defaultValue: config.defaultValue ?? '',
        source: config.source ?? 'system-default',
        dataType: config.dataType ?? 'string',
        allowedValues: config.allowedValues ?? undefined,
        description: config.description ?? undefined,
        isReadOnly: config.isReadOnly === 'True' || config.isReadOnly === 'true',
        isDynamic: config.isConfigPendingRestart !== 'True' && config.isConfigPendingRestart !== 'true',
      });
    }

    return parameters;
  }

  async updateParameter(
    subscriptionId: string,
    resourceGroup: string,
    serverName: string,
    paramName: string,
    value: string
  ): Promise<void> {
    const client = getClient(subscriptionId);
    const poller = await client.configurations.beginUpdate(
      resourceGroup,
      serverName,
      paramName,
      { value, source: 'user-override' }
    );
    await poller.pollUntilDone();
  }

  // --- Security ---

  async getSecurityConfig(
    subscriptionId: string,
    resourceGroup: string,
    serverName: string
  ): Promise<{
    sslEnforcement: boolean;
    minTlsVersion: string;
    authConfig: Record<string, boolean>;
  }> {
    const client = getClient(subscriptionId);

    const [server, sslConfig, tlsConfig] = await Promise.all([
      client.servers.get(resourceGroup, serverName),
      client.configurations
        .get(resourceGroup, serverName, 'require_secure_transport')
        .catch(() => null),
      client.configurations
        .get(resourceGroup, serverName, 'tls_version')
        .catch(() => null),
    ]);

    const adAuth = (server as unknown as Record<string, unknown>).identity != null;

    return {
      sslEnforcement: sslConfig ? sslConfig.value?.toUpperCase() === 'ON' : true,
      minTlsVersion: tlsConfig?.value ?? 'TLSv1.2',
      authConfig: {
        passwordAuth: true, // MySQL Flex always has password auth
        activeDirectoryAuth: adAuth,
      },
    };
  }

  async listFirewallRules(
    subscriptionId: string,
    resourceGroup: string,
    serverName: string
  ): Promise<FirewallRule[]> {
    const client = getClient(subscriptionId);
    const rules: FirewallRule[] = [];

    for await (const rule of client.firewallRules.listByServer(resourceGroup, serverName)) {
      rules.push({
        id: rule.id ?? '',
        name: rule.name ?? '',
        startIpAddress: rule.startIpAddress ?? '',
        endIpAddress: rule.endIpAddress ?? '',
      });
    }

    return rules;
  }

  async createFirewallRule(
    subscriptionId: string,
    resourceGroup: string,
    serverName: string,
    rule: { name: string; startIpAddress: string; endIpAddress: string }
  ): Promise<FirewallRule> {
    const client = getClient(subscriptionId);

    const poller = await client.firewallRules.beginCreateOrUpdate(
      resourceGroup,
      serverName,
      rule.name,
      { startIpAddress: rule.startIpAddress, endIpAddress: rule.endIpAddress }
    );
    const result = await poller.pollUntilDone();

    return {
      id: result.id ?? '',
      name: result.name ?? rule.name,
      startIpAddress: result.startIpAddress ?? rule.startIpAddress,
      endIpAddress: result.endIpAddress ?? rule.endIpAddress,
    };
  }

  async deleteFirewallRule(
    subscriptionId: string,
    resourceGroup: string,
    serverName: string,
    ruleName: string
  ): Promise<void> {
    const client = getClient(subscriptionId);
    const poller = await client.firewallRules.beginDelete(
      resourceGroup,
      serverName,
      ruleName
    );
    await poller.pollUntilDone();
  }

  // --- Backups ---

  async getBackupConfig(
    subscriptionId: string,
    resourceGroup: string,
    serverName: string
  ): Promise<BackupConfig> {
    const client = getClient(subscriptionId);
    const server = await client.servers.get(resourceGroup, serverName);
    const backup = server.backup;

    return {
      backupRetentionDays: backup?.backupRetentionDays ?? 7,
      geoRedundantBackup: backup?.geoRedundantBackup ?? 'Disabled',
      earliestRestoreDate: backup?.earliestRestoreDate
        ? new Date(backup.earliestRestoreDate).toISOString()
        : null,
      backupIntervalHours: undefined, // MySQL Flex doesn't expose this
    };
  }

  async restoreServer(
    request: RestoreRequest & { subscriptionId: string }
  ): Promise<{ operationId: string }> {
    const client = getClient(request.subscriptionId);
    const source = parseResourceId(request.sourceServerId);
    const sourceServer = await client.servers.get(source.resourceGroup, source.serverName);

    // MySQL uses beginCreate with createMode: 'PointInTimeRestore'
    const poller = await client.servers.beginCreate(
      request.targetResourceGroup,
      request.targetServerName,
      {
        location: sourceServer.location ?? '',
        createMode: 'PointInTimeRestore',
        sourceServerResourceId: request.sourceServerId,
        restorePointInTime: new Date(request.restorePointInTime),
      }
    );

    const operationId =
      (poller as unknown as Record<string, string>).operationId ??
      `restore-${request.targetServerName}-${Date.now()}`;

    return { operationId };
  }
}
