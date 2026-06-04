export type DatabaseType = 'postgresql' | 'mysql';

export interface AzureDatabaseServer {
  id: string;
  name: string;
  location: string;
  resourceGroup: string;
  subscriptionId: string;
  databaseType: DatabaseType;
  sku: {
    name: string;
    tier: string;
  };
  version: string;
  state: 'Ready' | 'Available' | 'Stopped' | 'Starting' | 'Stopping' | 'Updating' | 'Dropping' | 'Disabled' | 'Failed';
  fullyQualifiedDomainName?: string;
  administratorLogin?: string;
  storageProfile?: {
    storageMB: number;
    backupRetentionDays: number;
    geoRedundantBackup: boolean;
  };
  highAvailability?: {
    mode: string;
    state: string;
  };
  tags?: Record<string, string>;
}

// Backward compatibility alias
export type AzurePostgreSQLServer = AzureDatabaseServer;

export interface ServerMetrics {
  serverId: string;
  timestamp: Date;
  cpuPercent?: number;
  memoryPercent?: number;
  storagePercent?: number;
  storageUsedMB?: number;
  activeConnections?: number;
  networkBytesIngress?: number;
  networkBytesEgress?: number;
  iopsConsumed?: number;
}

export interface AlertRule {
  id: string;
  name: string;
  serverId: string;
  metricName: string;
  operator: 'GreaterThan' | 'LessThan' | 'GreaterThanOrEqual' | 'LessThanOrEqual';
  threshold: number;
  severity: 0 | 1 | 2 | 3 | 4;
  enabled: boolean;
  actions?: string[];
}

export interface AzureSubscription {
  subscriptionId: string;
  displayName: string;
  state: string;
  tenantId: string;
}

// --- Time-series metric data (for charts) ---

export interface MetricTimeSeriesPoint {
  timestamp: string;
  values: Record<string, number | null>;
}

export interface MetricTimeSeries {
  metricName: string;
  unit: string;
  dataPoints: { timestamp: string; value: number | null }[];
}

// --- Server configuration ---

export interface ServerParameter {
  name: string;
  value: string;
  defaultValue: string;
  source: string; // 'system-default' | 'user-override'
  dataType: string;
  allowedValues?: string;
  description?: string;
  isReadOnly: boolean;
  isDynamic: boolean; // true = no restart needed
}

export interface FirewallRule {
  id: string;
  name: string;
  startIpAddress: string;
  endIpAddress: string;
}

export interface HighAvailabilityConfig {
  mode: string;
  state: string;
  standbyAvailabilityZone?: string;
}

export interface ServerConfiguration {
  parameters: ServerParameter[];
  firewallRules: FirewallRule[];
  haConfig: HighAvailabilityConfig | null;
}

// --- Alert rule types ---

export type AlertOperator = 'GreaterThan' | 'LessThan' | 'GreaterThanOrEqual' | 'LessThanOrEqual';
export type AlertSeverity = 0 | 1 | 2 | 3 | 4;
export type AlertAggregation = 'Average' | 'Maximum' | 'Minimum' | 'Total' | 'Count';

export interface AlertRuleConfig {
  name: string;
  description?: string;
  metricName: string;
  metricNamespace?: string;
  targetResourceId: string;
  operator: AlertOperator;
  threshold: number;
  severity: AlertSeverity;
  enabled: boolean;
  aggregation?: AlertAggregation | string;
  windowSize?: string;
  evaluationFrequency?: string;
  actionGroupIds?: string[];
  autoMitigate?: boolean;
}

export interface AlertRuleResponse {
  id: string;
  name: string;
  resourceGroup?: string;
  location?: string;
  description?: string;
  severity: AlertSeverity;
  enabled: boolean;
  scopes?: string[];
  targetResourceId: string;
  targetResourceName?: string;
  metricName: string;
  metricNamespace?: string;
  operator: AlertOperator;
  threshold: number;
  aggregation?: string;
  windowSize: string;
  evaluationFrequency?: string;
  actionGroupIds?: string[];
  lastUpdated?: string;
  lastFired?: string;
  autoMitigate?: boolean;
}

export interface AlertHistoryEntry {
  id: string;
  alertRuleId: string;
  alertRuleName: string;
  severity: AlertSeverity;
  status: 'fired' | 'resolved';
  firedAt: string;
  resolvedAt?: string;
  targetResourceId: string;
  targetResourceName?: string;
  description?: string;
  metricName: string;
  metricValue: number;
  threshold: number;
  operator?: string;
}

export interface AlertRuleListResponse {
  alertRules: AlertRuleResponse[];
}

export interface AlertHistoryListResponse {
  history: AlertHistoryEntry[];
}

// --- Security types ---

export interface SecuritySummary {
  sslEnforcement: boolean;
  minimalTlsVersion: string;
  passwordAuthentication: boolean;
  activeDirectoryAuthentication: boolean;
  authConfig?: {
    passwordAuth: boolean;
    activeDirectoryAuth: boolean;
  };
  firewallRuleCount: number;
  publicNetworkAccess: boolean | string;
  geoRedundantBackup: boolean;
}

export interface SecurityAssessment {
  id?: string;
  name?: string;
  category?: string;
  status: 'healthy' | 'warning' | 'critical';
  severity?: string;
  description: string;
  recommendation?: string;
}

// --- Cost types ---

export interface CostDataPoint {
  date: string;
  cost: number;
  currency: string;
}

export interface ServerCosts {
  resourceId: string;
  resourceName: string;
  totalCost: number;
  currency: string;
  dailyCosts: CostDataPoint[];
  timeframe: string;
  meterBreakdown?: { meterName: string; cost: number }[];
}

export interface CostRecommendation {
  id: string;
  category: string;
  impact: 'High' | 'Medium' | 'Low';
  description: string;
  shortDescription?: string;
  estimatedSavings: number;
  currency: string;
  resourceId: string;
  resourceName: string;
  annualSavingsAmount?: number;
  savingsCurrency?: string;
  extendedProperties?: Record<string, string>;
}

export interface SubscriptionCostSummary {
  subscriptionId: string;
  totalCost: number;
  currency: string;
  serverCosts: { resourceId: string; resourceName?: string; serverName?: string; cost: number }[];
  timeframe: string;
  dailyCosts?: CostDataPoint[];
}

// --- Backup types ---

export interface BackupConfig {
  backupRetentionDays: number;
  geoRedundantBackup: string;
  earliestRestoreDate: string | null;
  backupIntervalHours?: number;
}

export interface RestoreRequest {
  targetServerName: string;
  targetResourceGroup: string;
  restorePointInTime: string;
  sourceServerId: string;
}

export interface RestoreOperation {
  operationId: string;
  status: 'InProgress' | 'Succeeded' | 'Failed' | 'Cancelled';
  startTime: string;
  endTime?: string;
  targetServerName: string;
  percentComplete?: number;
  error?: string;
}

export type DryRunStatus =
  | 'queued'
  | 'restoring'
  | 'restore_ready'
  | 'upgrading'
  | 'succeeded'
  | 'failed'
  | 'deleting'
  | 'deleted';

export interface DryRunProgressEvent {
  timestamp: string;
  status: DryRunStatus;
  message: string;
}

export interface DryRunReadinessSummary {
  overallStatus: UpgradeReadinessReport['overallStatus'];
  summary: UpgradeReadinessReport['summary'];
  blockerCount: number;
  warningCount: number;
  checks: UpgradeCheck[];
}

export interface DryRunReport {
  sourceServerId: string;
  sourceServerName: string;
  sourceVersion?: string;
  dryRunServerId: string;
  dryRunServerName: string;
  databaseType: DatabaseType;
  targetVersion: string;
  restoreStartedAt?: string;
  restoreCompletedAt?: string;
  upgradeStartedAt?: string;
  upgradeCompletedAt?: string;
  totalDurationMs?: number;
  finalState?: string;
  finalVersion?: string;
  readiness?: DryRunReadinessSummary;
  readinessError?: string;
}

export interface DryRunJob {
  id: string;
  sourceServerId: string;
  sourceServerName: string;
  subscriptionId: string;
  resourceGroup: string;
  databaseType: DatabaseType;
  targetVersion: string;
  status: DryRunStatus;
  createdAt: string;
  updatedAt: string;
  completedAt?: string;
  dryRunServerId?: string;
  dryRunServerName?: string;
  restoreOperationId?: string;
  error?: string;
  progress: DryRunProgressEvent[];
  report?: DryRunReport;
}

export interface DryRunStartRequest {
  targetVersion: string;
}

// --- Configuration management types ---

export interface ConfigChangeEvent {
  timestamp: string;
  parameterName: string;
  oldValue: string;
  newValue: string;
  caller: string;
  operationName: string;
}

export interface ConfigComparison {
  parameterName: string;
  servers: { serverId: string; serverName: string; value: string }[];
  hasDifferences: boolean;
}

// --- Query Performance Insights types ---

export interface SlowQuery {
  timestamp: string;
  duration: number;
  query: string;
  database: string;
  username: string;
  resourceName: string;
}

export interface TopQuery {
  query: string;
  callCount: number;
  totalDuration: number;
  avgDuration: number;
  maxDuration: number;
  database: string;
}

export interface QueryStats {
  totalQueries: number;
  avgDuration: number;
  slowQueryCount: number;
  topQueriesByFrequency: TopQuery[];
  topQueriesByDuration: TopQuery[];
  slowQueries: SlowQuery[];
}

export interface DiagnosticSetting {
  id: string;
  name: string;
  workspaceId: string | null;
  logsEnabled: boolean;
  metricsEnabled: boolean;
  categories: string[];
}

// --- QPI Enable types ---

export interface EnableQPIParamResult {
  name: string;
  value: string;
  success: boolean;
  error?: string;
}

export interface EnableQPIResult {
  parameters: EnableQPIParamResult[];
  diagnosticSetting: {
    success: boolean;
    name?: string;
    error?: string;
  };
  databaseType: DatabaseType;
  allSucceeded: boolean;
}

// --- Log Analytics types ---

export interface LogAnalyticsWorkspace {
  id: string;
  name: string;
  location: string;
  resourceGroup: string;
  subscriptionId: string;
  retentionInDays: number;
  sku: string;
  customerId: string;
}

// --- Anomaly Detection types ---

export interface MetricAnomaly {
  timestamp: string;
  metricName: string;
  value: number;
  expectedValue: number;
  deviation: number;
  severity: 'low' | 'medium' | 'high';
  description: string;
}

export interface MetricTrend {
  metricName: string;
  slope: number;
  intercept: number;
  rSquared: number;
  forecast: { timestamp: string; value: number }[];
  trendDirection: 'increasing' | 'decreasing' | 'stable';
}

export interface AnomalySummary {
  totalAnomalies: number;
  bySeverity: { low: number; medium: number; high: number };
  byMetric: { metricName: string; count: number }[];
  recentAnomalies: MetricAnomaly[];
}

export interface DynamicThresholdConfig {
  metricName: string;
  sensitivity: 'Low' | 'Medium' | 'High';
  failingPeriods: number;
  evaluationPeriods: number;
  operator: 'GreaterThan' | 'LessThan' | 'GreaterOrLessThan';
}

// --- Dashboard & Widget types ---

export type WidgetType = 'metric-chart' | 'server-list' | 'alert-feed' | 'cost-summary' | 'anomaly-feed' | 'health-grid' | 'status-summary' | 'query-stats';

export interface WidgetConfig {
  id: string;
  type: WidgetType;
  title: string;
  position: { x: number; y: number; w: number; h: number };
  config: Record<string, unknown>;
}

export interface DashboardLayout {
  id: string;
  name: string;
  description?: string;
  widgets: WidgetConfig[];
  isDefault?: boolean;
  createdAt: string;
  updatedAt: string;
}

// --- Permission types (re-exported from service) ---

import type { UserPermissions as _UserPermissions } from '@/lib/azure/permissions';
export type UserPermissions = _UserPermissions;

// --- Automation types ---

export type ActionType =
  | 'restart_server'
  | 'stop_server'
  | 'start_server'
  | 'scale_compute'
  | 'scale_storage'
  | 'enable_ha'
  | 'update_parameter'
  | 'modify_firewall'
  | 'trigger_restore'
  | 'send_notification';

export type ActionSafety = 'auto-safe' | 'confirmation-required';

export interface ActionDefinition {
  type: ActionType;
  displayName: string;
  description: string;
  safety: ActionSafety;
  requiredPermission: keyof UserPermissions;
  supportedDatabaseTypes: DatabaseType[];
}

export type TriggerType = 'metric_threshold' | 'state_change' | 'anomaly_detected';

export interface AutomationRule {
  id: string;
  name: string;
  description?: string;
  enabled: boolean;
  serverIds: string[];
  trigger: {
    type: TriggerType;
    metricName?: string;
    operator?: 'gt' | 'lt' | 'eq';
    threshold?: number;
    state?: string;
    severity?: 'low' | 'medium' | 'high';
    duration?: number;
  };
  action: {
    type: ActionType;
    params: Record<string, unknown>;
  };
  cooldownMinutes: number;
  lastExecuted?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AutomationAuditEntry {
  id: string;
  ruleId: string;
  ruleName: string;
  serverId: string;
  serverName: string;
  action: ActionType;
  trigger: string;
  status: 'pending' | 'executing' | 'succeeded' | 'failed' | 'cancelled';
  result?: string;
  error?: string;
  executedAt: string;
  completedAt?: string;
}

// --- Activity Log types ---

export interface ActivityLogEntry {
  id: string;
  operationName: string;
  status: string;
  caller: string;
  timestamp: string;
  resourceId?: string;
  resourceType?: string;
  level: string;
  description?: string;
  correlationId?: string;
}

// --- API response wrappers ---

export interface ApiResponse<T> {
  data?: T;
  error?: string;
  databaseType?: DatabaseType;
}

export interface SubscriptionListResponse {
  subscriptions: AzureSubscription[];
}

export interface ServerListResponse {
  servers: AzureDatabaseServer[];
}

// --- Analytics types ---

export interface MetricCorrelation {
  metric1: string;
  metric2: string;
  correlation: number;
  strength: 'strong' | 'moderate' | 'weak' | 'none';
  description: string;
}

export interface CapacityForecast {
  metricName: string;
  currentValue: number;
  currentUtilization: number;
  limit: number;
  growthRate: number;
  daysUntilLimit: number | null;
  projectedValues: { timestamp: string; value: number }[];
  risk: 'critical' | 'warning' | 'safe';
}

export interface SmartRecommendation {
  id: string;
  category: 'performance' | 'security' | 'cost' | 'reliability' | 'storage';
  severity: 'critical' | 'warning' | 'info';
  title: string;
  description: string;
  impact: string;
  action: string;
  serverId: string;
  serverName: string;
  databaseType: DatabaseType;
  metadata?: Record<string, unknown>;
}

export interface FleetHealthScore {
  serverId: string;
  serverName: string;
  databaseType: DatabaseType;
  overallScore: number;
  metrics: {
    cpu: number;
    memory: number;
    storage: number;
    connections: number;
    availability: number;
  };
  status: 'healthy' | 'warning' | 'critical';
}

export interface ExportReportRequest {
  type: 'fleet-health' | 'security-audit' | 'cost' | 'full';
  format: 'json' | 'html';
  subscriptionIds?: string[];
}

export interface ExportReportResponse {
  filename: string;
  content: string;
  contentType: string;
}

// === Management Operations Types ===

export interface DatabaseInfo {
  name: string;
  charset: string;
  collation: string;
}

export interface ReadReplica {
  id: string;
  name: string;
  location: string;
  state: string;
  replicationRole: string;
  sourceServerId: string;
}

export interface MaintenanceWindow {
  customWindow: 'Enabled' | 'Disabled';
  dayOfWeek: number;
  startHour: number;
  startMinute: number;
}

export interface ManagementActionResult {
  operationId: string;
  action: string;
  status: 'initiated' | 'failed';
  message?: string;
}

export type ServerLifecycleAction = 'start' | 'stop' | 'restart';

export interface ServerLifecycleActionRequest {
  action: ServerLifecycleAction;
}

export interface ServerLifecycleActionResponse {
  serverId: string;
  serverName: string;
  databaseType: DatabaseType;
  action: ServerLifecycleAction;
  previousState: string;
  currentState: string;
  message: string;
  timestamp: string;
}

export interface CreateReplicaParams {
  replicaName: string;
  location?: string;
  sku?: {
    name: string;
    tier: 'Burstable' | 'GeneralPurpose' | 'MemoryOptimized';
  };
  storageSizeGB?: number;
  storageAutoGrow?: 'Enabled' | 'Disabled';
  availabilityZone?: string;
  backupRetentionDays?: number;
  geoRedundantBackup?: 'Enabled' | 'Disabled';
  highAvailabilityMode?: 'ZoneRedundant' | 'SameZone' | 'Disabled';
  tags?: Record<string, string>;
}

// === Upgrade Log Types ===

export interface UpgradeLogFile {
  name: string;
  sizeInKB: number;
  createdTime: string;
  lastModifiedTime: string;
  url: string;
  type: string;
}

export interface UpgradeLogConfig {
  downloadEnabled: boolean;
  retentionDays: number;
}

// === Major Version Upgrade Types ===

export type UpgradeCheckStatus = 'pass' | 'fail' | 'warning' | 'info';

export interface UpgradeCheck {
  id: string;
  name: string;
  category: 'server' | 'extensions' | 'network' | 'replication' | 'storage' | 'authentication' | 'objects' | 'compatibility' | 'backup' | 'transactions';
  status: UpgradeCheckStatus;
  message: string;
  detail?: string;
  remediation?: string;
  blocking: boolean;
}

export interface UpgradeReadinessReport {
  serverId: string;
  serverName: string;
  currentVersion: string;
  availableVersions: string[];
  targetVersion?: string;
  timestamp: string;
  overallStatus: 'ready' | 'blocked' | 'warnings';
  checks: UpgradeCheck[];
  summary: {
    total: number;
    passed: number;
    failed: number;
    warnings: number;
  };
}

export type UpgradeRunbookStepCategory = 'precheck' | 'execution' | 'postcheck';
export type UpgradeRunbookStepPriority = 'required' | 'recommended' | 'conditional';

export interface UpgradeRunbookStep {
  id: string;
  order: number;
  category: UpgradeRunbookStepCategory;
  priority: UpgradeRunbookStepPriority;
  title: string;
  description: string;
  relatedCheckIds?: string[];
}

export interface UpgradeRunbook {
  serverId: string;
  serverName: string;
  databaseType: DatabaseType;
  currentVersion: string;
  targetVersion?: string;
  generatedAt: string;
  overallStatus: UpgradeReadinessReport['overallStatus'];
  blockers: UpgradeCheck[];
  warnings: UpgradeCheck[];
  steps: UpgradeRunbookStep[];
}

// === MySQL Upgrade Report Types (MySQL Shell util.checkForServerUpgrade) ===

export type MySQLUpgradeReportCheckStatus = 'OK' | 'WARNING' | 'ERROR' | 'NOTICE';

export interface MySQLUpgradeReportCheck {
  id: string;
  title: string;
  status: MySQLUpgradeReportCheckStatus;
  description: string;
  detectedProblems: {
    level: string;
    dbObject: string;
    description: string;
  }[];
}

export interface MySQLUpgradeReport {
  serverVersion: string;
  targetVersion: string;
  errorCount: number;
  warningCount: number;
  noticeCount: number;
  checks: MySQLUpgradeReportCheck[];
  manualChecks: { id: string; title: string; description: string }[];
  parseErrors?: string[];
}
