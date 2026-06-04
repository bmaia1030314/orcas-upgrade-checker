'use client';

import { useMemo } from 'react';
import Link from 'next/link';
import { buildAzurePortalResourceUrl } from '@/lib/azure/portal';
import { getServerLifecycleActionAvailability } from '@/lib/azure/server-lifecycle';
import { Card, CardContent } from '@/components/ui/card';
import { cx, getErrorMessage, UPGRADE_FOCUS_RING_CLASS } from './upgrade-utils';
import type {
  ServerLifecycleAction,
  UpgradeCheck,
  UpgradeCheckStatus,
  UpgradeReadinessReport,
} from '@/types/azure';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowUpCircle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Database,
  GitBranch,
  HardDrive,
  Info,
  Loader2,
  Network,
  Play,
  Puzzle,
  RotateCcw,
  Server,
  Shield,
  Square,
  type LucideIcon,
  XCircle,
} from 'lucide-react';

const PRIMARY_BUTTON_CLASS = `inline-flex items-center gap-2 rounded-lg bg-[#72C1F2] text-sm font-medium text-white transition-colors hover:bg-[#5ab0e8] disabled:cursor-not-allowed disabled:opacity-50 ${UPGRADE_FOCUS_RING_CLASS}`;
const SECONDARY_BUTTON_CLASS = `inline-flex items-center gap-2 rounded-lg border border-[#d4e8d0] bg-white px-3 py-2 text-sm font-medium text-[#1a2e1f] transition-colors hover:border-[#ABBF7E] hover:bg-[#f8fbf6] disabled:cursor-not-allowed disabled:opacity-60 ${UPGRADE_FOCUS_RING_CLASS}`;
const INPUT_CLASS =
  'rounded-lg border border-[#b8d5b0] bg-[#f8fcfe] px-3 py-2 text-sm text-[#1a2e1f] focus:border-[#72C1F2] focus:outline-none focus:ring-1 focus:ring-[#72C1F2]';

interface CategoryConfig {
  icon: LucideIcon;
  label: string;
}

interface CheckStatusConfig {
  icon: LucideIcon;
  color: string;
  bg: string;
}

interface SummaryStatConfig {
  id: string;
  label: string;
  value: number;
  labelClassName: string;
  valueClassName: string;
}

export interface ServerLifecycleFeedback {
  tone: 'success' | 'error';
  message: string;
}

export const CATEGORY_CONFIG: Record<string, CategoryConfig> = {
  server: { icon: Server, label: 'Server Configuration' },
  extensions: { icon: Puzzle, label: 'Extensions' },
  network: { icon: Network, label: 'Network & Connectivity' },
  replication: { icon: GitBranch, label: 'Replication' },
  storage: { icon: HardDrive, label: 'Storage' },
  authentication: { icon: Shield, label: 'Authentication' },
  objects: { icon: Database, label: 'Database Objects' },
  backup: { icon: HardDrive, label: 'Backup' },
  compatibility: { icon: Puzzle, label: 'Compatibility' },
  transactions: { icon: Database, label: 'Transactions' },
};

export const STATUS_CONFIG: Record<UpgradeCheckStatus, CheckStatusConfig> = {
  pass: { icon: CheckCircle2, color: 'text-[#58732F]', bg: 'bg-[#86A641]/10' },
  fail: { icon: XCircle, color: 'text-[#b42318]', bg: 'bg-[#fbe9e7]' },
  warning: { icon: AlertTriangle, color: 'text-[#8a6a18]', bg: 'bg-[#ABBF7E]/18' },
  info: { icon: Info, color: 'text-[#3a8abf]', bg: 'bg-[#72C1F2]/12' },
};

const STATUS_LABELS: Record<UpgradeReadinessReport['overallStatus'], string> = {
  ready: 'Ready to Upgrade',
  warnings: 'Warnings — Review Required',
  blocked: 'Blocked — Issues Must Be Resolved',
};

const STATUS_CARD_CLASS: Record<UpgradeReadinessReport['overallStatus'], string> = {
  ready: 'border-[#86A641]/35 bg-[#86A641]/8',
  warnings: 'border-[#ABBF7E]/45 bg-[#ABBF7E]/10',
  blocked: 'border-[#f5c2c7] bg-[#fef2f2]',
};

const SERVER_ACTION_LABELS: Record<ServerLifecycleAction, string> = {
  start: 'Start',
  stop: 'Stop',
  restart: 'Restart',
};

const SERVER_ACTION_PROGRESS_LABELS: Record<ServerLifecycleAction, string> = {
  start: 'Starting...',
  stop: 'Stopping...',
  restart: 'Restarting...',
};

const SERVER_ACTION_ICONS: Record<ServerLifecycleAction, LucideIcon> = {
  start: Play,
  stop: Square,
  restart: RotateCcw,
};

function getCategoryConfig(category: string): CategoryConfig {
  return CATEGORY_CONFIG[category] ?? { icon: Server, label: category };
}

function groupChecksByCategory(checks: UpgradeCheck[]) {
  const groups = new Map<string, UpgradeCheck[]>();

  for (const check of checks) {
    const existing = groups.get(check.category) ?? [];
    existing.push(check);
    groups.set(check.category, existing);
  }

  return groups;
}

function createCheckDetailsId(checkId: string) {
  return `check-details-${checkId.replace(/[^a-zA-Z0-9_-]/g, '-')}`;
}

function ServerLifecycleActionButtons({
  serverState,
  pendingAction,
  onAction,
}: {
  serverState: string;
  pendingAction: ServerLifecycleAction | null;
  onAction: (action: ServerLifecycleAction) => void;
}) {
  const actions: ServerLifecycleAction[] = ['start', 'stop', 'restart'];
  const hasPendingAction = pendingAction !== null;

  return (
    <div className="flex items-center gap-2" role="group" aria-label="Server lifecycle controls">
      {actions.map((action) => {
        const actionAvailability = getServerLifecycleActionAvailability(serverState, action);
        const ActionIcon = SERVER_ACTION_ICONS[action];
        const isPending = pendingAction === action;
        const isDisabled = hasPendingAction || !actionAvailability.enabled;
        const buttonLabel = SERVER_ACTION_LABELS[action];

        return (
          <button
            key={action}
            type="button"
            onClick={() => onAction(action)}
            disabled={isDisabled}
            title={!isPending && !actionAvailability.enabled ? actionAvailability.reason : undefined}
            aria-label={`${buttonLabel} server`}
            aria-busy={isPending}
            className={SECONDARY_BUTTON_CLASS}
          >
            {isPending ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                {SERVER_ACTION_PROGRESS_LABELS[action]}
              </>
            ) : (
              <>
                <ActionIcon className="h-4 w-4" aria-hidden="true" />
                {buttonLabel}
              </>
            )}
          </button>
        );
      })}
    </div>
  );
}

function RunChecksButton({
  onClick,
  isRunning,
  className,
  compact = false,
}: {
  onClick: () => void;
  isRunning: boolean;
  className?: string;
  compact?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={isRunning}
      aria-label={isRunning ? 'Running readiness checks' : 'Run readiness checks'}
      className={cx(PRIMARY_BUTTON_CLASS, compact ? 'px-5 py-2' : 'px-6 py-2.5', className)}
    >
      {isRunning ? (
        <>
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          Running Checks...
        </>
      ) : (
        <>
          <Play className="h-4 w-4" aria-hidden="true" />
          Run Readiness Checks
        </>
      )}
    </button>
  );
}

function StatusIcon({ status }: { status: UpgradeReadinessReport['overallStatus'] }) {
  if (status === 'ready') {
    return <CheckCircle2 className="h-8 w-8 flex-shrink-0 text-[#58732F]" aria-hidden="true" />;
  }

  if (status === 'warnings') {
    return <AlertTriangle className="h-8 w-8 flex-shrink-0 text-[#8a6a18]" aria-hidden="true" />;
  }

  return <XCircle className="h-8 w-8 flex-shrink-0 text-[#b42318]" aria-hidden="true" />;
}

function CheckDetails({ check }: { check: UpgradeCheck }) {
  return (
    <div className="ml-8 mt-3 space-y-3 border-t border-[#d4e8d0] pt-3">
      {check.detail && (
        <div>
          <p className="mb-1 text-xs font-medium uppercase tracking-wider text-[#6f8775]">Details</p>
          <p className="text-sm text-[#2f4a35]">{check.detail}</p>
        </div>
      )}
      {check.remediation && (
        <div className="rounded-lg border border-[#72C1F2]/30 bg-[#72C1F2]/8 p-3">
          <p className="mb-1 text-xs font-semibold text-[#3a8abf]">How to fix:</p>
          <p className="text-sm text-[#2f4a35]">{check.remediation}</p>
        </div>
      )}
    </div>
  );
}

function UpgradeCheckCard({
  check,
  isExpanded,
  onToggle,
}: {
  check: UpgradeCheck;
  isExpanded: boolean;
  onToggle: () => void;
}) {
  const statusConfig = STATUS_CONFIG[check.status] ?? STATUS_CONFIG.info;
  const StatusIconComponent = statusConfig.icon;
  const hasDetails = Boolean(check.detail || check.remediation);
  const detailsId = createCheckDetailsId(check.id);
  const summaryContent = (
    <>
      <StatusIconComponent className={cx('mt-0.5 h-5 w-5 flex-shrink-0', statusConfig.color)} aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="font-medium text-[#1a2e1f]">{check.name}</span>
          {check.blocking && (
            <span
              className="rounded bg-[#f5c2c7] px-2 py-0.5 text-xs font-semibold text-[#b42318]"
              aria-label="Blocking issue"
            >
              BLOCKING
            </span>
          )}
        </div>
        <p className="mt-0.5 text-sm text-[#5e7a65]">{check.message}</p>
      </div>
      {hasDetails && (
        <span className="mt-0.5 flex-shrink-0 text-[#6f8775]" aria-hidden="true">
          {isExpanded ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
        </span>
      )}
    </>
  );

  return (
    <Card className={cx(statusConfig.bg, 'border-[#d4e8d0]')}>
      <CardContent className="pt-0">
        {hasDetails ? (
          <button
            type="button"
            onClick={onToggle}
            aria-expanded={isExpanded}
            aria-controls={detailsId}
            className={cx('flex w-full items-start gap-3 text-left', UPGRADE_FOCUS_RING_CLASS)}
          >
            {summaryContent}
          </button>
        ) : (
          <div className="flex items-start gap-3">{summaryContent}</div>
        )}

        {isExpanded && hasDetails && (
          <div id={detailsId}>
            <CheckDetails check={check} />
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function SummaryStatCard({ label, value, labelClassName, valueClassName }: SummaryStatConfig) {
  return (
    <Card>
      <CardContent className="pt-0">
        <p className={cx('text-xs font-medium uppercase tracking-wider', labelClassName)}>{label}</p>
        <p className={cx('mt-1 text-2xl font-bold', valueClassName)}>{value}</p>
      </CardContent>
    </Card>
  );
}

export function UpgradeSectionHeader({
  backHref,
  serverId,
  serverName,
  engineLabel,
  version,
  badgeClassName,
  availableVersions,
  targetVersion,
  onTargetVersionChange,
  onRunChecks,
  isRunning,
  serverState,
  pendingServerAction,
  onServerLifecycleAction,
  serverActionFeedback,
}: {
  backHref: string;
  serverId: string;
  serverName: string;
  engineLabel: 'PostgreSQL' | 'MySQL';
  version: string;
  badgeClassName: string;
  availableVersions: string[];
  targetVersion?: string;
  onTargetVersionChange: (value?: string) => void;
  onRunChecks: () => void;
  isRunning: boolean;
  serverState: string;
  pendingServerAction: ServerLifecycleAction | null;
  onServerLifecycleAction: (action: ServerLifecycleAction) => void;
  serverActionFeedback: ServerLifecycleFeedback | null;
}) {
  const engineIdPrefix = engineLabel === 'MySQL' ? 'mysql' : 'postgresql';

  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-center gap-3">
        <Link
          href={backHref}
          aria-label="Go back to dashboard"
            className={cx(
              'rounded-lg p-2 text-[#5e7a65] transition-colors hover:bg-[#BBDDF2]/20 hover:text-[#1a2e1f]',
              UPGRADE_FOCUS_RING_CLASS,
            )}
          >
          <ArrowLeft className="h-5 w-5" aria-hidden="true" />
        </Link>
        <div>
          <h1 className="text-2xl font-bold text-[#1a2e1f]">{serverName}</h1>
          <div className="mt-1 flex items-center gap-2">
            <span className={cx('rounded-full px-3 py-0.5 text-xs font-medium', badgeClassName)}>
              {engineLabel} {version}
            </span>
            <span className="text-sm text-[#6f8775]">Major Version Upgrade</span>
          </div>
        </div>
      </div>

      <div className="flex flex-col gap-2 sm:items-end">
        <div className="flex flex-wrap items-center gap-3 sm:justify-end">
          <a
            href={buildAzurePortalResourceUrl(serverId)}
            target="_blank"
            rel="noopener noreferrer"
            className={cx(
              'inline-flex items-center rounded-lg border border-[#d4e8d0] bg-white px-3 py-2 text-sm font-medium text-[#1a2e1f] transition-colors hover:border-[#ABBF7E] hover:bg-[#f8fbf6]',
              UPGRADE_FOCUS_RING_CLASS,
            )}
          >
            Open in Azure
          </a>

          <ServerLifecycleActionButtons
            serverState={serverState}
            pendingAction={pendingServerAction}
            onAction={onServerLifecycleAction}
          />

          {availableVersions.length > 0 && (
            <div>
              <label htmlFor={`${engineIdPrefix}-target-version`} className="sr-only">
                Select target version
              </label>
              <select
                id={`${engineIdPrefix}-target-version`}
                value={targetVersion ?? ''}
                onChange={(e) => onTargetVersionChange(e.target.value || undefined)}
                className={INPUT_CLASS}
              >
                <option value="">Latest available</option>
                {availableVersions.map((versionOption) => (
                  <option key={versionOption} value={versionOption}>
                    {engineLabel} {versionOption}
                  </option>
                ))}
              </select>
            </div>
          )}

          <RunChecksButton onClick={onRunChecks} isRunning={isRunning} compact />
        </div>

        <div className="text-xs text-[#6f8775]">State: {serverState}</div>

        {serverActionFeedback && (
          <div
            className={cx(
              'flex max-w-xl items-start gap-2 rounded-lg border px-3 py-2 text-sm',
              serverActionFeedback.tone === 'error'
                ? 'border-[#f5c2c7] bg-[#fef2f2] text-[#b42318]'
                : 'border-[#86A641]/35 bg-[#86A641]/8 text-[#58732F]',
            )}
            role={serverActionFeedback.tone === 'error' ? 'alert' : 'status'}
            aria-live="polite"
          >
            {serverActionFeedback.tone === 'error' ? (
              <XCircle className="mt-0.5 h-4 w-4 flex-shrink-0" aria-hidden="true" />
            ) : (
              <CheckCircle2 className="mt-0.5 h-4 w-4 flex-shrink-0" aria-hidden="true" />
            )}
            <span>{serverActionFeedback.message}</span>
          </div>
        )}
      </div>
    </div>
  );
}

export function UpgradeChecksErrorCard({ error }: { error: unknown }) {
  return (
    <Card className="border-[#f5c2c7] bg-[#fef2f2]">
      <CardContent className="pt-0">
        <div className="flex items-start gap-3" role="alert">
          <XCircle className="mt-0.5 h-5 w-5 flex-shrink-0 text-[#b42318]" aria-hidden="true" />
          <div>
            <p className="font-medium text-[#b42318]">Check Failed</p>
            <p className="text-sm text-[#5e7a65]">
              {getErrorMessage(error, 'Failed to run upgrade readiness checks.')}
            </p>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

export function UpgradeChecksLoadingState() {
  return (
    <div className="space-y-4" role="status" aria-live="polite">
      <Card>
        <CardContent className="flex items-center justify-center gap-3 py-12">
          <Loader2 className="h-6 w-6 animate-spin text-[#3a8abf]" aria-hidden="true" />
          <p className="text-[#2f4a35]">Running upgrade readiness checks...</p>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
        {Array.from({ length: 4 }, (_, index) => (
          <Card key={`summary-loading-${index}`}>
            <CardContent className="pt-0">
              <div className="h-4 w-20 animate-pulse rounded bg-[#BBDDF2]/35" />
              <div className="mt-2 h-8 w-12 animate-pulse rounded bg-[#BBDDF2]/35" />
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="space-y-3">
        {Array.from({ length: 3 }, (_, index) => (
          <Card key={`group-loading-${index}`}>
            <CardContent className="pt-0">
              <div className="h-4 w-48 animate-pulse rounded bg-[#BBDDF2]/35" />
              <div className="mt-3 h-3 w-full animate-pulse rounded bg-[#BBDDF2]/35" />
              <div className="mt-2 h-3 w-3/4 animate-pulse rounded bg-[#BBDDF2]/35" />
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}

export function UpgradeChecksEmptyState({
  description,
  onRunChecks,
}: {
  description: string;
  onRunChecks: () => void;
}) {
  return (
    <Card>
      <CardContent className="flex flex-col items-center justify-center py-16 text-center">
        <div className="mb-4 rounded-full bg-[#72C1F2]/12 p-4">
          <ArrowUpCircle className="h-12 w-12 text-[#3a8abf]" aria-hidden="true" />
        </div>
        <h2 className="mb-2 text-xl font-semibold text-[#1a2e1f]">
          Run readiness checks to see if your server is ready for a major version upgrade
        </h2>
        <p className="mb-6 max-w-lg text-sm text-[#5e7a65]">{description}</p>
        <RunChecksButton onClick={onRunChecks} isRunning={false} />
      </CardContent>
    </Card>
  );
}

export function UpgradeChecksGroupedList({
  checks,
  expandedChecks,
  onToggle,
}: {
  checks: UpgradeCheck[];
  expandedChecks: Set<string>;
  onToggle: (checkId: string) => void;
}) {
  const groupedChecks = useMemo(() => Array.from(groupChecksByCategory(checks).entries()), [checks]);

  return (
    <div className="space-y-6">
      {groupedChecks.map(([category, categoryChecks]) => {
        const config = getCategoryConfig(category);
        const CategoryIcon = config.icon;
        const headingId = `category-${category.replace(/[^a-zA-Z0-9_-]/g, '-')}`;

        return (
          <section key={category} aria-labelledby={headingId}>
            <div className="mb-3 flex items-center gap-2">
              <CategoryIcon className="h-5 w-5 text-[#5e7a65]" aria-hidden="true" />
              <h3 id={headingId} className="text-sm font-semibold uppercase tracking-wider text-[#5e7a65]">
                {config.label}
              </h3>
              <span className="text-xs text-[#7d9686]" aria-label={`${categoryChecks.length} checks`}>
                ({categoryChecks.length})
              </span>
            </div>

            <div className="space-y-2">
              {categoryChecks.map((check) => (
                <UpgradeCheckCard
                  key={check.id}
                  check={check}
                  isExpanded={expandedChecks.has(check.id)}
                  onToggle={() => onToggle(check.id)}
                />
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}

export function UpgradeOverallStatusCard({
  report,
  engineLabel,
}: {
  report: UpgradeReadinessReport;
  engineLabel: string;
}) {
  return (
    <Card className={STATUS_CARD_CLASS[report.overallStatus]}>
      <CardContent className="flex items-center gap-4 pt-0">
        <StatusIcon status={report.overallStatus} />
        <div>
          <p className="text-lg font-semibold text-[#1a2e1f]">{STATUS_LABELS[report.overallStatus]}</p>
          {report.targetVersion && (
            <p className="text-sm text-[#5e7a65]">
              Target: {engineLabel} {report.targetVersion}
            </p>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

export function UpgradeSummaryStats({
  summary,
}: {
  summary: UpgradeReadinessReport['summary'];
}) {
  const stats: SummaryStatConfig[] = [
    {
      id: 'total',
      label: 'Total Checks',
      value: summary.total,
      labelClassName: 'text-[#6f8775]',
      valueClassName: 'text-[#1a2e1f]',
    },
    {
      id: 'passed',
      label: 'Passed',
      value: summary.passed,
      labelClassName: 'text-[#58732F]',
      valueClassName: 'text-[#58732F]',
    },
    {
      id: 'failed',
      label: 'Failed',
      value: summary.failed,
      labelClassName: 'text-[#b42318]',
      valueClassName: 'text-[#b42318]',
    },
    {
      id: 'warnings',
      label: 'Warnings',
      value: summary.warnings,
      labelClassName: 'text-[#8a6a18]',
      valueClassName: 'text-[#8a6a18]',
    },
  ];

  return (
    <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
      {stats.map((stat) => (
        <SummaryStatCard key={stat.id} {...stat} />
      ))}
    </div>
  );
}
