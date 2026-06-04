import { describe, expect, it } from 'vitest';
import { computeUpgradeOverallStatus } from '@/lib/azure/upgrade-readiness-status';

describe('computeUpgradeOverallStatus', () => {
  it('returns ready when no checks are present', () => {
    const status = computeUpgradeOverallStatus([]);

    expect(status).toBe('ready');
  });

  it('returns blocked when there is at least one blocking fail', () => {
    const status = computeUpgradeOverallStatus([
      { status: 'pass', blocking: false },
      { status: 'fail', blocking: true },
      { status: 'warning', blocking: false },
    ]);

    expect(status).toBe('blocked');
  });

  it('returns warnings when there are warnings and no blocking fail', () => {
    const status = computeUpgradeOverallStatus([
      { status: 'pass', blocking: false },
      { status: 'fail', blocking: false },
      { status: 'warning', blocking: false },
      { status: 'info', blocking: false },
    ]);

    expect(status).toBe('warnings');
  });

  it('returns ready when there are no warnings or blocking failures', () => {
    const status = computeUpgradeOverallStatus([
      { status: 'pass', blocking: false },
      { status: 'info', blocking: false },
      { status: 'fail', blocking: false },
    ]);

    expect(status).toBe('ready');
  });
});
