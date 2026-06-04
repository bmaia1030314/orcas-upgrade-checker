import { NextRequest, NextResponse } from 'next/server';
import https from 'node:https';
import { gunzipSync } from 'node:zlib';
import { parseResourceId } from '@/lib/azure/utils';
import { getUpgradeLogConfig, setUpgradeLogConfig, listUpgradeLogs } from '@/lib/azure/upgrade-logs';
import { authorizeSubscriptionPermission, toAuthorizationResponse } from '@/lib/auth/authorization';
import { isHttpsUrl } from '@/lib/security/remote-url';
import { readJsonFromStreamWithLimit, InvalidRequestError } from '@/lib/security/request-limits';
import {
  NO_STORE_CACHE_HEADERS,
  apiErrorResponse,
  toAzureApiErrorResponse,
} from '@/lib/api/azure-route-errors';
import type { UpgradeLogFile, UpgradeLogConfig, ApiResponse } from '@/types/azure';

interface LogsPayload {
  config: UpgradeLogConfig;
  logs: UpgradeLogFile[];
}

const MAX_CONFIG_REQUEST_BYTES = 32 * 1024; // 32 KB

const NOISY_EVENT_TYPES = ['pii_internal_pg_log', 'private_pg_log'];

function isNoisyLogLine(line: string): boolean {
  if (!line.trim()) return false;
  // Filter errorLevel LOG entries (any JSON format / escaping)
  if (line.includes('errorLevel') && /["\\]errorLevel["\\]\s*:\s*["\\]LOG["\\]/.test(line)) {
    return true;
  }
  // Filter noisy Azure internal event types
  for (const eventType of NOISY_EVENT_TYPES) {
    if (line.includes(eventType)) return true;
  }
  return false;
}

/**
 * GET /api/servers/[serverId]/upgrade-logs
 *
 * Without ?logName: returns log config + list of log files.
 * With ?logName=xxx: returns a fresh SAS download URL for that specific file.
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ serverId: string }> }
) {
  try {
    const { serverId } = await params;
    const resourceId = decodeURIComponent(serverId);
    const { subscriptionId } = parseResourceId(resourceId);

    const authorization = await authorizeSubscriptionPermission(subscriptionId, 'canRead');
    const authorizationResponse = toAuthorizationResponse(authorization);
    if (authorizationResponse) {
      return authorizationResponse;
    }

    const logName = request.nextUrl.searchParams.get('logName')?.trim();

    if (logName) {
      // Single file: proxy download, decompress, return text
      const logs = await listUpgradeLogs(resourceId);
      const logFile = logs.find((l) => l.name === logName);

      if (!logFile?.url) {
        return apiErrorResponse(`Log file '${logName}' not found`, 404);
      }

      if (!isHttpsUrl(logFile.url)) {
        return apiErrorResponse('Log file URL is invalid or unsupported.', 502);
      }

      // Download via Node.js https module (fetch hangs in Next.js runtime)
      const raw = await new Promise<Buffer>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('Log download timed out')), 30_000);
        https.get(logFile.url, (res) => {
          if (res.statusCode && (res.statusCode < 200 || res.statusCode >= 300)) {
            clearTimeout(timer);
            reject(new Error(`Blob download failed: HTTP ${res.statusCode}`));
            res.resume();
            return;
          }
          const chunks: Buffer[] = [];
          res.on('data', (c: Buffer) => chunks.push(c));
          res.on('end', () => { clearTimeout(timer); resolve(Buffer.concat(chunks)); });
          res.on('error', (e) => { clearTimeout(timer); reject(e); });
        }).on('error', (e) => { clearTimeout(timer); reject(e); });
      });

      // Extract tar.gz or return raw text
      let text: string;
      if (logName.endsWith('.tar.gz') || logName.endsWith('.tgz')) {
        const tarData = gunzipSync(raw);
        const parts: string[] = [];
        let offset = 0;
        while (offset + 512 <= tarData.length) {
          const header = tarData.slice(offset, offset + 512);
          if (header.every((b) => b === 0)) break;
          const name = header.slice(0, 100).toString('utf-8').replace(/\0/g, '').trim();
          const sizeStr = header.slice(124, 136).toString('utf-8').replace(/\0/g, '').trim();
          const size = parseInt(sizeStr, 8) || 0;
          offset += 512;
          if (size > 0 && name) {
            const content = tarData.slice(offset, offset + size).toString('utf-8');
            const filtered = content
              .split('\n')
              .filter((line) => !isNoisyLogLine(line))
              .join('\n');
            parts.push(`=== ${name} ===\n${filtered}`);
          }
          offset += Math.ceil(size / 512) * 512;
        }
        text = parts.join('\n\n') || '(empty archive)';
      } else {
        text = raw.toString('utf-8')
          .split('\n')
          .filter((line) => !isNoisyLogLine(line))
          .join('\n');
      }

      return new Response(text, {
        headers: { 'Content-Type': 'text/plain', ...NO_STORE_CACHE_HEADERS },
      });
    }

    // Full listing
    const [config, logs] = await Promise.all([
      getUpgradeLogConfig(resourceId),
      listUpgradeLogs(resourceId),
    ]);

    return NextResponse.json(
      { data: { config, logs } } satisfies ApiResponse<LogsPayload>,
      { headers: NO_STORE_CACHE_HEADERS },
    );
  } catch (err) {
    console.error('GET /api/servers/[serverId]/upgrade-logs error:', err);
    return toAzureApiErrorResponse(err, 'Failed to get upgrade logs');
  }
}

/** PATCH /api/servers/[serverId]/upgrade-logs — Update log config. */
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ serverId: string }> }
) {
  try {
    const { serverId } = await params;
    const resourceId = decodeURIComponent(serverId);
    const { subscriptionId } = parseResourceId(resourceId);

    const authorization = await authorizeSubscriptionPermission(subscriptionId, 'canModifyParameters');
    const authorizationResponse = toAuthorizationResponse(authorization);
    if (authorizationResponse) {
      return authorizationResponse;
    }

    const body = await readJsonFromStreamWithLimit<{
      downloadEnabled?: boolean;
      retentionDays?: number;
    }>(request.body, MAX_CONFIG_REQUEST_BYTES);

    if (body.downloadEnabled === undefined && body.retentionDays === undefined) {
      return apiErrorResponse('Provide at least one of downloadEnabled or retentionDays', 400);
    }

    const updated = await setUpgradeLogConfig(resourceId, body);

    return NextResponse.json(
      { data: updated } satisfies ApiResponse<UpgradeLogConfig>,
      { headers: NO_STORE_CACHE_HEADERS },
    );
  } catch (err) {
    console.error('PATCH /api/servers/[serverId]/upgrade-logs error:', err);

    if (err instanceof InvalidRequestError) {
      return apiErrorResponse(err.message, 400);
    }
    return toAzureApiErrorResponse(err, 'Failed to update upgrade log config');
  }
}
