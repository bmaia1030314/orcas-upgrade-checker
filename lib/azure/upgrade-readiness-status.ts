import type { UpgradeCheck, UpgradeReadinessReport } from '@/types/azure';

type CheckStatusInput = Pick<UpgradeCheck, 'status' | 'blocking'>;

export function computeUpgradeOverallStatus(
  checks: CheckStatusInput[],
): UpgradeReadinessReport['overallStatus'] {
  if (checks.some((check) => check.blocking && check.status === 'fail')) {
    return 'blocked';
  }

  if (checks.some((check) => check.status === 'warning')) {
    return 'warnings';
  }

  return 'ready';
}
