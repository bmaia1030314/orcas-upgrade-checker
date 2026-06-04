import { describe, expect, it } from 'vitest';
import { createUpgradeRunbook } from '@/lib/azure/upgrade-runbook';
import type { UpgradeReadinessReport } from '@/types/azure';

function baseReport(overrides?: Partial<UpgradeReadinessReport>): UpgradeReadinessReport {
  return {
    serverId: '/subscriptions/sub/resourceGroups/rg/providers/Microsoft.DBforPostgreSQL/flexibleServers/test',
    serverName: 'test',
    currentVersion: '15',
    availableVersions: ['16', '17', '18'],
    targetVersion: '17',
    timestamp: new Date().toISOString(),
    overallStatus: 'warnings',
    checks: [],
    summary: {
      total: 0,
      passed: 0,
      failed: 0,
      warnings: 0,
    },
    ...overrides,
  };
}

describe('createUpgradeRunbook', () => {
  it('includes PostgreSQL-specific storage and login steps when related checks exist', () => {
    const report = baseReport({
      checks: [
        {
          id: 'check-storage-headroom',
          name: 'Storage Headroom',
          category: 'storage',
          status: 'warning',
          message: 'Low headroom',
          blocking: false,
        },
        {
          id: 'check-legacy-admin-login-format',
          name: 'Administrator Login Format',
          category: 'authentication',
          status: 'warning',
          message: 'Legacy format',
          blocking: false,
        },
      ],
      summary: {
        total: 2,
        passed: 0,
        failed: 0,
        warnings: 2,
      },
    });

    const runbook = createUpgradeRunbook(report, 'postgresql');

    expect(runbook.steps.some((step) => step.id === 'pg-storage-headroom')).toBe(true);
    expect(runbook.steps.some((step) => step.id === 'pg-admin-login-format')).toBe(true);
  });

  it('includes MySQL sql_mode and XA steps for mysql runbook', () => {
    const report = baseReport({
      currentVersion: '8.0.34',
      targetVersion: '8.4.0',
      checks: [
        {
          id: 'mysql-check-sql-mode',
          name: 'Deprecated sql_mode Values',
          category: 'compatibility',
          status: 'fail',
          message: 'Deprecated values found',
          blocking: true,
        },
        {
          id: 'mysql-check-xa',
          name: 'XA Transactions',
          category: 'objects',
          status: 'info',
          message: 'Manual check required',
          blocking: false,
        },
      ],
      summary: {
        total: 2,
        passed: 0,
        failed: 1,
        warnings: 0,
      },
      overallStatus: 'blocked',
    });

    const runbook = createUpgradeRunbook(report, 'mysql');

    expect(runbook.steps.some((step) => step.id === 'mysql-sql-mode-cleanup')).toBe(true);
    expect(runbook.steps.some((step) => step.id === 'mysql-xa-cleanup')).toBe(true);
    expect(runbook.blockers).toHaveLength(1);
  });
});
