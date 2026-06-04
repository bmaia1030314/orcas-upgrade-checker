'use client';

import { useMemo, useState } from 'react';
import { useParams, useSearchParams } from 'next/navigation';
import { useServerDetail } from '@/lib/hooks/use-servers';
import {
  useMySQLUpgradeReadiness,
  useServerLifecycleAction,
  useUpgradeReadiness,
  useUpgradeRunbook,
} from '@/lib/hooks/use-upgrade-readiness';
import {
  getMySqlUpgradeTargets,
  getPostgreSqlUpgradeTargets,
} from '@/lib/azure/upgrade-target-versions';
import { DryRunSection } from '@/components/dashboard/upgrade/dry-run-section';
import { MySQLUpgradeReportSection } from '@/components/dashboard/upgrade/mysql-upgrade-report';
import { MySQLXAGuidance } from '@/components/dashboard/upgrade/mysql-xa-guidance';
import { UpgradeLogsSection } from '@/components/dashboard/upgrade/upgrade-logs-section';
import { UpgradeRunbookSection } from '@/components/dashboard/upgrade/upgrade-runbook-section';
import {
  UpgradeChecksEmptyState,
  UpgradeChecksErrorCard,
  UpgradeChecksGroupedList,
  UpgradeChecksLoadingState,
  UpgradeOverallStatusCard,
  UpgradeSectionHeader,
  UpgradeSummaryStats,
  type ServerLifecycleFeedback,
} from '@/components/dashboard/upgrade/upgrade-shared';
import { toggleSetItem } from '@/components/dashboard/upgrade/upgrade-utils';
import { EmptyState } from '@/components/ui/empty-state';
import { DashboardSkeleton } from '@/components/ui/loading-skeleton';
import type {
  AzureDatabaseServer,
  ServerLifecycleAction,
  UpgradeReadinessReport,
} from '@/types/azure';
import { ServerOff } from 'lucide-react';

type EngineLabel = 'PostgreSQL' | 'MySQL';

function useExpandedChecks() {
  const [expandedChecks, setExpandedChecks] = useState<Set<string>>(new Set());

  const toggleExpanded = (checkId: string) => {
    setExpandedChecks((previous) => toggleSetItem(previous, checkId));
  };

  return { expandedChecks, toggleExpanded };
}

function useServerLifecycleFeedback(serverId: string) {
  const [feedbackByServer, setFeedbackByServer] = useState<{
    serverId: string;
    feedback: ServerLifecycleFeedback;
  } | null>(null);
  const serverLifecycleMutation = useServerLifecycleAction();

  const handleServerLifecycleAction = (action: ServerLifecycleAction) => {
    setFeedbackByServer(null);

    serverLifecycleMutation.mutate(
      { serverId, action },
      {
        onSuccess: (response) => {
          setFeedbackByServer({
            serverId,
            feedback: {
              tone: 'success',
              message: response.message,
            },
          });
        },
        onError: (error) => {
          setFeedbackByServer({
            serverId,
            feedback: {
              tone: 'error',
              message: error.message,
            },
          });
        },
      },
    );
  };

  return {
    feedback: feedbackByServer?.serverId === serverId ? feedbackByServer.feedback : null,
    pendingServerAction: serverLifecycleMutation.isPending
      ? serverLifecycleMutation.variables?.action ?? null
      : null,
    onServerLifecycleAction: handleServerLifecycleAction,
  };
}

function UpgradeChecksSection({
  report,
  checksError,
  isRunning,
  engineLabel,
  emptyDescription,
  expandedChecks,
  onToggleExpanded,
  onRunChecks,
}: {
  report?: UpgradeReadinessReport;
  checksError: unknown;
  isRunning: boolean;
  engineLabel: EngineLabel;
  emptyDescription: string;
  expandedChecks: Set<string>;
  onToggleExpanded: (id: string) => void;
  onRunChecks: () => void;
}) {
  return (
    <>
      {checksError && <UpgradeChecksErrorCard error={checksError} />}

      {isRunning && <UpgradeChecksLoadingState />}

      {!report && !isRunning && !checksError && (
        <UpgradeChecksEmptyState
          description={emptyDescription}
          onRunChecks={onRunChecks}
        />
      )}

      {report && !isRunning && (
        <>
          <UpgradeOverallStatusCard report={report} engineLabel={engineLabel} />
          <UpgradeSummaryStats summary={report.summary} />
          <UpgradeChecksGroupedList
            checks={report.checks}
            expandedChecks={expandedChecks}
            onToggle={onToggleExpanded}
          />
        </>
      )}
    </>
  );
}

function PostgreSqlUpgradeSection({
  serverId,
  server,
  backHref,
}: {
  serverId: string;
  server: AzureDatabaseServer;
  backHref: string;
}) {
  const [targetVersion, setTargetVersion] = useState<string | undefined>(undefined);
  const { expandedChecks, toggleExpanded } = useExpandedChecks();
  const { feedback, pendingServerAction, onServerLifecycleAction } = useServerLifecycleFeedback(serverId);

  const {
    data: report,
    isLoading: checksLoading,
    isFetching: checksFetching,
    error: checksError,
    refetch: refetchReadiness,
  } = useUpgradeReadiness(serverId, targetVersion);
  const {
    data: runbook,
    isLoading: runbookLoading,
    isFetching: runbookFetching,
    error: runbookError,
    refetch: refetchRunbook,
  } = useUpgradeRunbook(serverId, targetVersion);

  const postgresAvailableVersions = useMemo(
    () => getPostgreSqlUpgradeTargets(server.version),
    [server.version],
  );

  const isRunning = checksLoading || checksFetching;
  const handleRunChecks = () => {
    void refetchReadiness();
  };
  const handleGenerateRunbook = () => {
    void refetchRunbook();
  };

  return (
    <div className="space-y-6">
      <UpgradeSectionHeader
        backHref={backHref}
        serverId={server.id}
        serverName={server.name}
        engineLabel="PostgreSQL"
        version={server.version}
        badgeClassName="bg-[#72C1F2]/20 text-[#3a8abf]"
        availableVersions={report?.availableVersions ?? postgresAvailableVersions}
        targetVersion={targetVersion}
        onTargetVersionChange={setTargetVersion}
        onRunChecks={handleRunChecks}
        isRunning={isRunning}
        serverState={server.state}
        pendingServerAction={pendingServerAction}
        onServerLifecycleAction={onServerLifecycleAction}
        serverActionFeedback={feedback}
      />

      <UpgradeChecksSection
        report={report}
        checksError={checksError}
        isRunning={isRunning}
        engineLabel="PostgreSQL"
        emptyDescription="This will verify extensions, replication, storage, network, and authentication compatibility with the target PostgreSQL version."
        expandedChecks={expandedChecks}
        onToggleExpanded={toggleExpanded}
        onRunChecks={handleRunChecks}
      />

      <UpgradeRunbookSection
        runbook={runbook}
        isLoading={runbookLoading || runbookFetching}
        error={runbookError}
        onGenerate={handleGenerateRunbook}
      />

      <DryRunSection
        serverId={serverId}
        serverName={server.name}
        databaseType="postgresql"
        targetVersion={targetVersion}
      />

      <UpgradeLogsSection serverId={serverId} serverVersion={server.version} />
    </div>
  );
}

function MySQLUpgradeSection({
  serverId,
  server,
  backHref,
}: {
  serverId: string;
  server: AzureDatabaseServer;
  backHref: string;
}) {
  const [targetVersion, setTargetVersion] = useState<string | undefined>(undefined);
  const { expandedChecks, toggleExpanded } = useExpandedChecks();
  const { feedback, pendingServerAction, onServerLifecycleAction } = useServerLifecycleFeedback(serverId);

  const availableVersions = useMemo(() => getMySqlUpgradeTargets(server.version), [server.version]);

  const {
    data: report,
    isLoading: checksLoading,
    isFetching: checksFetching,
    error: checksError,
    refetch: refetchReadiness,
  } = useMySQLUpgradeReadiness(serverId, targetVersion);
  const {
    data: runbook,
    isLoading: runbookLoading,
    isFetching: runbookFetching,
    error: runbookError,
    refetch: refetchRunbook,
  } = useUpgradeRunbook(serverId, targetVersion);

  const isRunning = checksLoading || checksFetching;
  const handleRunChecks = () => {
    void refetchReadiness();
  };
  const handleGenerateRunbook = () => {
    void refetchRunbook();
  };

  return (
    <div className="space-y-6">
      <UpgradeSectionHeader
        backHref={backHref}
        serverId={server.id}
        serverName={server.name}
        engineLabel="MySQL"
        version={server.version}
        badgeClassName="bg-[#ABBF7E]/25 text-[#58732F]"
        availableVersions={availableVersions}
        targetVersion={targetVersion}
        onTargetVersionChange={setTargetVersion}
        onRunChecks={handleRunChecks}
        isRunning={isRunning}
        serverState={server.state}
        pendingServerAction={pendingServerAction}
        onServerLifecycleAction={onServerLifecycleAction}
        serverActionFeedback={feedback}
      />

      <UpgradeChecksSection
        report={report}
        checksError={checksError}
        isRunning={isRunning}
        engineLabel="MySQL"
        emptyDescription="This will verify replication, server configuration, backup, compatibility, and transaction readiness for the target MySQL version."
        expandedChecks={expandedChecks}
        onToggleExpanded={toggleExpanded}
        onRunChecks={handleRunChecks}
      />

      <UpgradeRunbookSection
        runbook={runbook}
        isLoading={runbookLoading || runbookFetching}
        error={runbookError}
        onGenerate={handleGenerateRunbook}
      />

      <DryRunSection
        serverId={serverId}
        serverName={server.name}
        databaseType="mysql"
        targetVersion={targetVersion}
      />

      <MySQLUpgradeReportSection serverId={serverId} serverName={server.name} adminLogin={server.administratorLogin} />
      <MySQLXAGuidance />
    </div>
  );
}

export default function UpgradePage() {
  const params = useParams();
  const searchParams = useSearchParams();

  const subscriptionIds = searchParams.get('subscriptionIds');
  const backHref = subscriptionIds
    ? `/dashboard?subscriptionIds=${encodeURIComponent(subscriptionIds)}`
    : '/dashboard';

  const serverId = typeof params.serverId === 'string' ? decodeURIComponent(params.serverId) : '';
  const { data: server, isLoading: serverLoading, error: serverError } = useServerDetail(serverId);

  if (serverLoading) {
    return <DashboardSkeleton />;
  }

  if (serverError || !server) {
    return (
      <EmptyState
        icon={<ServerOff className="h-12 w-12" />}
        title="Server not found"
        description={serverError instanceof Error ? serverError.message : 'Unable to load server details.'}
      />
    );
  }

  if (server.databaseType === 'postgresql') {
    return <PostgreSqlUpgradeSection serverId={serverId} server={server} backHref={backHref} />;
  }

  return <MySQLUpgradeSection serverId={serverId} server={server} backHref={backHref} />;
}
