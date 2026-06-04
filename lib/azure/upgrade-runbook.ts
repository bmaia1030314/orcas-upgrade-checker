import type {
  UpgradeCheck,
  UpgradeReadinessReport,
  UpgradeRunbook,
  UpgradeRunbookStep,
} from '@/types/azure';

function hasAnyRelatedCheck(checks: UpgradeCheck[], checkIds: string[]): boolean {
  const checkIdSet = new Set(checkIds);
  return checks.some((check) => checkIdSet.has(check.id));
}

function createStep(
  id: string,
  order: number,
  category: UpgradeRunbookStep['category'],
  priority: UpgradeRunbookStep['priority'],
  title: string,
  description: string,
  relatedCheckIds?: string[],
): UpgradeRunbookStep {
  return {
    id,
    order,
    category,
    priority,
    title,
    description,
    relatedCheckIds,
  };
}

export function createUpgradeRunbook(
  report: UpgradeReadinessReport,
  databaseType: UpgradeRunbook['databaseType'],
): UpgradeRunbook {
  const blockers = report.checks.filter((check) => check.blocking && check.status === 'fail');
  const warnings = report.checks.filter((check) => check.status === 'warning');
  const steps: UpgradeRunbookStep[] = [];
  let order = 1;

  steps.push(
    createStep(
      'confirm-target-version',
      order++,
      'precheck',
      'required',
      'Confirm target major version and maintenance window',
      report.targetVersion
        ? `Target upgrade is set to version ${report.targetVersion}. Confirm a maintenance window and downtime communication plan before proceeding.`
        : 'Select and confirm the target major version, then schedule a maintenance window with downtime communication before proceeding.',
      ['check-available-versions', 'mysql-check-versions'],
    ),
  );

  steps.push(
    createStep(
      'backup-and-rollback-plan',
      order++,
      'precheck',
      'required',
      'Verify backup and rollback readiness',
      'Ensure the latest backup is recent and point-in-time restore strategy is documented. Major version upgrade is irreversible; rollback requires restore to a new server.',
      ['mysql-check-backup', 'mysql-check-pitr'],
    ),
  );

  if (databaseType === 'postgresql') {
    if (hasAnyRelatedCheck(report.checks, ['check-storage-headroom'])) {
      steps.push(
        createStep(
          'pg-storage-headroom',
          order++,
          'precheck',
          'required',
          'Ensure PostgreSQL storage headroom is at least 20%',
          'Validate free storage headroom before upgrade. If free space is below 20%, increase storage allocation before attempting upgrade.',
          ['check-storage-headroom'],
        ),
      );
    }

    if (hasAnyRelatedCheck(report.checks, ['check-legacy-admin-login-format'])) {
      steps.push(
        createStep(
          'pg-admin-login-format',
          order++,
          'precheck',
          'recommended',
          'Review PostgreSQL admin login format compatibility',
          'If the administrator login is in user@server format, update client/application authentication expectations to use plain username after upgrade.',
          ['check-legacy-admin-login-format'],
        ),
      );
    }
  }

  if (databaseType === 'mysql') {
    if (hasAnyRelatedCheck(report.checks, ['mysql-check-sql-mode'])) {
      steps.push(
        createStep(
          'mysql-sql-mode-cleanup',
          order++,
          'precheck',
          'required',
          'Remove deprecated MySQL sql_mode values',
          'Remove NO_AUTO_CREATE_USER, NO_FIELD_OPTIONS, NO_KEY_OPTIONS, and NO_TABLE_OPTIONS before major upgrade.',
          ['mysql-check-sql-mode'],
        ),
      );
    }

    if (hasAnyRelatedCheck(report.checks, ['mysql-check-xa'])) {
      steps.push(
        createStep(
          'mysql-xa-cleanup',
          order++,
          'precheck',
          'required',
          'Clear prepared XA transactions',
          "Run XA RECOVER and rollback any prepared XA transactions before upgrade to avoid upgrade blocking conditions.",
          ['mysql-check-xa'],
        ),
      );
    }
  }

  steps.push(
    createStep(
      'resolve-blockers',
      order++,
      'precheck',
      'required',
      'Resolve all blocking checks',
      blockers.length > 0
        ? `Resolve ${blockers.length} blocking check(s) and rerun readiness checks until status is no longer blocked.`
        : 'No blockers currently detected. Rerun readiness checks just before execution window.',
      blockers.map((check) => check.id),
    ),
  );

  steps.push(
    createStep(
      'execution-upgrade',
      order++,
      'execution',
      'required',
      'Execute major version upgrade',
      'Perform the major version upgrade in Azure Portal/CLI during the approved window and avoid concurrent server configuration changes.',
    ),
  );

  if (databaseType === 'postgresql') {
    steps.push(
      createStep(
        'pg-post-analyze',
        order++,
        'postcheck',
        'recommended',
        'Run ANALYZE on PostgreSQL databases',
        'After upgrade completion, run ANALYZE for each database to refresh planner statistics.',
      ),
    );
  }

  steps.push(
    createStep(
      'post-verification',
      order++,
      'postcheck',
      'required',
      'Validate application health and upgrade logs',
      'Validate client connectivity, smoke test key workloads, and review upgrade logs for errors/warnings before closing the change.',
    ),
  );

  return {
    serverId: report.serverId,
    serverName: report.serverName,
    databaseType,
    currentVersion: report.currentVersion,
    targetVersion: report.targetVersion,
    generatedAt: new Date().toISOString(),
    overallStatus: report.overallStatus,
    blockers,
    warnings,
    steps,
  };
}
