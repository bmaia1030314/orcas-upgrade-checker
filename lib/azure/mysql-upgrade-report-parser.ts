/**
 * MySQL Shell `util.checkForServerUpgrade()` output parser.
 *
 * Handles both JSON output (--outputFormat=JSON) and plain text output.
 * Converts the MySQL Shell report into a structured MySQLUpgradeReport.
 */

import type { MySQLUpgradeReport, MySQLUpgradeReportCheck } from '@/types/azure';
import { getErrorMessage, getRecordValue, isRecord } from './type-guards';

// ---------------------------------------------------------------------------
// JSON format parser
// ---------------------------------------------------------------------------

function parseJsonReport(data: Record<string, unknown>): MySQLUpgradeReport {
  const parseErrors: string[] = [];

  const serverVersion = String(data.serverVersion ?? '');
  const targetVersion = String(data.targetVersion ?? '');
  const errorCount = Number(data.errorCount ?? 0);
  const warningCount = Number(data.warningCount ?? 0);
  const noticeCount = Number(data.noticeCount ?? 0);

  const checks: MySQLUpgradeReportCheck[] = [];
  const rawChecks = Array.isArray(data.checksPerformed) ? data.checksPerformed : [];

  for (const raw of rawChecks) {
    if (!isRecord(raw)) {
      parseErrors.push('Failed to parse check \'unknown\': check payload is not an object');
      continue;
    }

    try {
      const problemsValue = getRecordValue(raw, 'detectedProblems');
      const problems = Array.isArray(problemsValue) ? problemsValue : [];

      checks.push({
        id: String(getRecordValue(raw, 'id') ?? ''),
        title: String(getRecordValue(raw, 'title') ?? ''),
        status: normalizeStatus(String(getRecordValue(raw, 'status') ?? 'OK')),
        description: String(getRecordValue(raw, 'description') ?? ''),
        detectedProblems: problems.map((problem) => {
          const problemRecord = isRecord(problem) ? problem : {};
          return {
            level: String(getRecordValue(problemRecord, 'level') ?? ''),
            dbObject: String(getRecordValue(problemRecord, 'dbObject') ?? ''),
            description: String(getRecordValue(problemRecord, 'description') ?? ''),
          };
        }),
      });

      // Correct status if detectedProblems contains errors/warnings but status says OK
      const lastCheck = checks[checks.length - 1];
      if (lastCheck.status === 'OK' && lastCheck.detectedProblems.length > 0) {
        const hasError = lastCheck.detectedProblems.some((p) => p.level.toUpperCase() === 'ERROR');
        const hasWarning = lastCheck.detectedProblems.some((p) => p.level.toUpperCase() === 'WARNING');
        if (hasError) {
          lastCheck.status = 'ERROR';
        } else if (hasWarning) {
          lastCheck.status = 'WARNING';
        }
      }
    } catch (e: unknown) {
      parseErrors.push(`Failed to parse check '${String(getRecordValue(raw, 'id') ?? 'unknown')}': ${getErrorMessage(e)}`);
    }
  }

  const rawManual = Array.isArray(data.manualChecks) ? data.manualChecks : [];
  const manualChecks = rawManual.map((manualCheck) => {
    const record = isRecord(manualCheck) ? manualCheck : {};
    return {
      id: String(getRecordValue(record, 'id') ?? ''),
      title: String(getRecordValue(record, 'title') ?? ''),
      description: String(getRecordValue(record, 'description') ?? ''),
    };
  });

  return {
    serverVersion,
    targetVersion,
    errorCount,
    warningCount,
    noticeCount,
    checks,
    manualChecks,
    ...(parseErrors.length > 0 ? { parseErrors } : {}),
  };
}

// ---------------------------------------------------------------------------
// Plain text format parser
// ---------------------------------------------------------------------------

function parseTextReport(content: string): MySQLUpgradeReport {
  const parseErrors: string[] = [];
  const lines = content.split(/\r?\n/);

  // Extract version info from header lines
  let serverVersion = '';
  let targetVersion = '';
  let errorCount = 0;
  let warningCount = 0;
  let noticeCount = 0;

  for (const line of lines) {
    const versionMatch = line.match(/MySQL\s+([\d.]+)\s+.*?(?:to|for)\s+(?:version\s+)?([\d.]+)/i);
    if (versionMatch) {
      serverVersion = serverVersion || versionMatch[1];
      targetVersion = targetVersion || versionMatch[2];
    }

    const serverVersionMatch = line.match(/server\s+version:\s*([\d.]+)/i);
    if (serverVersionMatch) serverVersion = serverVersionMatch[1];

    const targetVersionMatch = line.match(/target\s+version:\s*([\d.]+)/i);
    if (targetVersionMatch) targetVersion = targetVersionMatch[1];

    const errMatch = line.match(/(\d+)\s+error/i);
    if (errMatch) errorCount = parseInt(errMatch[1], 10);

    const warnMatch = line.match(/(\d+)\s+warning/i);
    if (warnMatch) warningCount = parseInt(warnMatch[1], 10);

    const noticeMatch = line.match(/(\d+)\s+notice/i);
    if (noticeMatch) noticeCount = parseInt(noticeMatch[1], 10);
  }

  // Parse individual check sections
  const checks: MySQLUpgradeReportCheck[] = [];
  let currentCheck: Partial<MySQLUpgradeReportCheck> | null = null;
  let currentProblems: MySQLUpgradeReportCheck['detectedProblems'] = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    // Detect check headers: lines starting with a number followed by a ")"
    // e.g., "1) Usage of old temporal type"
    const checkHeader = line.match(/^\s*\d+\)\s+(.+)/);
    if (checkHeader) {
      // Save previous check
      if (currentCheck?.title) {
        checks.push({
          id: slugify(currentCheck.title),
          title: currentCheck.title,
          status: currentCheck.status ?? 'OK',
          description: currentCheck.description ?? '',
          detectedProblems: currentProblems,
        });
      }
      currentCheck = { title: checkHeader[1].trim(), status: 'OK', description: '' };
      currentProblems = [];
      continue;
    }

    if (!currentCheck) continue;

    // Detect status lines
    if (/^\s*-\s*Status:\s*/i.test(line)) {
      const statusStr = line.replace(/^\s*-\s*Status:\s*/i, '').trim();
      currentCheck.status = normalizeStatus(statusStr);
      continue;
    }

    // Detect problem lines (indented with "-" or "warning:" / "error:")
    const problemMatch = line.match(/^\s+(?:-\s+)?(warning|error|notice):\s*(.*)/i);
    if (problemMatch) {
      currentProblems.push({
        level: problemMatch[1],
        dbObject: '',
        description: problemMatch[2].trim(),
      });
      continue;
    }

    // Detect "dbObject - description" patterns
    const objProblem = line.match(/^\s{4,}(\S+\.\S+)\s*[-–]\s*(.*)/);
    if (objProblem) {
      currentProblems.push({
        level: currentCheck.status === 'ERROR' ? 'Error' : 'Warning',
        dbObject: objProblem[1],
        description: objProblem[2].trim(),
      });
      continue;
    }

    // Accumulate description text
    if (line.trim() && !line.match(/^[=\-]{3,}$/)) {
      if (currentCheck.description) currentCheck.description += ' ';
      currentCheck.description = (currentCheck.description ?? '') + line.trim();
    }
  }

  // Push last check
  if (currentCheck?.title) {
    checks.push({
      id: slugify(currentCheck.title),
      title: currentCheck.title,
      status: currentCheck.status ?? 'OK',
      description: currentCheck.description ?? '',
      detectedProblems: currentProblems,
    });
  }

  if (checks.length === 0 && content.trim().length > 0) {
    parseErrors.push('No individual checks could be parsed from the text output');
  }

  // Parse manual checks section
  const manualChecks: { id: string; title: string; description: string }[] = [];
  const manualIdx = content.indexOf('Manual checks');
  if (manualIdx >= 0) {
    const manualSection = content.substring(manualIdx);
    const manualLines = manualSection.split(/\r?\n/);
    let currentManual: { title: string; description: string } | null = null;

    for (const mLine of manualLines) {
      const manualHeader = mLine.match(/^\s*\d+\)\s+(.+)/);
      if (manualHeader) {
        if (currentManual) {
          manualChecks.push({
            id: slugify(currentManual.title),
            title: currentManual.title,
            description: currentManual.description.trim(),
          });
        }
        currentManual = { title: manualHeader[1].trim(), description: '' };
        continue;
      }
      if (currentManual && mLine.trim()) {
        currentManual.description += (currentManual.description ? ' ' : '') + mLine.trim();
      }
    }
    if (currentManual) {
      manualChecks.push({
        id: slugify(currentManual.title),
        title: currentManual.title,
        description: currentManual.description.trim(),
      });
    }
  }

  return {
    serverVersion,
    targetVersion,
    errorCount,
    warningCount,
    noticeCount,
    checks,
    manualChecks,
    ...(parseErrors.length > 0 ? { parseErrors } : {}),
  };
}

// ---------------------------------------------------------------------------
// Utilities
// ---------------------------------------------------------------------------

function normalizeStatus(raw: string): MySQLUpgradeReportCheck['status'] {
  const upper = raw.toUpperCase().trim();
  if (upper === 'OK' || upper === 'PASS') return 'OK';
  if (upper === 'WARNING' || upper === 'WARN') return 'WARNING';
  if (upper === 'ERROR' || upper === 'FAIL') return 'ERROR';
  if (upper === 'NOTICE' || upper === 'INFO') return 'NOTICE';
  return 'OK';
}

function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

// ---------------------------------------------------------------------------
// Main entry point
// ---------------------------------------------------------------------------

/**
 * Parses MySQL Shell `util.checkForServerUpgrade()` output.
 * Accepts both JSON (--outputFormat=JSON) and plain text formats.
 */
export function parseMySQLUpgradeReport(content: string): MySQLUpgradeReport {
  // Handle UTF-16 encoded content (null bytes between characters, common from MySQL Shell on Windows)
  const cleaned = content.replace(/\0/g, '');
  const trimmed = cleaned.trim();

  // Strip any leading non-JSON content (e.g. MySQL Shell prompts like "Save password for...? {")
  const jsonStart = trimmed.search(/\{\s*[\r\n]/);
  const effectiveContent = jsonStart > 0 ? trimmed.substring(jsonStart) : trimmed;

  // Try JSON parse first
  if (effectiveContent.startsWith('{')) {
    try {
      const data = JSON.parse(effectiveContent);
      return parseJsonReport(data);
    } catch {
      // JSON may be malformed — try to repair common issues and retry
      try {
        // Fix missing opening braces in arrays: }, "id": → }, {"id":
        const repaired = effectiveContent.replace(
          /\}\s*,\s*"id"\s*:/g,
          '}, {"id":',
        );
        const data = JSON.parse(repaired);
        return parseJsonReport(data);
      } catch {
        // Fall through to text parser if JSON is still invalid
      }
    }
  }

  return parseTextReport(cleaned);
}
