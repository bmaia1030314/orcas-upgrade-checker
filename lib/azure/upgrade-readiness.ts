/**
 * Major Version Upgrade Readiness — pre-upgrade checks for PostgreSQL Flexible Server.
 *
 * Runs all prerequisite validations before a PG major version upgrade:
 * replicas, storage type, extensions, PostGIS search_path, SCRAM auth,
 * HA status, logical replication, pg_stat_activity views, event triggers,
 * large objects, available versions, and network ports.
 */

import {
  PostgreSQLManagementFlexibleServerClient,
  type Server as PostgreSqlServer,
} from '@azure/arm-postgresql-flexible';
import { MonitorClient } from '@azure/arm-monitor';
import { getCredential } from '@/lib/auth/session';
import { parseResourceId } from './utils';
import { listReplicas } from './replicas';
import { getErrorMessage, getRecordValue } from './type-guards';
import { computeUpgradeOverallStatus } from './upgrade-readiness-status';
import { getPostgreSqlUpgradeTargets } from './upgrade-target-versions';
import type {
  UpgradeCheck,
  UpgradeReadinessReport,
  UpgradeCheckStatus,
} from '@/types/azure';

// Singleton client cache
const pgClients = new Map<string, PostgreSQLManagementFlexibleServerClient>();
const monitorClients = new Map<string, MonitorClient>();

function getPgClient(subscriptionId: string): PostgreSQLManagementFlexibleServerClient {
  if (!pgClients.has(subscriptionId)) {
    pgClients.set(
      subscriptionId,
      new PostgreSQLManagementFlexibleServerClient(getCredential(), subscriptionId),
    );
  }
  return pgClients.get(subscriptionId)!;
}

function getMonitorClient(subscriptionId: string): MonitorClient {
  if (!monitorClients.has(subscriptionId)) {
    monitorClients.set(
      subscriptionId,
      new MonitorClient(getCredential(), subscriptionId),
    );
  }
  return monitorClients.get(subscriptionId)!;
}

const BLOCKING_EXTENSIONS = ['timescaledb', 'orafce', 'postgres_fdw'];
const DROP_RECREATE_EXTENSIONS = ['pg_repack', 'hypopg'];
const PG17_BLOCKED_EXTENSIONS = ['hll', 'pgrouting'];
const PG_STORAGE_HEADROOM_FAIL_THRESHOLD_PERCENT = 10;
const PG_STORAGE_HEADROOM_TARGET_PERCENT = 20;
const PG_STORAGE_HEADROOM_MIN_FREE_GB = 1;

const POSTGIS_SEARCH_PATH_SCHEMAS = [
  'postgis',
  'postgis_raster',
  'postgis_sfcgal',
  'postgis_tiger_geocoder',
  'postgis_topology',
  'address_standardizer',
  'address_standardizer_data_us',
  'fuzzystrmatch',
];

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

function pushCheckWithWarningFallback(
  checks: UpgradeCheck[],
  fallback: {
    id: string;
    name: string;
    category: UpgradeCheck['category'];
  },
  evaluate: () => UpgradeCheck | UpgradeCheck[],
) {
  try {
    const result = evaluate();
    if (Array.isArray(result)) {
      checks.push(...result);
      return;
    }

    checks.push(result);
  } catch (error: unknown) {
    checks.push(
      check(
        fallback.id,
        fallback.name,
        fallback.category,
        'warning',
        `Check failed: ${getErrorMessage(error)}`,
      ),
    );
  }
}

// ---------------------------------------------------------------------------
// Individual check functions
// ---------------------------------------------------------------------------

function checkReplicas(replicas: { id: string }[]): UpgradeCheck {
  if (replicas.length > 0) {
    return check('check-replicas', 'Read Replicas', 'replication', 'fail',
      'Read replicas must be deleted before upgrade', {
        detail: `Found ${replicas.length} read replica(s)`,
        remediation: 'Delete all read replicas, upgrade the primary, then re-create replicas',
        blocking: true,
      });
  }
  return check('check-replicas', 'Read Replicas', 'replication', 'pass',
    'No read replicas detected');
}

function checkStorageType(serverDetails: PostgreSqlServer): UpgradeCheck {
  const storageType: string = (
    serverDetails.storage?.type ??
    getRecordValue(serverDetails.storage, 'storageSku') ??
    ''
  ).toString();
  const blocked = ['ssdv2', 'premiumv2_lrs', 'ultrassd_lrs'];
  if (blocked.some((b) => storageType.toLowerCase().includes(b))) {
    return check('check-storage-type', 'Storage Type', 'storage', 'fail',
      'Servers using SSDv2 storage are not eligible for major version upgrades', {
        detail: `Storage type: ${storageType}`,
        blocking: true,
      });
  }
  return check('check-storage-type', 'Storage Type', 'storage', 'pass',
    `Storage type compatible: ${storageType || 'standard'}`);
}

function normalizeStorageValueToMb(rawValue: number, unit: string | undefined): number {
  const normalizedUnit = (unit ?? '').toLowerCase();
  if (normalizedUnit.includes('byte')) {
    return rawValue / (1024 * 1024);
  }
  if (normalizedUnit.includes('kb')) {
    return rawValue / 1024;
  }
  if (normalizedUnit.includes('mb')) {
    return rawValue;
  }
  if (normalizedUnit.includes('gb')) {
    return rawValue * 1024;
  }
  if (normalizedUnit.includes('tb')) {
    return rawValue * 1024 * 1024;
  }
  // Conservative default: Azure storage_free is typically bytes
  return rawValue / (1024 * 1024);
}

function getMetricName(metricRecord: Record<string, unknown>): string | null {
  const name = getRecordValue(metricRecord, 'name');
  if (name && typeof name === 'object') {
    const metricName = getRecordValue(name, 'value');
    if (typeof metricName === 'string' && metricName.length > 0) {
      return metricName;
    }
    const localizedMetricName = getRecordValue(name, 'localizedValue');
    if (typeof localizedMetricName === 'string' && localizedMetricName.length > 0) {
      return localizedMetricName;
    }
  }

  const metricId = getRecordValue(metricRecord, 'id');
  if (typeof metricId === 'string' && metricId.length > 0) {
    const segments = metricId.split('/');
    return segments[segments.length - 1] ?? null;
  }

  return null;
}

function getLatestMetricValues(
  metricData: unknown,
): Record<string, { value: number; unit?: string }> {
  const values: Record<string, { value: number; unit?: string }> = {};
  if (!metricData || !Array.isArray(metricData)) {
    return values;
  }

  for (const metric of metricData) {
    if (!metric || typeof metric !== 'object') {
      continue;
    }
    const metricRecord = metric as Record<string, unknown>;
    const metricName = getMetricName(metricRecord)?.toLowerCase();
    if (!metricName) {
      continue;
    }

    const unit = typeof metricRecord.unit === 'string' ? metricRecord.unit : undefined;
    const timeseries = metricRecord.timeseries;
    if (!Array.isArray(timeseries) || timeseries.length === 0) {
      continue;
    }

    const firstSeries = timeseries[0];
    if (!firstSeries || typeof firstSeries !== 'object') {
      continue;
    }
    const data = (firstSeries as Record<string, unknown>).data;
    if (!Array.isArray(data) || data.length === 0) {
      continue;
    }

    for (let index = data.length - 1; index >= 0; index -= 1) {
      const point = data[index];
      if (!point || typeof point !== 'object') {
        continue;
      }
      const pointRecord = point as Record<string, unknown>;
      const candidate =
        pointRecord.average ??
        pointRecord.maximum ??
        pointRecord.minimum ??
        pointRecord.total;
      if (typeof candidate === 'number' && Number.isFinite(candidate)) {
        values[metricName] = { value: candidate, unit };
        break;
      }
    }
  }

  return values;
}

async function checkStorageHeadroom(
  subscriptionId: string,
  resourceId: string,
  serverDetails: PostgreSqlServer,
): Promise<UpgradeCheck> {
  try {
    const monitorClient = getMonitorClient(subscriptionId);
    const now = new Date();
    const tenMinutesAgo = new Date(now.getTime() - 10 * 60 * 1000);
    const timespan = `${tenMinutesAgo.toISOString()}/${now.toISOString()}`;

    const metricResponse = await monitorClient.metrics.list(resourceId, {
      metricnames: 'storage_free,storage_percent',
      metricnamespace: 'Microsoft.DBforPostgreSQL/flexibleServers',
      aggregation: 'Average',
      interval: 'PT5M',
      timespan,
    });

    const latestMetrics = getLatestMetricValues(metricResponse.value);
    const freeStorageMetric = latestMetrics['storage_free'];

    if (!freeStorageMetric) {
      return check(
        'check-storage-headroom',
        'Storage Headroom',
        'storage',
        'info',
        'Unable to determine storage headroom from Azure metrics',
        {
          remediation:
            'Verify free storage manually in Azure Portal and ensure at least 20% free space (minimum 1 GB) before upgrading.',
        },
      );
    }

    const freeStorageMb = normalizeStorageValueToMb(freeStorageMetric.value, freeStorageMetric.unit);
    const freeStorageGb = freeStorageMb / 1024;
    const storagePercentMetric = latestMetrics['storage_percent'];
    const usedPercent = storagePercentMetric?.value;
    const configuredStorageGbRaw = serverDetails.storage?.storageSizeGB;
    const configuredStorageGb =
      typeof configuredStorageGbRaw === 'number' && Number.isFinite(configuredStorageGbRaw)
        ? configuredStorageGbRaw
        : null;

    let freePercent: number | null = null;
    if (typeof usedPercent === 'number' && Number.isFinite(usedPercent)) {
      freePercent = Math.max(0, 100 - usedPercent);
    } else if (configuredStorageGb && configuredStorageGb > 0) {
      freePercent = (freeStorageGb / configuredStorageGb) * 100;
    }

    if (freeStorageGb < PG_STORAGE_HEADROOM_MIN_FREE_GB) {
      return check(
        'check-storage-headroom',
        'Storage Headroom',
        'storage',
        'fail',
        'Insufficient free storage for major upgrade preparation',
        {
          detail: `Detected free storage: ${freeStorageGb.toFixed(2)} GB`,
          remediation:
            'Increase provisioned storage before upgrade. Recommended headroom is at least 20% free space and at least 1 GB free.',
          blocking: true,
        },
      );
    }

    const baseDetail = configuredStorageGb
      ? `Free storage: ${freeStorageGb.toFixed(2)} GB of ${configuredStorageGb.toFixed(2)} GB configured`
      : `Free storage: ${freeStorageGb.toFixed(2)} GB`;
    const percentDetail =
      freePercent !== null
        ? ` (${freePercent.toFixed(1)}% free)`
        : '';

    if (freePercent !== null && freePercent < PG_STORAGE_HEADROOM_FAIL_THRESHOLD_PERCENT) {
      return check(
        'check-storage-headroom',
        'Storage Headroom',
        'storage',
        'fail',
        `Storage headroom below ${PG_STORAGE_HEADROOM_FAIL_THRESHOLD_PERCENT}% threshold`,
        {
          detail: `${baseDetail}${percentDetail}`,
          remediation:
            `Increase provisioned storage before upgrade. Keep at least ${PG_STORAGE_HEADROOM_TARGET_PERCENT}% free storage headroom for safer upgrades.`,
          blocking: true,
        },
      );
    }

    if (freePercent !== null && freePercent < PG_STORAGE_HEADROOM_TARGET_PERCENT) {
      return check(
        'check-storage-headroom',
        'Storage Headroom',
        'storage',
        'warning',
        `Storage headroom below recommended ${PG_STORAGE_HEADROOM_TARGET_PERCENT}%`,
        {
          detail: `${baseDetail}${percentDetail}`,
          remediation:
            `Increase storage to reach at least ${PG_STORAGE_HEADROOM_TARGET_PERCENT}% free space before upgrade.`,
        },
      );
    }

    return check(
      'check-storage-headroom',
      'Storage Headroom',
      'storage',
      'pass',
      'Storage headroom is within recommended range',
      {
        detail: `${baseDetail}${percentDetail}.`,
      },
    );
  } catch (error: unknown) {
    return check(
      'check-storage-headroom',
      'Storage Headroom',
      'storage',
      'warning',
      'Storage headroom check failed',
      {
        detail: getErrorMessage(error),
        remediation:
          'Manually verify free storage and ensure at least 20% headroom before running a major version upgrade.',
      },
    );
  }
}

function checkLegacyAdministratorLogin(serverDetails: PostgreSqlServer): UpgradeCheck {
  const administratorLogin = (serverDetails.administratorLogin ?? '').trim();
  if (!administratorLogin) {
    return check(
      'check-legacy-admin-login-format',
      'Administrator Login Format',
      'authentication',
      'info',
      'Administrator login format could not be verified',
      {
        remediation:
          'If this server was automigrated, verify clients use plain username (without @servername) after major upgrade.',
      },
    );
  }

  if (administratorLogin.includes('@')) {
    return check(
      'check-legacy-admin-login-format',
      'Administrator Login Format',
      'authentication',
      'warning',
      'Administrator login uses user@server format',
      {
        detail: `Detected administrator login: ${administratorLogin}`,
        remediation:
          'For automigrated servers, user@server login format is not supported after major upgrade. Update clients to use username only.',
      },
    );
  }

  return check(
    'check-legacy-admin-login-format',
    'Administrator Login Format',
    'authentication',
    'pass',
    'Administrator login format is compatible with post-upgrade username expectations',
    {
      detail: `Detected administrator login: ${administratorLogin}`,
    },
  );
}

function checkExtensions(
  enabledExtensions: string[],
  targetVersion?: string,
): UpgradeCheck[] {
  const results: UpgradeCheck[] = [];
  const lower = enabledExtensions.map((e) => e.trim().toLowerCase());

  // Blocking extensions
  const foundBlocking = lower.filter((e) => BLOCKING_EXTENSIONS.includes(e));
  // PG 17-specific blockers
  if (targetVersion === '17') {
    foundBlocking.push(...lower.filter((e) => PG17_BLOCKED_EXTENSIONS.includes(e)));
  }

  if (foundBlocking.length > 0) {
    results.push(
      check('check-extensions', 'Incompatible Extensions', 'extensions', 'fail',
        `Blocking extensions detected: ${foundBlocking.join(', ')}`, {
          detail: `These extensions are not supported during major version upgrade`,
          remediation: `Remove the following extensions from azure.extensions parameter: ${foundBlocking.join(', ')}`,
          blocking: true,
        }),
    );
  }

  // Drop-and-recreate extensions
  const foundDropRecreate = lower.filter((e) => DROP_RECREATE_EXTENSIONS.includes(e));
  if (foundDropRecreate.length > 0) {
    results.push(
      check('check-extensions', 'Drop-and-Recreate Extensions', 'extensions', 'warning',
        `Extensions requiring drop and recreate: ${foundDropRecreate.join(', ')}`, {
          detail: 'These extensions must be dropped before upgrade and recreated after',
          remediation: `Drop and recreate after upgrade: ${foundDropRecreate.join(', ')}`,
        }),
    );
  }

  if (foundBlocking.length === 0 && foundDropRecreate.length === 0) {
    results.push(
      check('check-extensions', 'Extensions Compatibility', 'extensions', 'pass',
        'All enabled extensions are compatible with upgrade'),
    );
  }

  return results;
}

function checkPostgisSearchPath(
  enabledExtensions: string[],
  parameters: { name: string; value: string }[],
): UpgradeCheck {
  const lower = enabledExtensions.map((e) => e.trim().toLowerCase());
  if (!lower.includes('postgis')) {
    return check('check-postgis-searchpath', 'PostGIS Search Path', 'extensions', 'pass',
      'PostGIS not enabled — search_path check not required');
  }

  const searchPathParam = parameters.find((p) => p.name === 'search_path');
  const searchPath = searchPathParam?.value ?? '';
  const missing = POSTGIS_SEARCH_PATH_SCHEMAS.filter(
    (s) => !searchPath.toLowerCase().includes(s.toLowerCase()),
  );

  if (missing.length > 0) {
    return check('check-postgis-searchpath', 'PostGIS Search Path', 'extensions', 'warning',
      'PostGIS enabled but search_path is missing required schemas', {
        detail: `Missing schemas: ${missing.join(', ')}`,
        remediation: `Add the following to search_path parameter: ${missing.join(', ')}`,
      });
  }
  return check('check-postgis-searchpath', 'PostGIS Search Path', 'extensions', 'pass',
    'PostGIS search_path includes all required schemas');
}

function checkScramAuth(
  currentVersion: string,
  parameters: { name: string; value: string }[],
): UpgradeCheck {
  if (currentVersion !== '11') {
    return check('check-scram-auth', 'SCRAM Authentication', 'authentication', 'pass',
      'SCRAM check only applies when upgrading from PG 11');
  }

  const pwEnc = parameters.find((p) => p.name === 'password_encryption');
  const authMethod = parameters.find((p) => p.name === 'azure.accepted_password_auth_method');
  const scramConfigured =
    pwEnc?.value?.toLowerCase().includes('scram-sha-256') &&
    authMethod?.value?.toLowerCase().includes('scram-sha-256');

  if (!scramConfigured) {
    return check('check-scram-auth', 'SCRAM Authentication', 'authentication', 'warning',
      'SCRAM authentication not configured — required before upgrading from PG 11', {
        detail: `password_encryption: ${pwEnc?.value ?? 'not set'}, accepted_auth: ${authMethod?.value ?? 'not set'}`,
        remediation: 'Enable SCRAM authentication and reset all role passwords before upgrading from PG 11',
      });
  }
  return check('check-scram-auth', 'SCRAM Authentication', 'authentication', 'pass',
    'SCRAM authentication is properly configured');
}

function checkHaStatus(serverDetails: PostgreSqlServer): UpgradeCheck {
  const haMode = serverDetails.highAvailability?.mode ?? 'Disabled';
  if (haMode !== 'Disabled') {
    return check('check-ha-status', 'High Availability', 'server', 'info',
      'HA is enabled. Ensure NSG allows ports 5432 and 6432 for automatic HA re-enable post-upgrade', {
        detail: `HA mode: ${haMode}`,
      });
  }
  return check('check-ha-status', 'High Availability', 'server', 'pass',
    'HA is disabled — no HA-related upgrade concerns');
}

function checkLogicalReplication(
  parameters: { name: string; value: string }[],
): UpgradeCheck {
  const walLevel = parameters.find((p) => p.name === 'wal_level');
  const maxSlots = parameters.find((p) => p.name === 'max_replication_slots');

  if (
    walLevel?.value?.toLowerCase() === 'logical' &&
    maxSlots &&
    parseInt(maxSlots.value, 10) > 0
  ) {
    return check('check-logical-replication', 'Logical Replication Slots', 'replication', 'fail',
      'Logical replication slots are not supported during upgrade', {
        detail: `wal_level=${walLevel.value}, max_replication_slots=${maxSlots.value}`,
        remediation: 'Drop all logical replication slots before upgrading',
        blocking: true,
      });
  }

  if (walLevel?.value?.toLowerCase() === 'logical') {
    return check('check-logical-replication', 'Logical Replication Slots', 'replication', 'warning',
      'wal_level is set to logical — verify no active replication slots exist', {
        detail: `wal_level=${walLevel.value}`,
        remediation: 'Drop all logical replication slots before upgrading',
      });
  }

  return check('check-logical-replication', 'Logical Replication Slots', 'replication', 'pass',
    'No logical replication concerns detected');
}

function checkPgStatActivityViews(): UpgradeCheck {
  return check('check-pgstatactivity-views', 'pg_stat_activity Views', 'objects', 'warning',
    'Views dependent on pg_stat_activity are not supported during upgrade. Drop any custom views referencing pg_stat_activity before upgrading.');
}

function checkEventTriggers(): UpgradeCheck {
  return check('check-event-triggers', 'Event Triggers', 'objects', 'warning',
    'Event triggers must be dropped before upgrading. They hook into DDL commands and may reference system catalogs that change between versions.', {
      remediation: 'Drop all EVENT TRIGGERs before upgrading and recreate them after.',
    });
}

function checkLargeObjects(): UpgradeCheck {
  return check('check-large-objects', 'Large Objects', 'objects', 'info',
    'Databases with millions of large objects can cause upgrade failures. Consider running vacuumlo utility during a maintenance window before upgrading.');
}

function checkAvailableVersions(currentVersion: string): UpgradeCheck {
  const available = getPostgreSqlUpgradeTargets(currentVersion);
  if (available.length === 0) {
    return check('check-available-versions', 'Available Versions', 'server', 'info',
      'Server is already on the latest supported major version');
  }
  return check('check-available-versions', 'Available Versions', 'server', 'pass',
    `Available upgrade targets: ${available.join(', ')}`);
}

function checkNetworkPorts(serverDetails: PostgreSqlServer): UpgradeCheck {
  const delegatedSubnet = serverDetails.network?.delegatedSubnetResourceId;
  if (delegatedSubnet) {
    return check('check-network-ports', 'Network Ports (VNet)', 'network', 'warning',
      'Server uses VNet integration. Ensure NSG rules allow traffic on ports 5432 and 6432 for upgrade operations.', {
        detail: `Delegated subnet: ${delegatedSubnet}`,
      });
  }
  return check('check-network-ports', 'Network Ports', 'network', 'pass',
    'No VNet integration detected — no NSG port requirements');
}

// ---------------------------------------------------------------------------
// Main entry point
// ---------------------------------------------------------------------------

export async function runUpgradeReadinessChecks(
  resourceId: string,
  targetVersion?: string,
): Promise<UpgradeReadinessReport> {
  const { subscriptionId, resourceGroup, serverName, databaseType } = parseResourceId(resourceId);

  if (databaseType !== 'postgresql') {
    throw new Error('Major version upgrade readiness checks are only supported for PostgreSQL Flexible Server');
  }

  const client = getPgClient(subscriptionId);

  // Fetch server details, parameters, and replicas in parallel
  const [serverDetails, parameters, replicas] = await Promise.all([
    client.servers.get(resourceGroup, serverName),
    (async () => {
      const params: { name: string; value: string }[] = [];
      for await (const p of client.configurations.listByServer(resourceGroup, serverName)) {
        params.push({ name: p.name ?? '', value: p.value ?? '' });
      }
      return params;
    })(),
    listReplicas(resourceId),
  ]);

  const currentVersion = serverDetails.version ?? '';

  // Parse enabled extensions from azure.extensions parameter
  const extParam = parameters.find((p) => p.name === 'azure.extensions');
  const enabledExtensions = extParam?.value
    ? extParam.value.split(',').map((e) => e.trim()).filter(Boolean)
    : [];

  // Run all checks
  const checks: UpgradeCheck[] = [];

  pushCheckWithWarningFallback(
    checks,
    { id: 'check-replicas', name: 'Read Replicas', category: 'replication' },
    () => checkReplicas(replicas),
  );

  pushCheckWithWarningFallback(
    checks,
    { id: 'check-storage-type', name: 'Storage Type', category: 'storage' },
    () => checkStorageType(serverDetails),
  );

  checks.push(await checkStorageHeadroom(subscriptionId, resourceId, serverDetails));

  pushCheckWithWarningFallback(
    checks,
    { id: 'check-extensions', name: 'Extensions Compatibility', category: 'extensions' },
    () => checkExtensions(enabledExtensions, targetVersion),
  );

  pushCheckWithWarningFallback(
    checks,
    { id: 'check-postgis-searchpath', name: 'PostGIS Search Path', category: 'extensions' },
    () => checkPostgisSearchPath(enabledExtensions, parameters),
  );

  pushCheckWithWarningFallback(
    checks,
    { id: 'check-scram-auth', name: 'SCRAM Authentication', category: 'authentication' },
    () => checkScramAuth(currentVersion, parameters),
  );

  pushCheckWithWarningFallback(
    checks,
    {
      id: 'check-legacy-admin-login-format',
      name: 'Administrator Login Format',
      category: 'authentication',
    },
    () => checkLegacyAdministratorLogin(serverDetails),
  );

  pushCheckWithWarningFallback(
    checks,
    { id: 'check-ha-status', name: 'High Availability', category: 'server' },
    () => checkHaStatus(serverDetails),
  );

  pushCheckWithWarningFallback(
    checks,
    {
      id: 'check-logical-replication',
      name: 'Logical Replication Slots',
      category: 'replication',
    },
    () => checkLogicalReplication(parameters),
  );

  checks.push(checkPgStatActivityViews());
  checks.push(checkEventTriggers());
  checks.push(checkLargeObjects());

  pushCheckWithWarningFallback(
    checks,
    { id: 'check-available-versions', name: 'Available Versions', category: 'server' },
    () => checkAvailableVersions(currentVersion),
  );

  pushCheckWithWarningFallback(
    checks,
    { id: 'check-network-ports', name: 'Network Ports', category: 'network' },
    () => checkNetworkPorts(serverDetails),
  );

  const availableVersions = getPostgreSqlUpgradeTargets(currentVersion);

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
