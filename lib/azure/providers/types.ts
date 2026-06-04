/**
 * DatabaseProvider interface and shared types.
 *
 * Every supported database engine (PostgreSQL, MySQL, …) implements
 * DatabaseProvider so the rest of the app can treat them uniformly.
 */

import type {
  ServerParameter,
  FirewallRule,
  BackupConfig,
  RestoreRequest,
  ServerLifecycleAction,
} from '@/types/azure';

export type DatabaseType = 'postgresql' | 'mysql';

export interface DatabaseProvider {
  readonly type: DatabaseType;
  readonly resourceType: string; // ARM resource type (lower-case)
  readonly displayName: string;
  readonly icon: string;
  readonly metricNamespace: string; // Azure Monitor namespace

  /** KQL fragment for Azure Resource Graph discovery. */
  getResourceGraphFilter(): string;

  /** Map of common metric name → Azure metric name. */
  getMetricNames(): Record<string, string>;

  // --- Server management ---

  getServerDetails(
    subscriptionId: string,
    resourceGroup: string,
    serverName: string
  ): Promise<Record<string, unknown>>;

  performServerLifecycleAction(
    subscriptionId: string,
    resourceGroup: string,
    serverName: string,
    action: ServerLifecycleAction
  ): Promise<void>;

  upgradeServerMajorVersion(
    subscriptionId: string,
    resourceGroup: string,
    serverName: string,
    targetVersion: string
  ): Promise<void>;

  deleteServer(
    subscriptionId: string,
    resourceGroup: string,
    serverName: string
  ): Promise<void>;

  // --- Configuration ---

  listParameters(
    subscriptionId: string,
    resourceGroup: string,
    serverName: string
  ): Promise<ServerParameter[]>;

  updateParameter(
    subscriptionId: string,
    resourceGroup: string,
    serverName: string,
    paramName: string,
    value: string
  ): Promise<void>;

  // --- Security ---

  getSecurityConfig(
    subscriptionId: string,
    resourceGroup: string,
    serverName: string
  ): Promise<{
    sslEnforcement: boolean;
    minTlsVersion: string;
    authConfig: Record<string, boolean>;
  }>;

  listFirewallRules(
    subscriptionId: string,
    resourceGroup: string,
    serverName: string
  ): Promise<FirewallRule[]>;

  createFirewallRule(
    subscriptionId: string,
    resourceGroup: string,
    serverName: string,
    rule: { name: string; startIpAddress: string; endIpAddress: string }
  ): Promise<FirewallRule>;

  deleteFirewallRule(
    subscriptionId: string,
    resourceGroup: string,
    serverName: string,
    ruleName: string
  ): Promise<void>;

  // --- Backups ---

  getBackupConfig(
    subscriptionId: string,
    resourceGroup: string,
    serverName: string
  ): Promise<BackupConfig>;

  restoreServer(
    request: RestoreRequest & { subscriptionId: string }
  ): Promise<{ operationId: string }>;
}
