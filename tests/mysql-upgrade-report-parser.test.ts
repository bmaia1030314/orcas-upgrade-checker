import { describe, expect, it } from 'vitest';
import { parseMySQLUpgradeReport } from '@/lib/azure/mysql-upgrade-report-parser';

describe('parseMySQLUpgradeReport', () => {
  it('normalizes JSON check statuses', () => {
    const report = parseMySQLUpgradeReport(
      JSON.stringify({
        serverVersion: '8.0.34',
        targetVersion: '8.4.0',
        errorCount: 0,
        warningCount: 1,
        noticeCount: 0,
        checksPerformed: [
          {
            id: 'c-1',
            title: 'Legacy auth plugin usage',
            status: 'WARN',
            description: 'Some users still use mysql_native_password',
            detectedProblems: [
              {
                level: 'Warning',
                dbObject: 'mysql.user',
                description: 'mysql_native_password found',
              },
            ],
          },
        ],
        manualChecks: [],
      }),
    );

    expect(report.checks).toHaveLength(1);
    expect(report.checks[0].status).toBe('WARNING');
  });

  it('falls back to text parser and preserves ERROR status', () => {
    const content = [
      'MySQL 8.0.34 check for version 8.4.0',
      '1 error, 0 warnings, 0 notices',
      '',
      '1) Legacy temporal type columns',
      '- Status: ERROR',
      'Some tables still use old temporal types.',
      '    db1.table1 - Found old temporal columns',
    ].join('\n');

    const report = parseMySQLUpgradeReport(content);

    expect(report.checks).toHaveLength(1);
    expect(report.checks[0].status).toBe('ERROR');
  });
});
