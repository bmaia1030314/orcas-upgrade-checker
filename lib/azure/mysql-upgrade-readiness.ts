/**
 * Major Version Upgrade Readiness — pre-upgrade checks for MySQL Flexible Server.
 *
 * Runs automated validations before a MySQL major version upgrade:
 * read-replica versions, Azure schema validation, backup status,
 * XA transactions, available target versions, and server state.
 */

import {
  MySQLManagementFlexibleServerClient,
  type Server as MySqlServer,
} from '@azure/arm-mysql-flexible';
import { getCredential, getAccessToken } from '@/lib/auth/session';
import { fetchAzureArm } from '@/lib/azure/arm-request';
import {
  getMySqlUpgradeTargets,
  compareVersionValues,
} from './upgrade-target-versions';
import { parseResourceId } from './utils';
import { getErrorMessage, getRecordValue, isRecord } from './type-guards';
import { computeUpgradeOverallStatus } from './upgrade-readiness-status';
import type {
  UpgradeCheck,
  UpgradeReadinessReport,
  UpgradeCheckStatus,
} from '@/types/azure';

// Singleton client cache
const mysqlClients = new Map<string, MySQLManagementFlexibleServerClient>();

function getMySqlClient(subscriptionId: string): MySQLManagementFlexibleServerClient {
  if (!mysqlClients.has(subscriptionId)) {
    mysqlClients.set(
      subscriptionId,
      new MySQLManagementFlexibleServerClient(getCredential(), subscriptionId),
    );
  }
  return mysqlClients.get(subscriptionId)!;
}

// ---------------------------------------------------------------------------
// Helper to build an UpgradeCheck result
// ---------------------------------------------------------------------------

function check(
  id: string,
  name: string,
  category: UpgradeCheck['category'],
  status: UpgradeCheckStatus,
  message: string,
  opts?: { detail?: string; remediation?: string; blocking?: boolean },
): UpgradeCheck {
  return {
    id,
    name,
    category,
    status,
    message,
    detail: opts?.detail,
    remediation: opts?.remediation,
    blocking: opts?.blocking ?? false,
  };
}

async function withCheckWarningFallback(
  fallback: {
    id: string;
    name: string;
    category: UpgradeCheck['category'];
  },
  evaluate: () => Promise<UpgradeCheck>,
): Promise<UpgradeCheck> {
  try {
    return await evaluate();
  } catch (error: unknown) {
    return check(
      fallback.id,
      fallback.name,
      fallback.category,
      'warning',
      `Check failed: ${getErrorMessage(error)}`,
    );
  }
}

function extractAzureMessages(items: unknown, label: 'Warning' | 'Error'): string[] {
  if (!Array.isArray(items)) {
    return [];
  }

  return items.map((item) => {
    if (isRecord(item)) {
      const message = getRecordValue(item, 'message');
      if (typeof message === 'string' && message.length > 0) {
        return `${label}: ${message}`;
      }
    }
    return `${label}: ${String(item ?? '')}`;
  });
}

// ---------------------------------------------------------------------------
// Check 1: Read Replicas Version
// ---------------------------------------------------------------------------

async function checkReplicaVersions(
  client: MySQLManagementFlexibleServerClient,
  resourceGroup: string,
  serverName: string,
  primaryVersion: string,
): Promise<UpgradeCheck> {
  const replicas: { name: string; version: string }[] = [];
  for await (const replica of client.replicas.listByServer(resourceGroup, serverName)) {
    replicas.push({
      name: replica.name ?? 'unknown',
      version: replica.version ?? '',
    });
  }

  if (replicas.length === 0) {
    return check('mysql-check-replicas', 'Read Replica Versions', 'replication', 'pass',
      'No read replicas detected');
  }

  const olderReplicas = replicas.filter(
    (r) => compareVersionValues(r.version, primaryVersion) < 0,
  );
  if (olderReplicas.length > 0) {
    return check('mysql-check-replicas', 'Read Replica Versions', 'replication', 'fail',
      'Read replicas with an older MySQL version should be upgraded before the Primary Server', {
        detail: `Found ${olderReplicas.length} replica(s) with older version: ${olderReplicas.map((r) => `${r.name} (${r.version})`).join(', ')}`,
        remediation: 'Upgrade read replicas to match or exceed the primary server version before upgrading the primary',
        blocking: true,
      });
  }

  const sameVersionReplicas = replicas.filter((r) => r.version === primaryVersion);
  if (sameVersionReplicas.length > 0) {
    return check('mysql-check-replicas', 'Read Replica Versions', 'replication', 'warning',
      'Read replicas must be upgraded before the primary server', {
        detail: `Found ${sameVersionReplicas.length} replica(s) on same version (${primaryVersion}): ${sameVersionReplicas.map((r) => r.name).join(', ')}`,
        remediation: 'Upgrade all read replicas first, then upgrade the primary server',
      });
  }

  return check('mysql-check-replicas', 'Read Replica Versions', 'replication', 'pass',
    `All ${replicas.length} replica(s) are on a newer version than the primary`);
}

// ---------------------------------------------------------------------------
// Check 2: Azure Validate (checkServerVersionUpgradeAvailability)
// ---------------------------------------------------------------------------

async function checkAzureValidation(
  subscriptionId: string,
  resourceGroup: string,
  serverName: string,
): Promise<UpgradeCheck> {
  try {
    const token = await getAccessToken();
    const url =
      `https://management.azure.com/subscriptions/${subscriptionId}` +
      `/resourceGroups/${resourceGroup}` +
      `/providers/Microsoft.DBforMySQL/flexibleServers/${serverName}` +
      `/checkServerVersionUpgradeAvailability?api-version=2023-12-30`;

    const response = await fetchAzureArm(url, {
      token,
      operation: `checking MySQL upgrade availability for server '${serverName}'`,
      method: 'POST',
      body: JSON.stringify({}),
    });

    if (response.status === 404 || response.status >= 500) {
      return check('mysql-check-azure-validate', 'Azure Version Upgrade Validation', 'server', 'info',
        'Azure validation API is not available for this server', {
          detail: `HTTP ${response.status} from checkServerVersionUpgradeAvailability`,
          remediation: 'Use the Azure Portal to validate version upgrade compatibility',
        });
    }

    if (!response.ok) {
      const errorBody = await response.text().catch(() => '');
      return check('mysql-check-azure-validate', 'Azure Version Upgrade Validation', 'server', 'warning',
        `Azure validation returned an error: HTTP ${response.status}`, {
          detail: errorBody.substring(0, 500),
          remediation: 'Check the Azure Portal for version upgrade compatibility details',
        });
    }

    const result: unknown = await response.json();

    // Parse warnings/errors from Azure response
    const properties = getRecordValue(result, 'properties');
    const warnings = getRecordValue(properties, 'warnings');
    const errors = getRecordValue(properties, 'errors');
    const warningMessages = extractAzureMessages(warnings, 'Warning');
    const errorMessages = extractAzureMessages(errors, 'Error');
    const messages = [...warningMessages, ...errorMessages];

    if (errorMessages.length > 0) {
      return check('mysql-check-azure-validate', 'Azure Version Upgrade Validation', 'server', 'fail',
        'Azure detected schema compatibility issues', {
          detail: messages.join('\n'),
          remediation: 'Resolve the reported errors before attempting upgrade',
          blocking: true,
        });
    }

    if (messages.length > 0) {
      return check('mysql-check-azure-validate', 'Azure Version Upgrade Validation', 'server', 'warning',
        'Azure detected potential upgrade warnings', {
          detail: messages.join('\n'),
          remediation: 'Review and address warnings before upgrading',
        });
    }

    return check('mysql-check-azure-validate', 'Azure Version Upgrade Validation', 'server', 'pass',
      'Azure schema compatibility check passed');
  } catch (err: unknown) {
    return check('mysql-check-azure-validate', 'Azure Version Upgrade Validation', 'server', 'info',
      'Could not run Azure validation check', {
        detail: getErrorMessage(err),
        remediation: 'Use the Azure Portal to validate version upgrade compatibility',
      });
  }
}

// ---------------------------------------------------------------------------
// Check 3: Backup Status
// ---------------------------------------------------------------------------

async function checkBackupStatus(
  client: MySQLManagementFlexibleServerClient,
  resourceGroup: string,
  serverName: string,
): Promise<UpgradeCheck> {
  const backups: { name: string; completedTime: Date | undefined }[] = [];
  for await (const b of client.backups.listByServer(resourceGroup, serverName)) {
    backups.push({
      name: b.name ?? '',
      completedTime: b.completedTime,
    });
  }

  if (backups.length === 0) {
    return check('mysql-check-backup', 'Backup Status', 'server', 'warning',
      'No backups found for this server', {
        detail: 'A recent backup is strongly recommended before performing a major version upgrade',
        remediation: 'Trigger on-demand backup via Azure Portal or CLI before upgrading',
      });
  }

  // Find the most recent backup
  const now = Date.now();
  const twentyFourHoursMs = 24 * 60 * 60 * 1000;
  const recent = backups
    .filter((b) => b.completedTime)
    .sort((a, b) => (b.completedTime!.getTime()) - (a.completedTime!.getTime()));

  if (recent.length === 0) {
    return check('mysql-check-backup', 'Backup Status', 'server', 'warning',
      'Backups exist but none have a recorded completion time', {
        remediation: 'Trigger on-demand backup via Azure Portal or CLI before upgrading',
      });
  }

  const latestTime = recent[0].completedTime!.getTime();
  const ageMs = now - latestTime;

  if (ageMs > twentyFourHoursMs) {
    const hoursAgo = Math.round(ageMs / (60 * 60 * 1000));
    return check('mysql-check-backup', 'Backup Status', 'server', 'warning',
      `Most recent backup is ${hoursAgo} hours old`, {
        detail: `Latest backup: ${recent[0].name} completed at ${recent[0].completedTime!.toISOString()}`,
        remediation: 'Trigger on-demand backup via Azure Portal or CLI before upgrading',
      });
  }

  return check('mysql-check-backup', 'Backup Status', 'server', 'pass',
    'Recent backup exists within the last 24 hours', {
      detail: `Latest backup: ${recent[0].name} completed at ${recent[0].completedTime!.toISOString()}`,
    });
}

// ---------------------------------------------------------------------------
// Check 4: XA Transactions Warning
// ---------------------------------------------------------------------------

function checkXaTransactions(): UpgradeCheck {
  return check('mysql-check-xa', 'XA Transactions', 'objects', 'info',
    'Ensure no active or pending XA transactions exist', {
      detail: "Run `XA RECOVER;` on your database. For any transactions found, use `XA ROLLBACK '{xid}';` to roll back each one.",
      remediation: "XA transactions in 'prepared' state will block the upgrade. Check and resolve before proceeding.",
    });
}

// ---------------------------------------------------------------------------
// Check 5: Available Target Versions
// ---------------------------------------------------------------------------

function checkAvailableVersions(currentVersion: string): UpgradeCheck {
  const available = getMySqlUpgradeTargets(currentVersion);

  if (available.length === 0) {
    return check('mysql-check-versions', 'Available Target Versions', 'server', 'info',
      'Server is already on the latest available version', {
        detail: `Current version: ${currentVersion}`,
      });
  }

  return check('mysql-check-versions', 'Available Target Versions', 'server', 'pass',
    `Available upgrade targets: ${available.join(', ')}`, {
      detail: `Current version: ${currentVersion}`,
    });
}

// ---------------------------------------------------------------------------
// Check 6: Server State
// ---------------------------------------------------------------------------

function checkServerState(serverState: string): UpgradeCheck {
  const normalizedState = serverState || 'Unknown';

  if (normalizedState !== 'Ready') {
    return check('mysql-check-state', 'Server State', 'server', 'fail',
      `Server is in '${normalizedState}' state — must be 'Ready' to upgrade`, {
        detail: `Current state: ${normalizedState}`,
        remediation: 'Start the server before attempting upgrade',
        blocking: true,
      });
  }

  return check('mysql-check-state', 'Server State', 'server', 'pass',
    'Server is in Ready state');
}

// ---------------------------------------------------------------------------
// Check 7: Burstable SKU (compute tier)
// ---------------------------------------------------------------------------

function checkBurstableSku(serverDetails: Pick<MySqlServer, 'sku'>): UpgradeCheck {
  const tier = serverDetails.sku?.tier ?? '';
  const skuName = serverDetails.sku?.name ?? '';

  if (tier.toLowerCase() === 'burstable' || skuName.toLowerCase().startsWith('standard_b')) {
    return check('mysql-check-burstable', 'Burstable SKU Compute Tier', 'server', 'warning',
      'Server uses Burstable SKU — will be temporarily upgraded to General Purpose during upgrade', {
        detail: `Current SKU: ${skuName} (${tier}). Burstable instances are credit-based and may lack resources for upgrade. Azure will automatically scale to General Purpose during the upgrade and revert to B2S afterward.`,
        remediation: 'The system handles this automatically. After upgrade, you can choose to stay on General Purpose or revert to Burstable (defaults to B2S). You will be charged for General Purpose resources during the upgrade period.',
      });
  }

  return check('mysql-check-burstable', 'Burstable SKU Compute Tier', 'server', 'pass',
    `Compute tier is compatible: ${tier || 'General Purpose'} (${skuName})`);
}

// ---------------------------------------------------------------------------
// Check 8: Deprecated sql_mode values
// ---------------------------------------------------------------------------

async function checkDeprecatedSqlModes(
  client: MySQLManagementFlexibleServerClient,
  resourceGroup: string,
  serverName: string,
  targetVersion?: string,
): Promise<UpgradeCheck> {
  // These sql_mode values are removed in MySQL 8.0+
  const deprecatedModes = [
    'NO_AUTO_CREATE_USER',
    'NO_FIELD_OPTIONS',
    'NO_KEY_OPTIONS',
    'NO_TABLE_OPTIONS',
  ];

  try {
    const param = await client.configurations.get(resourceGroup, serverName, 'sql_mode');
    const currentModes = (param.value ?? '').toUpperCase();

    const foundDeprecated = deprecatedModes.filter((m) => currentModes.includes(m));

    if (foundDeprecated.length > 0) {
      const isUpgradingTo8OrHigher =
        !targetVersion || compareVersionValues(targetVersion, '8.0.0') >= 0;
      return check('mysql-check-sql-mode', 'Deprecated sql_mode Values', 'compatibility', isUpgradingTo8OrHigher ? 'fail' : 'warning',
        `Found deprecated sql_mode values: ${foundDeprecated.join(', ')}`, {
          detail: `Current sql_mode: ${param.value}\n\nThe following values are no longer supported in MySQL 8.0+: ${foundDeprecated.join(', ')}`,
          remediation: 'Remove deprecated sql_mode values using the Server Parameters blade in Azure Portal before upgrading. Failure to do so will cause deployment failure.',
          blocking: isUpgradingTo8OrHigher,
        });
    }

    return check('mysql-check-sql-mode', 'Deprecated sql_mode Values', 'compatibility', 'pass',
      'No deprecated sql_mode values detected', {
        detail: `Current sql_mode: ${param.value ?? '(default)'}`,
      });
  } catch {
    return check('mysql-check-sql-mode', 'Deprecated sql_mode Values', 'compatibility', 'info',
      'Could not read sql_mode parameter', {
        remediation: 'Manually verify that sql_mode does not include NO_AUTO_CREATE_USER, NO_FIELD_OPTIONS, NO_KEY_OPTIONS, or NO_TABLE_OPTIONS',
      });
  }
}

// ---------------------------------------------------------------------------
// Check 9: Mixed-operation guardrail
// ---------------------------------------------------------------------------

function checkMixedOperationGuardrail(): UpgradeCheck {
  return check(
    'mysql-check-mixed-operations',
    'Upgrade Request Isolation',
    'server',
    'info',
    'Do not combine major upgrade with other server property changes in one request',
    {
      detail:
        'Azure recommends submitting the major version upgrade as a dedicated operation. Combining SKU, storage, network, or parameter changes in the same request can increase failure risk.',
      remediation:
        'Run pre-upgrade configuration changes first, wait for completion, then execute major version upgrade in a separate operation.',
    },
  );
}

// ---------------------------------------------------------------------------
// Check 10: Point-in-time restore recommendation
// ---------------------------------------------------------------------------

function checkPitrRecommendation(): UpgradeCheck {
  return check('mysql-check-pitr', 'Test on Restored Copy', 'server', 'info',
    'Recommended: Perform the upgrade on a restored server copy first, not directly on production', {
      detail: 'Create a point-in-time restore of your server and test the upgrade on the copy. This validates the upgrade process without risking your production data.',
      remediation: 'Use Azure Portal or CLI: az mysql flexible-server restore --source-server <original> --name <copy> --restore-point-in-time <timestamp>',
    });
}

// ---------------------------------------------------------------------------
// Check 11: Online validation limitation for 8.0 to 8.4
// ---------------------------------------------------------------------------

function checkOnlineValidationLimitation(
  currentVersion: string,
  targetVersion?: string,
): UpgradeCheck | null {
  const is80 = currentVersion.startsWith('8.0');
  const target84 = targetVersion === '8.4.0' || targetVersion?.startsWith('8.4');

  if (is80 && target84) {
    return check('mysql-check-84-validation', 'Online Validation Not Available (8.0 → 8.4)', 'compatibility', 'info',
      'Online validation is not currently supported for 8.0 to 8.4 upgrades', {
        detail: 'Azure\'s built-in Validate feature does not yet support 8.0 to 8.4 major version upgrades. Use the MySQL Shell community tool to perform pre-upgrade validation.',
        remediation: 'Run util.checkForServerUpgrade() from MySQL Shell with targetVersion 8.4 and upload the report here for analysis.',
      });
  }

  return null;
}

// ---------------------------------------------------------------------------
// Main entry point
// ---------------------------------------------------------------------------

export async function runMySQLUpgradeChecks(
  resourceId: string,
  targetVersion?: string,
): Promise<UpgradeReadinessReport> {
  const { subscriptionId, resourceGroup, serverName, databaseType } = parseResourceId(resourceId);

  if (databaseType !== 'mysql') {
    throw new Error('MySQL upgrade readiness checks are only supported for MySQL Flexible Server');
  }

  const client = getMySqlClient(subscriptionId);

  // Fetch server details first (needed for version, state, and SKU)
  const serverDetails = await client.servers.get(resourceGroup, serverName);
  const currentVersion = serverDetails.version ?? '';
  const serverState = serverDetails.state ?? '';

  // Run all independent checks in parallel
  const [replicaCheck, azureValidation, backupCheck, sqlModeCheck] = await Promise.all([
    withCheckWarningFallback(
      { id: 'mysql-check-replicas', name: 'Read Replica Versions', category: 'replication' },
      () => checkReplicaVersions(client, resourceGroup, serverName, currentVersion),
    ),
    withCheckWarningFallback(
      {
        id: 'mysql-check-azure-validate',
        name: 'Azure Version Upgrade Validation',
        category: 'server',
      },
      () => checkAzureValidation(subscriptionId, resourceGroup, serverName),
    ),
    withCheckWarningFallback(
      { id: 'mysql-check-backup', name: 'Backup Status', category: 'server' },
      () => checkBackupStatus(client, resourceGroup, serverName),
    ),
    withCheckWarningFallback(
      {
        id: 'mysql-check-sql-mode',
        name: 'Deprecated sql_mode Values',
        category: 'compatibility',
      },
      () => checkDeprecatedSqlModes(client, resourceGroup, serverName, targetVersion),
    ),
  ]);

  // Synchronous checks
  const checks: UpgradeCheck[] = [];

  checks.push(checkServerState(serverState));
  checks.push(replicaCheck);
  checks.push(checkBurstableSku(serverDetails));
  checks.push(sqlModeCheck);
  checks.push(checkMixedOperationGuardrail());
  checks.push(azureValidation);

  // Add 8.0→8.4 validation limitation note if applicable
  const validationLimitation = checkOnlineValidationLimitation(currentVersion, targetVersion);
  if (validationLimitation) {
    checks.push(validationLimitation);
  }

  checks.push(backupCheck);
  checks.push(checkPitrRecommendation());
  checks.push(checkXaTransactions());
  checks.push(checkAvailableVersions(currentVersion));

  const availableVersions = getMySqlUpgradeTargets(currentVersion);

  const overallStatus = computeUpgradeOverallStatus(checks);

  return {
    serverId: resourceId,
    serverName,
    currentVersion,
    availableVersions,
    targetVersion,
    timestamp: new Date().toISOString(),
    overallStatus,
    checks,
    summary: {
      total: checks.length,
      passed: checks.filter((c) => c.status === 'pass').length,
      failed: checks.filter((c) => c.status === 'fail').length,
      warnings: checks.filter((c) => c.status === 'warning').length,
    },
  };
}
