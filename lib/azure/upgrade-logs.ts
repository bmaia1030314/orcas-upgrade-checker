/**
 * Azure Upgrade Logs service for PostgreSQL Flexible Servers.
 *
 * Manages PG_Upgrade_Logs access via server parameters:
 *   - logfiles.download_enable (ON/OFF)
 *   - logfiles.retention_days  (number of days)
 *
 * Log files are fetched via the ARM logFiles API.
 */

import { PostgreSQLManagementFlexibleServerClient } from '@azure/arm-postgresql-flexible';
import { getCredential } from '@/lib/auth/session';
import { parseResourceId } from './utils';
import type { UpgradeLogFile, UpgradeLogConfig } from '@/types/azure';

// Singleton client cache keyed by subscriptionId
const pgClients = new Map<string, PostgreSQLManagementFlexibleServerClient>();

function getPgClient(subscriptionId: string): PostgreSQLManagementFlexibleServerClient {
  let client = pgClients.get(subscriptionId);
  if (!client) {
    client = new PostgreSQLManagementFlexibleServerClient(getCredential(), subscriptionId);
    pgClients.set(subscriptionId, client);
  }
  return client;
}

const MIN_RETENTION_DAYS = 1;
const MAX_RETENTION_DAYS = 35;

/**
 * Get current log config by reading server parameters.
 */
export async function getUpgradeLogConfig(resourceId: string): Promise<UpgradeLogConfig> {
  const { subscriptionId, resourceGroup, serverName } = parseResourceId(resourceId);
  const client = getPgClient(subscriptionId);

  let downloadEnabled = false;
  let retentionDays = 3;

  try {
    const dlParam = await client.configurations.get(resourceGroup, serverName, 'logfiles.download_enable');
    downloadEnabled = dlParam.value?.toLowerCase() === 'on';
  } catch { /* param may not exist */ }

  try {
    const retParam = await client.configurations.get(resourceGroup, serverName, 'logfiles.retention_days');
    retentionDays = parseInt(retParam.value ?? '3', 10);
  } catch { /* param may not exist */ }

  return { downloadEnabled, retentionDays };
}

/**
 * Enable or disable upgrade logs by updating server parameters.
 */
export async function setUpgradeLogConfig(
  resourceId: string,
  config: { downloadEnabled?: boolean; retentionDays?: number }
): Promise<UpgradeLogConfig> {
  const { subscriptionId, resourceGroup, serverName } = parseResourceId(resourceId);
  const client = getPgClient(subscriptionId);

  if (config.downloadEnabled !== undefined) {
    await client.configurations.beginUpdate(resourceGroup, serverName, 'logfiles.download_enable', {
      value: config.downloadEnabled ? 'ON' : 'OFF',
      source: 'user-override',
    });
  }

  if (config.retentionDays !== undefined) {
    if (!Number.isInteger(config.retentionDays)) {
      throw new Error('retentionDays must be an integer.');
    }
    if (config.retentionDays < MIN_RETENTION_DAYS || config.retentionDays > MAX_RETENTION_DAYS) {
      throw new Error(
        `retentionDays must be between ${MIN_RETENTION_DAYS} and ${MAX_RETENTION_DAYS}.`,
      );
    }

    await client.configurations.beginUpdate(resourceGroup, serverName, 'logfiles.retention_days', {
      value: String(config.retentionDays),
      source: 'user-override',
    });
  }

  return getUpgradeLogConfig(resourceId);
}

/**
 * List available log files (includes PG_Upgrade_Logs and server logs).
 */
export async function listUpgradeLogs(resourceId: string): Promise<UpgradeLogFile[]> {
  const { subscriptionId, resourceGroup, serverName } = parseResourceId(resourceId);
  const client = getPgClient(subscriptionId);
  const logs: UpgradeLogFile[] = [];

  try {
    for await (const logFile of client.capturedLogs.listByServer(resourceGroup, serverName)) {
      logs.push({
        name: logFile.name ?? '',
        sizeInKB: logFile.sizeInKb ?? 0,
        createdTime: logFile.createdTime?.toISOString() ?? '',
        lastModifiedTime: logFile.lastModifiedTime?.toISOString() ?? '',
        url: logFile.url ?? '',
        type: logFile.typePropertiesType ?? '',
      });
    }
  } catch (err) {
    console.error('Failed to list log files:', err);
  }

  return logs;
}
