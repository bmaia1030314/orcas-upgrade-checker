import { describe, expect, it } from 'vitest';
import {
  countCompletedRunbookSteps,
  createInitialRunbookProgress,
  toggleRunbookStep,
} from '@/lib/upgrade/runbook-progress';
import type { UpgradeRunbook } from '@/types/azure';

const runbookFixture: UpgradeRunbook = {
  serverId: '/subscriptions/sub/resourceGroups/rg/providers/Microsoft.DBforPostgreSQL/flexibleServers/test',
  serverName: 'test',
  databaseType: 'postgresql',
  currentVersion: '15',
  targetVersion: '17',
  generatedAt: new Date().toISOString(),
  overallStatus: 'warnings',
  blockers: [],
  warnings: [],
  steps: [
    {
      id: 'step-a',
      order: 1,
      category: 'precheck',
      priority: 'required',
      title: 'Step A',
      description: 'First step',
    },
    {
      id: 'step-b',
      order: 2,
      category: 'execution',
      priority: 'recommended',
      title: 'Step B',
      description: 'Second step',
    },
  ],
};

describe('runbook-progress helpers', () => {
  it('initializes all runbook steps as pending', () => {
    const progress = createInitialRunbookProgress(runbookFixture);
    expect(progress).toEqual({
      'step-a': false,
      'step-b': false,
    });
  });

  it('toggles step completion and supports rollback to pending', () => {
    const initial = createInitialRunbookProgress(runbookFixture);
    const completed = toggleRunbookStep(initial, 'step-a');
    const rolledBack = toggleRunbookStep(completed, 'step-a');

    expect(completed['step-a']).toBe(true);
    expect(rolledBack['step-a']).toBe(false);
  });

  it('counts completed steps correctly', () => {
    const progress = {
      'step-a': true,
      'step-b': false,
    };
    expect(countCompletedRunbookSteps(progress)).toBe(1);
  });
});
