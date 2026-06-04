import { describe, expect, it } from 'vitest';
import {
  compareVersionValues,
  getMySqlUpgradeTargets,
  getPostgreSqlUpgradeTargets,
} from '@/lib/azure/upgrade-target-versions';

describe('upgrade-target-versions', () => {
  it('compares dotted version values consistently', () => {
    expect(compareVersionValues('8.0.34', '8.0.21')).toBeGreaterThan(0);
    expect(compareVersionValues('8.0.21', '8.0.21')).toBe(0);
    expect(compareVersionValues('8.0', '8.0.0')).toBe(0);
    expect(compareVersionValues('8.x', '8.0')).toBe(0);
    expect(compareVersionValues('7.9.9', '8.0.0')).toBeLessThan(0);
  });

  it('returns only newer PostgreSQL major targets', () => {
    expect(getPostgreSqlUpgradeTargets('15', ['14', '15', '16', '17'])).toEqual(['16', '17']);
    expect(getPostgreSqlUpgradeTargets(undefined, ['14', '15'])).toEqual(['14', '15']);
  });

  it('returns only newer MySQL targets respecting upgrade path', () => {
    // Within same family + next major only (no skipping)
    expect(getMySqlUpgradeTargets('8.0.21', ['8.0.21', '8.0.44', '8.4.7', '9.5.0'])).toEqual([
      '8.0.44',
      '8.4.7',
    ]);
    // 5.7 can only go to 8.0.x (not 8.4 or 9.x)
    expect(getMySqlUpgradeTargets('5.7', ['8.0.44', '8.4.7', '9.5.0'])).toEqual(['8.0.44']);
    // 8.4 can go to 9.x
    expect(getMySqlUpgradeTargets('8.4.7', ['8.0.44', '8.4.7', '9.5.0'])).toEqual(['9.5.0']);
    // No version = show all
    expect(getMySqlUpgradeTargets(undefined, ['8.0.44'])).toEqual(['8.0.44']);
  });
});
