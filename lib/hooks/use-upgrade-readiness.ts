'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import type {
  DryRunJob,
  DryRunStartRequest,
  ServerLifecycleActionResponse,
  MySQLUpgradeReport,
  ServerLifecycleAction,
  UpgradeLogConfig,
  UpgradeLogFile,
  UpgradeReadinessReport,
  UpgradeRunbook,
} from '@/types/azure';
import {
  buildServerApiEndpoint,
  buildServerApiPath,
  fetchApiEnvelope,
  fetchApiText,
} from './api-client';
import { UPGRADE_QUERY_KEYS } from './upgrade-query-keys';

const REFETCH_INTERVAL_IDLE_MS = 10_000;
const REFETCH_INTERVAL_ACTIVE_MS = 5_000;
const STALE_TIME_UPGRADE_LOGS_MS = 60 * 1000;
const STALE_TIME_LOG_CONTENT_MS = 30 * 1000;

function buildTargetVersionParams(targetVersion?: string): string {
  return targetVersion ? `?targetVersion=${targetVersion}` : '';
}

function buildDryRunPath(serverId: string, jobId?: string | null): string {
  const basePath = buildServerApiEndpoint(serverId, '/dry-run');
  return jobId ? `${basePath}?jobId=${encodeURIComponent(jobId)}` : basePath;
}

function isDryRunTerminalStatus(status: DryRunJob['status']): boolean {
  return status === 'succeeded' || status === 'failed' || status === 'deleted';
}

export function useUpgradeReadiness(serverId?: string, targetVersion?: string) {
  const params = buildTargetVersionParams(targetVersion);
  return useQuery<UpgradeReadinessReport>({
    queryKey: UPGRADE_QUERY_KEYS.readiness(serverId, targetVersion),
    queryFn: () =>
      fetchApiEnvelope<UpgradeReadinessReport>(
        buildServerApiEndpoint(serverId!, `/upgrade-readiness${params}`),
        undefined,
        'Failed to check upgrade readiness',
      ),
    enabled: false, // Only fetch when user clicks "Run Checks"
  });
}

export function useUpgradeLogs(serverId?: string) {
  return useQuery<{ config: UpgradeLogConfig; logs: UpgradeLogFile[] }>({
    queryKey: UPGRADE_QUERY_KEYS.logs(serverId),
    queryFn: () =>
      fetchApiEnvelope<{ config: UpgradeLogConfig; logs: UpgradeLogFile[] }>(
        buildServerApiEndpoint(serverId!, '/upgrade-logs'),
        undefined,
        'Failed to fetch upgrade logs',
      ),
    enabled: !!serverId,
    staleTime: STALE_TIME_UPGRADE_LOGS_MS,
  });
}

export function useUpdateLogConfig() {
  const queryClient = useQueryClient();
  return useMutation<UpgradeLogConfig, Error, { serverId: string; downloadEnabled?: boolean; retentionDays?: number }>({
    mutationFn: ({ serverId, ...config }) =>
      fetchApiEnvelope<UpgradeLogConfig>(
        buildServerApiEndpoint(serverId, '/upgrade-logs'),
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(config),
        },
        'Failed to update log config',
      ),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: UPGRADE_QUERY_KEYS.logs(variables.serverId) });
    },
  });
}

export function useLogFileContent(serverId?: string, logName?: string) {
  return useQuery<string>({
    queryKey: UPGRADE_QUERY_KEYS.logContent(serverId, logName),
    queryFn: () =>
      fetchApiText(
        buildServerApiEndpoint(serverId!, `/upgrade-logs?logName=${encodeURIComponent(logName!)}`),
        'Failed to fetch log content',
      ),
    enabled: !!serverId && !!logName,
    staleTime: STALE_TIME_LOG_CONTENT_MS,
  });
}

// --- MySQL Upgrade Readiness ---

export function useMySQLUpgradeReadiness(serverId: string, targetVersion?: string) {
  const params = buildTargetVersionParams(targetVersion);
  return useQuery<UpgradeReadinessReport>({
    queryKey: UPGRADE_QUERY_KEYS.mysqlReadiness(serverId, targetVersion),
    queryFn: () =>
      fetchApiEnvelope<UpgradeReadinessReport>(
        buildServerApiEndpoint(serverId, `/mysql-upgrade-readiness${params}`),
        undefined,
        'Failed to check MySQL upgrade readiness',
      ),
    enabled: false, // Only fetch when user clicks "Run Checks"
  });
}

export function useMySQLUpgradeReportUpload() {
  return useMutation<MySQLUpgradeReport, Error, { serverId: string; content: string }>({
    mutationFn: ({ serverId, content }) =>
      fetchApiEnvelope<MySQLUpgradeReport>(
        buildServerApiEndpoint(serverId, '/mysql-upgrade-report'),
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ content }),
        },
        'Failed to parse MySQL upgrade report',
      ),
  });
}

export function useUpgradeRunbook(serverId?: string, targetVersion?: string) {
  const params = buildTargetVersionParams(targetVersion);
  return useQuery<UpgradeRunbook>({
    queryKey: UPGRADE_QUERY_KEYS.runbook(serverId, targetVersion),
    queryFn: () =>
      fetchApiEnvelope<UpgradeRunbook>(
        buildServerApiEndpoint(serverId!, `/upgrade-runbook${params}`),
        undefined,
        'Failed to generate upgrade runbook',
      ),
    enabled: false, // Triggered from explicit user action
  });
}

export function useServerLifecycleAction() {
  const queryClient = useQueryClient();

  return useMutation<
    ServerLifecycleActionResponse,
    Error,
    { serverId: string; action: ServerLifecycleAction }
  >({
    mutationFn: ({ serverId, action }) =>
      fetchApiEnvelope<ServerLifecycleActionResponse>(
        buildServerApiPath(serverId),
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action }),
        },
        `Failed to ${action} server`,
      ),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ['server', variables.serverId] });
      queryClient.invalidateQueries({
        queryKey: UPGRADE_QUERY_KEYS.readinessByServer(variables.serverId),
      });
      queryClient.invalidateQueries({
        queryKey: UPGRADE_QUERY_KEYS.mysqlReadinessByServer(variables.serverId),
      });
    },
  });
}

export function useDryRunJob(serverId?: string, jobId?: string | null) {
  return useQuery<DryRunJob | null>({
    queryKey: UPGRADE_QUERY_KEYS.dryRunJob(serverId, jobId),
    queryFn: () =>
      fetchApiEnvelope<DryRunJob | null>(
        buildDryRunPath(serverId!, jobId),
        undefined,
        'Failed to fetch dry run status',
      ),
    enabled: !!serverId,
    refetchInterval: (query) => {
      const job = query.state.data;
      if (!job) {
        return REFETCH_INTERVAL_IDLE_MS;
      }
      if (isDryRunTerminalStatus(job.status)) {
        return false;
      }
      return REFETCH_INTERVAL_ACTIVE_MS;
    },
  });
}

export function useStartDryRun() {
  const queryClient = useQueryClient();
  return useMutation<DryRunJob, Error, { serverId: string; request: DryRunStartRequest }>({
    mutationFn: ({ serverId, request }) =>
      fetchApiEnvelope<DryRunJob>(
        buildServerApiEndpoint(serverId, '/dry-run'),
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(request),
        },
        'Failed to start dry run',
      ),
    onSuccess: (job, variables) => {
      queryClient.setQueryData(UPGRADE_QUERY_KEYS.dryRunJob(variables.serverId, job.id), job);
      queryClient.setQueryData(UPGRADE_QUERY_KEYS.dryRunJob(variables.serverId, null), job);
      queryClient.invalidateQueries({ queryKey: ['server', variables.serverId] });
    },
  });
}

export function useDeleteDryRun() {
  const queryClient = useQueryClient();
  return useMutation<DryRunJob, Error, { serverId: string; jobId: string }>({
    mutationFn: ({ serverId, jobId }) =>
      fetchApiEnvelope<DryRunJob>(
        buildDryRunPath(serverId, jobId),
        {
          method: 'DELETE',
        },
        'Failed to delete dry-run instance',
      ),
    onSuccess: (job, variables) => {
      queryClient.setQueryData(UPGRADE_QUERY_KEYS.dryRunJob(variables.serverId, variables.jobId), job);
      queryClient.setQueryData(UPGRADE_QUERY_KEYS.dryRunJob(variables.serverId, null), job);
      queryClient.invalidateQueries({ queryKey: ['server', variables.serverId] });
    },
  });
}
