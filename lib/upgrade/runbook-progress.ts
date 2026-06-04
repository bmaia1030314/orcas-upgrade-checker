import type { UpgradeRunbook } from '@/types/azure';

export type RunbookProgressState = Record<string, boolean>;

export function createInitialRunbookProgress(
  runbook: UpgradeRunbook | undefined,
): RunbookProgressState {
  if (!runbook) {
    return {};
  }

  return Object.fromEntries(runbook.steps.map((step) => [step.id, false]));
}

export function toggleRunbookStep(
  progress: RunbookProgressState,
  stepId: string,
): RunbookProgressState {
  if (!(stepId in progress)) {
    return progress;
  }

  return {
    ...progress,
    [stepId]: !progress[stepId],
  };
}

export function countCompletedRunbookSteps(progress: RunbookProgressState): number {
  return Object.values(progress).filter(Boolean).length;
}
