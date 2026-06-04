'use client';

import { useMemo, useState } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { useDeleteDryRun, useDryRunJob, useStartDryRun } from '@/lib/hooks/use-upgrade-readiness';
import { UpgradeLogsSection } from './upgrade-logs-section';
import type { DryRunJob } from '@/types/azure';
import { AlertTriangle, Beaker, Loader2, Trash2 } from 'lucide-react';
import { getErrorMessage } from './upgrade-utils';

function formatUtc(value?: string): string {
  if (!value) {
    return '—';
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  return date.toLocaleString();
}

function formatDuration(durationMs?: number): string {
  if (!durationMs || durationMs < 0) {
    return '—';
  }
  const totalSeconds = Math.floor(durationMs / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  if (minutes === 0) {
    return `${seconds}s`;
  }
  return `${minutes}m ${seconds}s`;
}

function statusTone(status: DryRunJob['status']) {
  if (status === 'failed') {
    return 'border-[#f5c2c7] bg-[#fef2f2] text-[#b42318]';
  }
  if (status === 'succeeded' || status === 'deleted') {
    return 'border-[#86A641]/35 bg-[#86A641]/10 text-[#58732F]';
  }
  return 'border-[#72C1F2]/35 bg-[#72C1F2]/12 text-[#3a8abf]';
}

function isDryRunTerminalStatus(status: DryRunJob['status']) {
  return status === 'succeeded' || status === 'failed' || status === 'deleted';
}

interface DryRunSectionProps {
  serverId: string;
  serverName: string;
  databaseType: 'postgresql' | 'mysql';
  targetVersion?: string;
}

export function DryRunSection({ serverId, serverName, databaseType, targetVersion }: DryRunSectionProps) {
  const [activeJobId, setActiveJobId] = useState<string | null>(null);
  const startDryRun = useStartDryRun();
  const deleteDryRun = useDeleteDryRun();
  const { data: job, isFetching } = useDryRunJob(serverId, activeJobId);

  const canStart = !!targetVersion && !startDryRun.isPending && (!job || isDryRunTerminalStatus(job.status));
  const canDelete =
    !!job?.dryRunServerName &&
    !!job?.dryRunServerId &&
    job.status !== 'deleting' &&
    job.status !== 'deleted' &&
    !deleteDryRun.isPending;
  const latestProgress = useMemo(() => (job?.progress.length ? job.progress[job.progress.length - 1] : undefined), [job]);

  const onStartDryRun = () => {
    if (!targetVersion) {
      return;
    }
    startDryRun.mutate(
      {
        serverId,
        request: {
          targetVersion,
        },
      },
      {
        onSuccess: (startedJob) => {
          setActiveJobId(startedJob.id);
        },
      },
    );
  };

  const onDeleteDryRun = () => {
    if (!job?.id) {
      return;
    }
    deleteDryRun.mutate({
      serverId,
      jobId: job.id,
    });
  };

  return (
    <Card className="border-[#d4e8d0]">
      <CardContent className="space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Beaker className="h-5 w-5 text-[#3a8abf]" aria-hidden="true" />
              <h3 className="text-lg font-semibold text-[#1a2e1f]">Dry Run Upgrade</h3>
            </div>
            <p className="mt-1 text-sm text-[#5e7a65]">
              Creates a point-in-time restored copy, runs major upgrade on the copy, and shows a report.
            </p>
          </div>
          <button
            type="button"
            onClick={onStartDryRun}
            disabled={!canStart}
            className="inline-flex items-center gap-2 rounded-lg bg-[#72C1F2] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#5ab0e8] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {startDryRun.isPending ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                Starting...
              </>
            ) : (
              'Start Dry Run'
            )}
          </button>
        </div>

        {!targetVersion && (
          <div className="rounded-lg border border-[#ABBF7E]/45 bg-[#ABBF7E]/10 p-3 text-sm text-[#8a6a18]">
            Select a target version first. Dry run requires explicit target version selection.
          </div>
        )}

        <div className="rounded-lg border border-[#72C1F2]/35 bg-[#72C1F2]/8 p-3 text-xs text-[#3a8abf]">
          v1 note: dry-run progress is stored in-memory and will reset if the app server restarts.
        </div>

        {(startDryRun.error || deleteDryRun.error) && (
          <div className="rounded-lg border border-[#f5c2c7] bg-[#fef2f2] p-3 text-sm text-[#b42318]" role="alert">
            {getErrorMessage(startDryRun.error ?? deleteDryRun.error, 'Dry-run request failed.')}
          </div>
        )}

        {job && (
          <div className="space-y-3">
            <div className={`rounded-lg border p-3 text-sm ${statusTone(job.status)}`}>
              <p className="font-medium">Status: {job.status.replace(/_/g, ' ')}</p>
              <p className="mt-1">
                {latestProgress?.message ?? `Dry run for ${serverName} (${databaseType}) is processing.`}
              </p>
              {isFetching && (
                <p className="mt-1 inline-flex items-center gap-1 text-xs">
                  <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                  Refreshing...
                </p>
              )}
            </div>

            <div className="grid gap-2 rounded-lg border border-[#d4e8d0] bg-[#f8fcfe] p-3 text-sm text-[#2f4a35] sm:grid-cols-2">
              <p><strong>Job ID:</strong> {job.id}</p>
              <p><strong>Target version:</strong> {job.targetVersion}</p>
              <p><strong>Dry-run server:</strong> {job.dryRunServerName ?? 'Pending creation'}</p>
              <p><strong>Completed:</strong> {formatUtc(job.completedAt)}</p>
            </div>

            {job.report && (
              <div className="rounded-lg border border-[#d4e8d0] bg-white p-3 text-sm text-[#2f4a35]">
                <p className="mb-2 font-semibold text-[#1a2e1f]">Dry Run Report</p>
                <div className="grid gap-1 sm:grid-cols-2">
                  <p><strong>Source:</strong> {job.report.sourceServerName}</p>
                  <p><strong>Dry-run copy:</strong> {job.report.dryRunServerName}</p>
                  <p><strong>Source version:</strong> {job.report.sourceVersion ?? '—'}</p>
                  <p><strong>Final version:</strong> {job.report.finalVersion ?? '—'}</p>
                  <p><strong>Final state:</strong> {job.report.finalState ?? '—'}</p>
                  <p><strong>Total duration:</strong> {formatDuration(job.report.totalDurationMs)}</p>
                  <p><strong>Restore started:</strong> {formatUtc(job.report.restoreStartedAt)}</p>
                  <p><strong>Restore completed:</strong> {formatUtc(job.report.restoreCompletedAt)}</p>
                  <p><strong>Upgrade started:</strong> {formatUtc(job.report.upgradeStartedAt)}</p>
                  <p><strong>Upgrade completed:</strong> {formatUtc(job.report.upgradeCompletedAt)}</p>
                </div>
                {job.report.readiness && (
                  <div className="mt-3 space-y-2">
                    <div className="rounded-lg border border-[#d4e8d0] bg-[#f8fcfe] p-2 text-xs text-[#5e7a65]">
                      <p>
                        <strong>Readiness on dry-run copy:</strong> {job.report.readiness.overallStatus}
                      </p>
                      <p>
                        Summary — pass: {job.report.readiness.summary.passed}, fail: {job.report.readiness.summary.failed}, warning: {job.report.readiness.summary.warnings}
                      </p>
                      <p>
                        Blockers: {job.report.readiness.blockerCount} | Warnings: {job.report.readiness.warningCount}
                      </p>
                    </div>
                    {(job.report.readiness.checks ?? [])
                      .filter((c) => c.status === 'fail' || c.status === 'warning')
                      .map((c) => (
                        <div
                          key={c.id}
                          className={`rounded-lg border p-2 text-xs ${
                            c.status === 'fail'
                              ? 'border-[#f5c2c7] bg-[#fef2f2] text-[#b42318]'
                              : 'border-[#ABBF7E]/45 bg-[#ABBF7E]/10 text-[#8a6a18]'
                          }`}
                        >
                          <p className="font-medium">
                            {c.status === 'fail' ? '❌' : '⚠️'} {c.name}
                            {c.blocking && <span className="ml-1 font-semibold">(blocker)</span>}
                          </p>
                          <p className="mt-0.5">{c.message}</p>
                          {c.detail && <p className="mt-1 text-[10px] opacity-80">{c.detail}</p>}
                          {c.remediation && (
                            <p className="mt-1 text-[10px] italic opacity-70">💡 {c.remediation}</p>
                          )}
                        </div>
                      ))}
                  </div>
                )}
                {job.report.readinessError && (
                  <div className="mt-3 flex items-start gap-2 rounded-lg border border-[#ABBF7E]/45 bg-[#ABBF7E]/10 p-2 text-xs text-[#8a6a18]">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 flex-shrink-0" aria-hidden="true" />
                    <span>Readiness summary could not be computed: {job.report.readinessError}</span>
                  </div>
                )}
              </div>
            )}

            {job.dryRunServerId && (job.status === 'succeeded' || job.status === 'failed') && (
              <UpgradeLogsSection
                serverId={job.dryRunServerId}
                serverVersion={job.report?.finalVersion}
              />
            )}

            <div className="space-y-1 rounded-lg border border-[#d4e8d0] bg-white p-3">
              <p className="text-xs font-medium uppercase tracking-wider text-[#6f8775]">Workflow timeline</p>
              <ul className="space-y-1 text-sm text-[#5e7a65]">
                {job.progress.map((event) => (
                  <li key={`${event.timestamp}-${event.message}`}>
                    {formatUtc(event.timestamp)} — <strong>{event.status}</strong>: {event.message}
                  </li>
                ))}
              </ul>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={onDeleteDryRun}
                disabled={!canDelete}
                className="inline-flex items-center gap-2 rounded-lg border border-[#f5c2c7] bg-[#fef2f2] px-3 py-2 text-sm font-medium text-[#b42318] transition-colors hover:bg-[#fde8e8] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {deleteDryRun.isPending ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    Deleting...
                  </>
                ) : (
                  <>
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                    Delete Dry Run Instance
                  </>
                )}
              </button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
