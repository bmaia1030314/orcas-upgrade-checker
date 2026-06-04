import { getProviderForResourceId } from '@/lib/azure/providers/registry';
import { parseResourceId } from '@/lib/azure/utils';
import { runUpgradeReadinessChecks } from '@/lib/azure/upgrade-readiness';
import { runMySQLUpgradeChecks } from '@/lib/azure/mysql-upgrade-readiness';
import { setUpgradeLogConfig } from '@/lib/azure/upgrade-logs';
import type {
  DryRunJob,
  DryRunProgressEvent,
  DryRunReport,
  DryRunStartRequest,
  DryRunStatus,
} from '@/types/azure';

const POLL_INTERVAL_MS = 15_000;
const RESTORE_TIMEOUT_MS = 45 * 60 * 1000;
const UPGRADE_TIMEOUT_MS = 90 * 60 * 1000;
const POST_RESTORE_STABILIZATION_MS = 90_000;
const UPGRADE_RETRY_DELAY_MS = 30_000;
const UPGRADE_MAX_RETRIES = 10;
const DRY_RUN_PREFIX = 'orcasdryrun';
const MAX_TARGET_VERSION_LENGTH = 32;
const dryRunJobs = new Map<string, DryRunJob>();

function nowIso(): string {
  return new Date().toISOString();
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function shortRandomSuffix(length = 6): string {
  return Math.random().toString(36).slice(2, 2 + length);
}

function makeJobId(): string {
  return `dryrun-${Date.now()}-${shortRandomSuffix(8)}`;
}

function normalizeState(value: unknown): string {
  return typeof value === 'string' && value.trim() ? value.trim() : 'Unknown';
}

function isReadyState(state: string): boolean {
  const normalized = state.toLowerCase();
  return normalized === 'ready' || normalized === 'available';
}

function isTerminalFailureState(state: string): boolean {
  const normalized = state.toLowerCase();
  return normalized === 'failed' || normalized === 'dropping' || normalized === 'disabled';
}

function isNotFoundError(error: unknown): boolean {
  if (!(error instanceof Error)) {
    return false;
  }
  const msg = error.message.toLowerCase();
  return (
    msg.includes('was not found') ||
    msg.includes('not found') ||
    msg.includes('resourcenotfound') ||
    msg.includes('404')
  );
}

function isServerBusyError(error: unknown): boolean {
  if (!(error instanceof Error)) {
    return false;
  }
  const msg = error.message.toLowerCase();
  return (
    msg.includes('serverisbusy') ||
    msg.includes('server is busy') ||
    msg.includes('busy processing another operation') ||
    msg.includes('try again later')
  );
}

function appendProgress(job: DryRunJob, status: DryRunStatus, message: string): void {
  const event: DryRunProgressEvent = {
    timestamp: nowIso(),
    status,
    message,
  };
  job.status = status;
  job.updatedAt = event.timestamp;
  job.progress.push(event);
}

function safeVersion(value: unknown): string | undefined {
  if (typeof value !== 'string') {
    return undefined;
  }
  const normalized = value.trim();
  return normalized.length > 0 ? normalized : undefined;
}

function versionSatisfiesTarget(actual: string, target: string): boolean {
  // Exact match
  if (actual === target) {
    return true;
  }

  // Prefix match: target "15" matches "15.8", target "8.4.0" matches "8.4.0.1"
  if (actual.startsWith(`${target}.`) || actual.startsWith(`${target}-`)) {
    return true;
  }

  // Major version match for PostgreSQL-style versions:
  // target "15" should match "15", target "8.4.0" should match "8.4"
  const targetMajor = Number.parseInt(target, 10);
  const actualMajor = Number.parseInt(actual, 10);
  if (
    !Number.isNaN(targetMajor) &&
    !Number.isNaN(actualMajor) &&
    targetMajor === actualMajor &&
    targetMajor > 0
  ) {
    // For single-segment targets (e.g. "15"), major match is enough
    if (!target.includes('.')) {
      return true;
    }
  }

  return false;
}

function createDryRunServerName(sourceServerName: string): string {
  const base = sourceServerName
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');
  const suffix = `${Date.now().toString(36)}${shortRandomSuffix(4)}`.slice(0, 10);
  const candidate = `${DRY_RUN_PREFIX}-${base}-${suffix}`;
  return candidate.slice(0, 63).replace(/-+$/g, '');
}

function setJobFailure(job: DryRunJob, message: string): void {
  appendProgress(job, 'failed', message);
  job.error = message;
  job.completedAt = nowIso();
  if (job.report) {
    job.report.totalDurationMs = Math.max(
      0,
      new Date(job.completedAt).getTime() - new Date(job.createdAt).getTime(),
    );
  }
}

export class DryRunRequestError extends Error {
  readonly statusCode: number;

  constructor(message: string, statusCode = 400) {
    super(message);
    this.name = 'DryRunRequestError';
    this.statusCode = statusCode;
  }
}

function validateStartRequest(body: unknown): DryRunStartRequest {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new DryRunRequestError('Request body must be a JSON object with a targetVersion field.', 400);
  }

  const { targetVersion } = body as { targetVersion?: unknown };
  if (typeof targetVersion !== 'string') {
    throw new DryRunRequestError('Field "targetVersion" must be a string.', 400);
  }

  const normalizedTarget = targetVersion.trim();
  if (!normalizedTarget) {
    throw new DryRunRequestError('Field "targetVersion" is required.', 400);
  }

  if (normalizedTarget.length > MAX_TARGET_VERSION_LENGTH) {
    throw new DryRunRequestError(
      `Field "targetVersion" must be at most ${MAX_TARGET_VERSION_LENGTH} characters.`,
      400,
    );
  }

  return { targetVersion: normalizedTarget };
}

function ensureJobExists(jobId: string): DryRunJob {
  const job = dryRunJobs.get(jobId);
  if (!job) {
    throw new DryRunRequestError(`Dry run job "${jobId}" was not found.`, 404);
  }
  return job;
}

export function parseDryRunStartRequest(body: unknown): DryRunStartRequest {
  return validateStartRequest(body);
}

export function listDryRunJobsForServer(sourceServerId: string): DryRunJob[] {
  return Array.from(dryRunJobs.values()).filter((job) => job.sourceServerId === sourceServerId);
}

export function getDryRunJob(jobId: string): DryRunJob {
  return ensureJobExists(jobId);
}

async function waitForServerReady(
  job: DryRunJob,
  timeoutMs: number,
  phase: 'restore' | 'upgrade',
): Promise<Record<string, unknown>> {
  const { subscriptionId, resourceGroup } = job;
  if (!job.dryRunServerName) {
    throw new Error('Dry-run server name is not available.');
  }

  const provider = getProviderForResourceId(job.sourceServerId);
  const startedAt = Date.now();

  while (Date.now() - startedAt < timeoutMs) {
    let details: Record<string, unknown>;
    try {
      details = await provider.getServerDetails(subscriptionId, resourceGroup, job.dryRunServerName);
    } catch (pollError) {
      // Server may not be visible in ARM yet during early provisioning
      if (isNotFoundError(pollError)) {
        appendProgress(
          job,
          phase === 'restore' ? 'restoring' : 'upgrading',
          'Dry-run server is still being provisioned (not yet visible in ARM). Waiting...',
        );
        await sleep(POLL_INTERVAL_MS);
        continue;
      }
      throw pollError;
    }

    const state = normalizeState(details.state);
    const version = safeVersion(details.version);

    if (isTerminalFailureState(state)) {
      throw new Error(
        `Dry-run server entered terminal failure state "${state}" during ${phase}.`,
      );
    }

    if (isReadyState(state)) {
      if (phase === 'upgrade') {
        if (version && versionSatisfiesTarget(version, job.targetVersion)) {
          return details;
        }
        // Server is Ready but version doesn't match target — if version changed
        // from source, upgrade likely completed with a different version format
        const sourceVersion = job.report?.sourceVersion;
        if (version && sourceVersion && version !== sourceVersion) {
          appendProgress(
            job,
            'upgrading',
            `Server is Ready with version ${version} (target was ${job.targetVersion}). Accepting as upgrade complete.`,
          );
          return details;
        }
      } else {
        return details;
      }
    }

    appendProgress(
      job,
      phase === 'restore' ? 'restoring' : 'upgrading',
      `Dry-run server is ${state}${version ? ` (version ${version})` : ''}. Waiting...`,
    );
    await sleep(POLL_INTERVAL_MS);
  }

  throw new Error(
    `Timed out waiting for dry-run server to finish ${phase} after ${Math.round(
      timeoutMs / 60000,
    )} minutes.`,
  );
}

async function buildReadinessSummary(job: DryRunJob) {
  if (!job.dryRunServerId) {
    return undefined;
  }

  const report =
    job.databaseType === 'mysql'
      ? await runMySQLUpgradeChecks(job.dryRunServerId, job.targetVersion)
      : await runUpgradeReadinessChecks(job.dryRunServerId, job.targetVersion);

  return {
    overallStatus: report.overallStatus,
    summary: report.summary,
    blockerCount: report.checks.filter((check) => check.blocking && check.status === 'fail').length,
    warningCount: report.checks.filter((check) => check.status === 'warning').length,
    checks: report.checks,
  };
}

async function runDryRunWorkflow(jobId: string): Promise<void> {
  const job = ensureJobExists(jobId);
  const sourceInfo = parseResourceId(job.sourceServerId);
  const provider = getProviderForResourceId(job.sourceServerId);
  const report: DryRunReport = {
    sourceServerId: job.sourceServerId,
    sourceServerName: sourceInfo.serverName,
    databaseType: sourceInfo.databaseType,
    dryRunServerId: '',
    dryRunServerName: job.dryRunServerName ?? '',
    targetVersion: job.targetVersion,
  };
  job.report = report;

  try {
    appendProgress(job, 'restoring', 'Starting point-in-time restore for dry-run server.');
    report.restoreStartedAt = nowIso();

    const restoreResult = await provider.restoreServer({
      subscriptionId: sourceInfo.subscriptionId,
      sourceServerId: job.sourceServerId,
      targetResourceGroup: sourceInfo.resourceGroup,
      targetServerName: job.dryRunServerName ?? createDryRunServerName(sourceInfo.serverName),
      restorePointInTime: nowIso(),
    });
    job.restoreOperationId = restoreResult.operationId;

    const restoreReadyDetails = await waitForServerReady(job, RESTORE_TIMEOUT_MS, 'restore');
    const dryRunServerId = (restoreReadyDetails.id as string | undefined) ?? '';
    if (!dryRunServerId) {
      throw new Error('Restore completed but no dry-run server resource ID was returned.');
    }

    job.dryRunServerId = dryRunServerId;
    report.dryRunServerId = dryRunServerId;
    report.dryRunServerName = job.dryRunServerName ?? '';
    report.sourceVersion = safeVersion((await provider.getServerDetails(
      sourceInfo.subscriptionId,
      sourceInfo.resourceGroup,
      sourceInfo.serverName,
    )).version);
    report.restoreCompletedAt = nowIso();
    appendProgress(job, 'restore_ready', 'Point-in-time restore completed. Dry-run server is ready.');

    // Enable upgrade logs on the dry-run copy so we capture the upgrade output
    if (job.dryRunServerId && job.databaseType === 'postgresql') {
      try {
        appendProgress(job, 'restore_ready', 'Enabling upgrade logs on dry-run server...');
        await setUpgradeLogConfig(job.dryRunServerId, { downloadEnabled: true });
        appendProgress(job, 'restore_ready', 'Upgrade logs enabled.');
      } catch (logError) {
        const logMsg = logError instanceof Error ? logError.message : 'Unknown error';
        appendProgress(job, 'restore_ready', `Could not enable upgrade logs: ${logMsg}. Continuing anyway.`);
      }
    }

    // Wait for post-restore stabilization — Azure may still be finalizing internally
    appendProgress(
      job,
      'restore_ready',
      `Waiting ${Math.round(POST_RESTORE_STABILIZATION_MS / 1000)}s for server to stabilize before upgrade...`,
    );
    await sleep(POST_RESTORE_STABILIZATION_MS);

    appendProgress(job, 'upgrading', `Starting major version upgrade to ${job.targetVersion}.`);
    report.upgradeStartedAt = nowIso();

    // Retry on ServerIsBusy (transient stabilization issues after restore)
    let upgradeStarted = false;
    for (let attempt = 1; attempt <= UPGRADE_MAX_RETRIES; attempt++) {
      try {
        await provider.upgradeServerMajorVersion(
          sourceInfo.subscriptionId,
          sourceInfo.resourceGroup,
          job.dryRunServerName!,
          job.targetVersion,
        );
        upgradeStarted = true;
        break;
      } catch (upgradeError) {
        if (isServerBusyError(upgradeError) && attempt < UPGRADE_MAX_RETRIES) {
          appendProgress(
            job,
            'upgrading',
            `Server is busy (attempt ${attempt}/${UPGRADE_MAX_RETRIES}). Retrying in ${Math.round(UPGRADE_RETRY_DELAY_MS / 1000)}s...`,
          );
          await sleep(UPGRADE_RETRY_DELAY_MS);
          continue;
        }
        throw upgradeError;
      }
    }

    if (!upgradeStarted) {
      throw new Error(
        `Failed to start upgrade after ${UPGRADE_MAX_RETRIES} attempts — server remained busy.`,
      );
    }

    appendProgress(job, 'upgrading', 'Upgrade command completed. Verifying final state...');

    const upgradedDetails = await waitForServerReady(job, UPGRADE_TIMEOUT_MS, 'upgrade');
    report.upgradeCompletedAt = nowIso();
    report.finalState = normalizeState(upgradedDetails.state);
    report.finalVersion = safeVersion(upgradedDetails.version) ?? job.targetVersion;

    try {
      report.readiness = await buildReadinessSummary(job);
    } catch (readinessError) {
      report.readinessError =
        readinessError instanceof Error ? readinessError.message : 'Failed to compute readiness summary.';
    }

    report.totalDurationMs = Math.max(
      0,
      new Date(report.upgradeCompletedAt).getTime() - new Date(job.createdAt).getTime(),
    );
    appendProgress(job, 'succeeded', 'Dry run finished successfully. Report is ready.');
    job.completedAt = nowIso();
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'Dry run workflow failed due to an unknown error.';
    setJobFailure(job, message);
  }
}

export async function startDryRun(sourceServerId: string, request: DryRunStartRequest): Promise<DryRunJob> {
  const sourceInfo = parseResourceId(sourceServerId);
  const provider = getProviderForResourceId(sourceServerId);
  const sourceDetails = await provider.getServerDetails(
    sourceInfo.subscriptionId,
    sourceInfo.resourceGroup,
    sourceInfo.serverName,
  );
  const currentVersion = safeVersion(sourceDetails.version);
  if (currentVersion && currentVersion === request.targetVersion) {
    throw new DryRunRequestError(
      `Target version ${request.targetVersion} matches the current server version.`,
      409,
    );
  }

  const serverName = createDryRunServerName(sourceInfo.serverName);
  const createdAt = nowIso();
  const job: DryRunJob = {
    id: makeJobId(),
    sourceServerId,
    sourceServerName: sourceInfo.serverName,
    subscriptionId: sourceInfo.subscriptionId,
    resourceGroup: sourceInfo.resourceGroup,
    databaseType: sourceInfo.databaseType,
    targetVersion: request.targetVersion,
    status: 'queued',
    createdAt,
    updatedAt: createdAt,
    dryRunServerName: serverName,
    progress: [
      {
        timestamp: createdAt,
        status: 'queued',
        message: 'Dry run queued. Provisioning restored copy soon.',
      },
    ],
  };

  dryRunJobs.set(job.id, job);
  void runDryRunWorkflow(job.id);
  return job;
}

export async function deleteDryRunInstance(jobId: string): Promise<DryRunJob> {
  const job = ensureJobExists(jobId);
  if (!job.dryRunServerName || !job.dryRunServerId) {
    throw new DryRunRequestError(
      'Dry-run server has not been fully created yet and cannot be deleted.',
      409,
    );
  }

  if (job.status === 'deleting') {
    throw new DryRunRequestError('Dry-run instance deletion is already in progress.', 409);
  }

  if (job.status === 'deleted') {
    throw new DryRunRequestError('Dry-run instance is already deleted.', 409);
  }

  appendProgress(job, 'deleting', `Deleting dry-run server "${job.dryRunServerName}".`);
  const provider = getProviderForResourceId(job.sourceServerId);
  await provider.deleteServer(job.subscriptionId, job.resourceGroup, job.dryRunServerName);
  appendProgress(job, 'deleted', 'Dry-run server deleted successfully.');
  job.completedAt = nowIso();
  if (job.report) {
    job.report.totalDurationMs = Math.max(
      0,
      new Date(job.completedAt).getTime() - new Date(job.createdAt).getTime(),
    );
  }
  return job;
}
