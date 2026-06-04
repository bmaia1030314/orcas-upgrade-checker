export const UPGRADE_QUERY_KEYS = {
  readiness: (serverId?: string, targetVersion?: string) =>
    ['upgrade-readiness', serverId, targetVersion] as const,
  readinessByServer: (serverId?: string) => ['upgrade-readiness', serverId] as const,
  mysqlReadiness: (serverId?: string, targetVersion?: string) =>
    ['mysql-upgrade-readiness', serverId, targetVersion] as const,
  mysqlReadinessByServer: (serverId?: string) => ['mysql-upgrade-readiness', serverId] as const,
  logs: (serverId?: string) => ['upgrade-logs', serverId] as const,
  logContent: (serverId?: string, logName?: string) =>
    ['upgrade-log-content', serverId, logName] as const,
  runbook: (serverId?: string, targetVersion?: string) =>
    ['upgrade-runbook', serverId, targetVersion] as const,
  dryRunJob: (serverId?: string, jobId?: string | null) =>
    ['dry-run-job', serverId, jobId ?? 'latest'] as const,
} as const;
