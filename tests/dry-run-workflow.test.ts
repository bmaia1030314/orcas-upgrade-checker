import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { DatabaseProvider } from '@/lib/azure/providers/types';
import type { UpgradeReadinessReport } from '@/types/azure';

const mockedProvider = {
  getServerDetails: vi.fn(),
  restoreServer: vi.fn(),
  upgradeServerMajorVersion: vi.fn(),
  deleteServer: vi.fn(),
} as unknown as DatabaseProvider;

const parseResourceIdMock = vi.fn();
const getProviderForResourceIdMock = vi.fn();
const runUpgradeReadinessChecksMock = vi.fn();
const runMySQLUpgradeChecksMock = vi.fn();

vi.mock('@/lib/azure/utils', () => ({
  parseResourceId: (...args: unknown[]) => parseResourceIdMock(...args),
}));

vi.mock('@/lib/azure/providers/registry', () => ({
  getProviderForResourceId: (...args: unknown[]) => getProviderForResourceIdMock(...args),
}));

vi.mock('@/lib/azure/upgrade-readiness', () => ({
  runUpgradeReadinessChecks: (...args: unknown[]) => runUpgradeReadinessChecksMock(...args),
}));

vi.mock('@/lib/azure/mysql-upgrade-readiness', () => ({
  runMySQLUpgradeChecks: (...args: unknown[]) => runMySQLUpgradeChecksMock(...args),
}));

import {
  DryRunRequestError,
  deleteDryRunInstance,
  getDryRunJob,
  listDryRunJobsForServer,
  parseDryRunStartRequest,
  startDryRun,
} from '@/lib/azure/dry-run-workflow';

function readinessReport(overrides?: Partial<UpgradeReadinessReport>): UpgradeReadinessReport {
  return {
    serverId: '/subscriptions/sub-1/resourceGroups/rg-1/providers/Microsoft.DBforPostgreSQL/flexibleServers/source-db',
    serverName: 'source-db',
    currentVersion: '15',
    availableVersions: ['16', '17'],
    targetVersion: '16',
    timestamp: new Date().toISOString(),
    overallStatus: 'warnings',
    checks: [
      {
        id: 'check-1',
        name: 'Sample',
        category: 'server',
        status: 'warning',
        message: 'Warn',
        blocking: false,
      },
    ],
    summary: {
      total: 1,
      passed: 0,
      failed: 0,
      warnings: 1,
    },
    ...overrides,
  };
}

describe('dry-run workflow', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useRealTimers();
    parseResourceIdMock.mockImplementation((resourceId: string) => {
      if (resourceId.includes('source-db')) {
        return {
          subscriptionId: 'sub-1',
          resourceGroup: 'rg-1',
          serverName: 'source-db',
          databaseType: 'postgresql',
          resourceProvider: 'Microsoft.DBforPostgreSQL',
        };
      }
      if (resourceId.includes('dryrun')) {
        return {
          subscriptionId: 'sub-1',
          resourceGroup: 'rg-1',
          serverName: 'orcasdryrun-copy',
          databaseType: 'postgresql',
          resourceProvider: 'Microsoft.DBforPostgreSQL',
        };
      }
      return {
        subscriptionId: 'sub-1',
        resourceGroup: 'rg-1',
        serverName: 'source-db',
        databaseType: 'postgresql',
        resourceProvider: 'Microsoft.DBforPostgreSQL',
      };
    });
    getProviderForResourceIdMock.mockReturnValue(mockedProvider);
    runUpgradeReadinessChecksMock.mockResolvedValue(readinessReport());
    runMySQLUpgradeChecksMock.mockResolvedValue(readinessReport());
    vi.mocked(mockedProvider.getServerDetails).mockResolvedValue({
      id: '/subscriptions/sub-1/resourceGroups/rg-1/providers/Microsoft.DBforPostgreSQL/flexibleServers/source-db',
      name: 'source-db',
      state: 'Ready',
      version: '15',
    });
    vi.mocked(mockedProvider.restoreServer).mockResolvedValue({
      operationId: 'op-1',
    });
    vi.mocked(mockedProvider.upgradeServerMajorVersion).mockResolvedValue();
    vi.mocked(mockedProvider.deleteServer).mockResolvedValue();
  });

  it('parses and validates dry-run start request payload', () => {
    expect(parseDryRunStartRequest({ targetVersion: ' 16 ' })).toEqual({
      targetVersion: '16',
    });

    expect(() => parseDryRunStartRequest({})).toThrow(DryRunRequestError);
    expect(() => parseDryRunStartRequest({ targetVersion: '' })).toThrow(DryRunRequestError);
    expect(() => parseDryRunStartRequest({ targetVersion: 16 })).toThrow(DryRunRequestError);
  });

  it('enforces target version maximum length', () => {
    const tooLongVersion = '1'.repeat(33);

    expect(() => parseDryRunStartRequest({ targetVersion: tooLongVersion })).toThrow(
      /at most 32 characters/i,
    );
  });

  it('rejects dry run when target matches source version', async () => {
    vi.mocked(mockedProvider.getServerDetails).mockResolvedValueOnce({
      id: '/subscriptions/sub-1/resourceGroups/rg-1/providers/Microsoft.DBforPostgreSQL/flexibleServers/source-db',
      name: 'source-db',
      state: 'Ready',
      version: '16',
    });

    await expect(
      startDryRun(
        '/subscriptions/sub-1/resourceGroups/rg-1/providers/Microsoft.DBforPostgreSQL/flexibleServers/source-db',
        { targetVersion: '16' },
      ),
    ).rejects.toMatchObject({ statusCode: 409 });
  });

  it('runs workflow to succeeded and builds report', async () => {
    vi.useFakeTimers();

    const sourceResourceId =
      '/subscriptions/sub-1/resourceGroups/rg-1/providers/Microsoft.DBforPostgreSQL/flexibleServers/source-db';
    const dryRunResourceId =
      '/subscriptions/sub-1/resourceGroups/rg-1/providers/Microsoft.DBforPostgreSQL/flexibleServers/orcasdryrun-copy';

    vi.mocked(mockedProvider.getServerDetails)
      // 1. startDryRun validation — source
      .mockResolvedValueOnce({
        id: sourceResourceId,
        name: 'source-db',
        state: 'Ready',
        version: '15',
      })
      // 2. restore polling — dry-run ready
      .mockResolvedValueOnce({
        id: dryRunResourceId,
        name: 'orcasdryrun-copy',
        state: 'Ready',
        version: '15',
      })
      // 3. source version capture
      .mockResolvedValueOnce({
        id: sourceResourceId,
        name: 'source-db',
        state: 'Ready',
        version: '15',
      })
      // 4. upgrade completion poll (CLI already finished upgrade)
      .mockResolvedValueOnce({
        id: dryRunResourceId,
        name: 'orcasdryrun-copy',
        state: 'Ready',
        version: '16',
      });

    const started = await startDryRun(sourceResourceId, { targetVersion: '16' });
    await vi.runAllTimersAsync();
    const finalJob = getDryRunJob(started.id);

    expect(finalJob.status).toBe('succeeded');
    expect(finalJob.report?.dryRunServerId).toBe(dryRunResourceId);
    expect(finalJob.report?.finalVersion).toBe('16');
    expect(finalJob.progress.some((entry) => entry.status === 'restoring')).toBe(true);
    expect(finalJob.progress.some((entry) => entry.status === 'upgrading')).toBe(true);
    expect(runUpgradeReadinessChecksMock).toHaveBeenCalledTimes(1);
  });

  it('marks job as failed when restore/upgrade path errors', async () => {
    vi.useFakeTimers();

    const sourceResourceId =
      '/subscriptions/sub-1/resourceGroups/rg-1/providers/Microsoft.DBforPostgreSQL/flexibleServers/source-db';

    vi.mocked(mockedProvider.getServerDetails).mockResolvedValue({
      id: sourceResourceId,
      name: 'source-db',
      state: 'Ready',
      version: '15',
    });
    vi.mocked(mockedProvider.restoreServer).mockRejectedValueOnce(new Error('restore boom'));

    const started = await startDryRun(sourceResourceId, { targetVersion: '16' });
    await vi.runAllTimersAsync();
    const finalJob = getDryRunJob(started.id);

    expect(finalJob.status).toBe('failed');
    expect(finalJob.error).toContain('restore boom');
  });

  it('marks job as failed when upgrade does not complete before timeout', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-03-29T10:00:00.000Z'));

    const sourceResourceId =
      '/subscriptions/sub-1/resourceGroups/rg-1/providers/Microsoft.DBforPostgreSQL/flexibleServers/source-db';
    const dryRunResourceId =
      '/subscriptions/sub-1/resourceGroups/rg-1/providers/Microsoft.DBforPostgreSQL/flexibleServers/orcasdryrun-copy';

    vi.mocked(mockedProvider.getServerDetails)
      .mockResolvedValueOnce({
        id: sourceResourceId,
        name: 'source-db',
        state: 'Ready',
        version: '15',
      })
      .mockResolvedValueOnce({
        id: dryRunResourceId,
        name: 'orcasdryrun-copy',
        state: 'Ready',
        version: '15',
      })
      .mockImplementation(async () => ({
        id: dryRunResourceId,
        name: 'orcasdryrun-copy',
        state: 'Updating',
        version: '15',
      }));

    const started = await startDryRun(sourceResourceId, { targetVersion: '16' });
    // Advance past stabilization delay (90s) + upgrade timeout (90min) + one poll interval
    await vi.advanceTimersByTimeAsync(90_000 + 90 * 60 * 1000 + 15 * 1000);

    const finalJob = getDryRunJob(started.id);
    expect(finalJob.status).toBe('failed');
    expect(finalJob.error).toContain('Timed out waiting for dry-run server to finish upgrade');
    expect(finalJob.progress.some((entry) => entry.status === 'upgrading')).toBe(true);
  });

  it('marks job as failed when dry-run server enters terminal failure state', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-03-29T10:00:00.000Z'));

    const sourceResourceId =
      '/subscriptions/sub-1/resourceGroups/rg-1/providers/Microsoft.DBforPostgreSQL/flexibleServers/source-db';
    const dryRunResourceId =
      '/subscriptions/sub-1/resourceGroups/rg-1/providers/Microsoft.DBforPostgreSQL/flexibleServers/orcasdryrun-copy';

    vi.mocked(mockedProvider.getServerDetails)
      // 1. startDryRun validation
      .mockResolvedValueOnce({
        id: sourceResourceId,
        name: 'source-db',
        state: 'Ready',
        version: '15',
      })
      // 2. restore polling — ready
      .mockResolvedValueOnce({
        id: dryRunResourceId,
        name: 'orcasdryrun-copy',
        state: 'Ready',
        version: '15',
      })
      // 3. source version capture
      .mockResolvedValueOnce({
        id: sourceResourceId,
        name: 'source-db',
        state: 'Ready',
        version: '15',
      })
      // 4. upgrade poll — terminal failure
      .mockResolvedValueOnce({
        id: dryRunResourceId,
        name: 'orcasdryrun-copy',
        state: 'Failed',
        version: '15',
      });

    const started = await startDryRun(sourceResourceId, { targetVersion: '16' });
    await vi.runAllTimersAsync();
    const finalJob = getDryRunJob(started.id);

    expect(finalJob.status).toBe('failed');
    expect(finalJob.error).toContain('terminal failure state "Failed"');
  });

  it('keeps workflow successful when readiness summary computation fails', async () => {
    vi.useFakeTimers();

    const sourceResourceId =
      '/subscriptions/sub-1/resourceGroups/rg-1/providers/Microsoft.DBforPostgreSQL/flexibleServers/source-db';
    const dryRunResourceId =
      '/subscriptions/sub-1/resourceGroups/rg-1/providers/Microsoft.DBforPostgreSQL/flexibleServers/orcasdryrun-copy';

    runUpgradeReadinessChecksMock.mockRejectedValueOnce(new Error('readiness unavailable'));

    vi.mocked(mockedProvider.getServerDetails)
      // 1. startDryRun validation
      .mockResolvedValueOnce({
        id: sourceResourceId,
        name: 'source-db',
        state: 'Ready',
        version: '15',
      })
      // 2. restore polling — ready
      .mockResolvedValueOnce({
        id: dryRunResourceId,
        name: 'orcasdryrun-copy',
        state: 'Ready',
        version: '15',
      })
      // 3. source version capture
      .mockResolvedValueOnce({
        id: sourceResourceId,
        name: 'source-db',
        state: 'Ready',
        version: '15',
      })
      // 4. upgrade completion poll (CLI already finished)
      .mockResolvedValueOnce({
        id: dryRunResourceId,
        name: 'orcasdryrun-copy',
        state: 'Ready',
        version: '16',
      });

    const started = await startDryRun(sourceResourceId, { targetVersion: '16' });
    await vi.runAllTimersAsync();
    const finalJob = getDryRunJob(started.id);

    expect(finalJob.status).toBe('succeeded');
    expect(finalJob.report?.readiness).toBeUndefined();
    expect(finalJob.report?.readinessError).toContain('readiness unavailable');
  });

  it('deletes dry-run instance only when fully created', async () => {
    vi.useFakeTimers();

    const sourceResourceId =
      '/subscriptions/sub-1/resourceGroups/rg-1/providers/Microsoft.DBforPostgreSQL/flexibleServers/source-db';
    const dryRunResourceId =
      '/subscriptions/sub-1/resourceGroups/rg-1/providers/Microsoft.DBforPostgreSQL/flexibleServers/orcasdryrun-copy';

    vi.mocked(mockedProvider.getServerDetails)
      .mockResolvedValueOnce({
        id: sourceResourceId,
        name: 'source-db',
        state: 'Ready',
        version: '15',
      })
      .mockResolvedValueOnce({
        id: dryRunResourceId,
        name: 'orcasdryrun-copy',
        state: 'Ready',
        version: '15',
      })
      .mockResolvedValueOnce({
        id: sourceResourceId,
        name: 'source-db',
        state: 'Ready',
        version: '15',
      })
      .mockResolvedValueOnce({
        id: dryRunResourceId,
        name: 'orcasdryrun-copy',
        state: 'Ready',
        version: '16',
      });

    const started = await startDryRun(sourceResourceId, { targetVersion: '16' });
    await vi.runAllTimersAsync();
    const deleted = await deleteDryRunInstance(started.id);

    expect(deleted.status).toBe('deleted');
    expect(mockedProvider.deleteServer).toHaveBeenCalledWith(
      'sub-1',
      'rg-1',
      deleted.dryRunServerName,
    );
  });

  it('rejects delete when dry-run server is not fully created', async () => {
    const sourceResourceId =
      '/subscriptions/sub-1/resourceGroups/rg-1/providers/Microsoft.DBforPostgreSQL/flexibleServers/source-db';

    const started = await startDryRun(sourceResourceId, { targetVersion: '16' });

    await expect(deleteDryRunInstance(started.id)).rejects.toMatchObject({
      statusCode: 409,
      message: 'Dry-run server has not been fully created yet and cannot be deleted.',
    });
  });

  it('rejects duplicate delete requests for the same job', async () => {
    vi.useFakeTimers();

    const sourceResourceId =
      '/subscriptions/sub-1/resourceGroups/rg-1/providers/Microsoft.DBforPostgreSQL/flexibleServers/source-db';
    const dryRunResourceId =
      '/subscriptions/sub-1/resourceGroups/rg-1/providers/Microsoft.DBforPostgreSQL/flexibleServers/orcasdryrun-copy';

    vi.mocked(mockedProvider.getServerDetails)
      .mockResolvedValueOnce({
        id: sourceResourceId,
        name: 'source-db',
        state: 'Ready',
        version: '15',
      })
      .mockResolvedValueOnce({
        id: dryRunResourceId,
        name: 'orcasdryrun-copy',
        state: 'Ready',
        version: '15',
      })
      .mockResolvedValueOnce({
        id: sourceResourceId,
        name: 'source-db',
        state: 'Ready',
        version: '15',
      })
      .mockResolvedValueOnce({
        id: dryRunResourceId,
        name: 'orcasdryrun-copy',
        state: 'Ready',
        version: '16',
      });

    const started = await startDryRun(sourceResourceId, { targetVersion: '16' });
    await vi.runAllTimersAsync();

    await deleteDryRunInstance(started.id);
    await expect(deleteDryRunInstance(started.id)).rejects.toMatchObject({
      statusCode: 409,
      message: 'Dry-run instance is already deleted.',
    });
  });

  it('lists jobs scoped by source server', async () => {
    const sourceResourceId =
      '/subscriptions/sub-1/resourceGroups/rg-1/providers/Microsoft.DBforPostgreSQL/flexibleServers/source-db';

    await startDryRun(sourceResourceId, { targetVersion: '16' });
    const scoped = listDryRunJobsForServer(sourceResourceId);
    expect(scoped.length).toBeGreaterThan(0);
    expect(scoped.every((job) => job.sourceServerId === sourceResourceId)).toBe(true);
  });
});
