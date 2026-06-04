/**
 * PostgreSQL Flexible Server provider.
 *
 * Implements DatabaseProvider by wrapping @azure/arm-postgresql-flexible.
 * Singleton SDK client per subscription.
 */

import { PostgreSQLManagementFlexibleServerClient } from '@azure/arm-postgresql-flexible';
import { getCredential } from '@/lib/auth/session';
import { parseResourceId } from '@/lib/azure/utils';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import type { DatabaseProvider, DatabaseType } from './types';
import type {
  ServerParameter,
  FirewallRule,
  BackupConfig,
  RestoreRequest,
  ServerLifecycleAction,
} from '@/types/azure';

const clients: Map<string, PostgreSQLManagementFlexibleServerClient> = new Map();

const execFileAsync = promisify(execFile);

function getClient(subscriptionId: string): PostgreSQLManagementFlexibleServerClient {
  if (!clients.has(subscriptionId)) {
    clients.set(
      subscriptionId,
      new PostgreSQLManagementFlexibleServerClient(getCredential(), subscriptionId)
    );
  }
  return clients.get(subscriptionId)!;
}

export class PostgreSQLProvider implements DatabaseProvider {
  readonly type: DatabaseType = 'postgresql';
  readonly resourceType = 'microsoft.dbforpostgresql/flexibleservers';
  readonly displayName = 'Azure Database for PostgreSQL';
  readonly icon = '🐘';
  readonly metricNamespace = 'Microsoft.DBforPostgreSQL/flexibleServers';

  getResourceGraphFilter(): string {
    return 'type == "microsoft.dbforpostgresql/flexibleservers"';
  }

  getMetricNames(): Record<string, string> {
    return {
      // Core compute
      cpu_percent: 'cpu_percent',
      memory_percent: 'memory_percent',

      // Storage
      storage_percent: 'storage_percent',
      storage_used: 'storage_used',
      storage_free: 'storage_free',
      txlogs_storage_used: 'txlogs_storage_used',
      backup_storage_used: 'backup_storage_used',
      database_size_bytes: 'database_size_bytes',

      // Connections
      active_connections: 'active_connections',
      connections_failed: 'connections_failed',
      connections_succeeded: 'connections_succeeded',
      max_connections: 'max_connections',

      // Network
      network_bytes_ingress: 'network_bytes_ingress',
      network_bytes_egress: 'network_bytes_egress',

      // I/O
      read_iops: 'read_iops',
      write_iops: 'write_iops',
      read_throughput: 'read_throughput',
      write_throughput: 'write_throughput',
      io_consumption_percent: 'io_consumption_percent',

      // Transactions
      tps: 'tps',
      xact_commit: 'xact_commit',
      xact_total: 'xact_total',

      // Availability
      is_db_alive: 'is_db_alive',

      // Replication
      physical_replication_delay_in_bytes: 'physical_replication_delay_in_bytes',

      // PgBouncer
      client_connections_active: 'client_connections_active',
      client_connections_waiting: 'client_connections_waiting',
      server_connections_active: 'server_connections_active',
      server_connections_idle: 'server_connections_idle',
      num_pools: 'num_pools',
      total_pooled_connections: 'total_pooled_connections',

      // Autovacuum
      n_live_tup_user_tables: 'n_live_tup_user_tables',
      n_dead_tup_user_tables: 'n_dead_tup_user_tables',
      n_mod_since_analyze_user_tables: 'n_mod_since_analyze_user_tables',
      tables_autovacuumed_user_tables: 'tables_autovacuumed_user_tables',
      autovacuum_count_user_tables: 'autovacuum_count_user_tables',
      bloat_percent: 'bloat_percent',

      // Sessions (Enhanced)
      sessions_by_state: 'sessions_by_state',
      sessions_by_wait_event_type: 'sessions_by_wait_event_type',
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

    await client.servers.beginRestartAndWait(resourceGroup, serverName);
  }

  async upgradeServerMajorVersion(
    subscriptionId: string,
    resourceGroup: string,
    serverName: string,
    targetVersion: string
  ): Promise<void> {
    // Use Azure CLI — the only reliable way to trigger PG Flex major version upgrade.
    // The ARM REST /serverUpgrade endpoint and SDK beginUpdate both fail silently.
    const args = [
      'postgres', 'flexible-server', 'upgrade',
      '--resource-group', resourceGroup,
      '--name', serverName,
      '--version', targetVersion,
      '--subscription', subscriptionId,
      '--yes',
      '--output', 'json',
    ];

    try {
      const { stdout, stderr } = await execFileAsync('az', args, {
        timeout: 30 * 60 * 1000, // 30 min — upgrade is a long-running operation
        shell: true, // Required on Windows where az is az.cmd
      });

      if (stderr && stderr.trim()) {
        console.log(`[PG upgrade] CLI stderr for ${serverName}: ${stderr.trim()}`);
      }

      if (stdout && stdout.trim()) {
        console.log(`[PG upgrade] CLI succeeded for ${serverName}: ${stdout.substring(0, 300)}`);
      }
    } catch (error) {
      const stderr = (error as { stderr?: string }).stderr ?? '';
      const stdout = (error as { stdout?: string }).stdout ?? '';
      const message = error instanceof Error ? error.message : String(error);

      const detail = [
        `CLI upgrade failed for server '${serverName}'`,
        stderr ? `stderr: ${stderr.trim()}` : '',
        stdout ? `stdout: ${stdout.trim()}` : '',
        `error: ${message}`,
      ].filter(Boolean).join('\n');

      throw new Error(detail);
    }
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
        isReadOnly: config.isReadOnly === true,
        isDynamic: config.isDynamicConfig === true,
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
    await client.configurations.beginPutAndWait(
      resourceGroup,
      serverName,
      paramName,
      { value, source: 'user-override' }
    );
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
        .get(resourceGroup, serverName, 'ssl_min_protocol_version')
        .catch(() => null),
    ]);

    return {
      sslEnforcement: sslConfig ? sslConfig.value?.toLowerCase() === 'on' : true,
      minTlsVersion: tlsConfig?.value ?? 'TLSv1.2',
      authConfig: {
        passwordAuth: server.authConfig?.passwordAuth === 'Enabled',
        activeDirectoryAuth: server.authConfig?.activeDirectoryAuth === 'Enabled',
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
        startIpAddress: rule.startIpAddress,
        endIpAddress: rule.endIpAddress,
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
      startIpAddress: result.startIpAddress,
      endIpAddress: result.endIpAddress,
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
    const backup = (server as unknown as Record<string, unknown>).backup as
      | Record<string, unknown>
      | undefined;

    return {
      backupRetentionDays: (backup?.backupRetentionDays as number) ?? 7,
      geoRedundantBackup: (backup?.geoRedundantBackup as string) ?? 'Disabled',
      earliestRestoreDate: backup?.earliestRestoreDate
        ? new Date(backup.earliestRestoreDate as string).toISOString()
        : null,
      backupIntervalHours: backup?.backupIntervalHours as number | undefined,
    };
  }

  async restoreServer(
    request: RestoreRequest & { subscriptionId: string }
  ): Promise<{ operationId: string }> {
    const client = getClient(request.subscriptionId);
    const source = parseResourceId(request.sourceServerId);
    const sourceServer = await client.servers.get(source.resourceGroup, source.serverName);

    const poller = await client.servers.beginCreateOrUpdate(
      request.targetResourceGroup,
      request.targetServerName,
      {
        location: sourceServer.location ?? '',
        createMode: 'PointInTimeRestore',
        sourceServerResourceId: request.sourceServerId,
        pointInTimeUTC: new Date(request.restorePointInTime),
      }
    );

    const operationId =
      (poller as unknown as Record<string, string>).operationId ??
      `restore-${request.targetServerName}-${Date.now()}`;

    return { operationId };
  }
}
