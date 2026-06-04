import { NextResponse } from 'next/server';

interface AnalyzeLogsRequest {
  endpoint: string;
  apiKey: string;
  deploymentName: string;
  logContent: string;
  serverVersion?: string;
}

interface ChatMessage {
  role: 'system' | 'user';
  content: string;
}

interface AzureOpenAIResponse {
  choices?: Array<{
    message?: {
      content?: string;
    };
  }>;
  error?: {
    message?: string;
    code?: string;
  };
}

const MAX_LOG_CHARS = 8000;

function buildSystemPrompt(serverVersion?: string): string {
  const versionInfo = serverVersion ? ` The server is running PostgreSQL ${serverVersion}.` : '';

  return `You are a PostgreSQL database upgrade expert specializing in Azure Database for PostgreSQL Flexible Server.${versionInfo}

Analyze the following pg_upgrade log content (errors, warnings, and failures) and provide:
1. **Root Cause**: What caused each error or warning
2. **Impact**: How this affects the upgrade process
3. **Resolution**: Step-by-step instructions to fix each issue
4. **Prevention**: How to avoid this in future upgrades

Be concise and actionable. Use markdown formatting. If the log shows a successful upgrade, confirm that and note any warnings worth reviewing.`;
}

function validateEndpoint(endpoint: string): boolean {
  try {
    const url = new URL(endpoint);
    return url.protocol === 'https:' && url.hostname.length > 0;
  } catch {
    return false;
  }
}

function truncateLogContent(content: string): string {
  if (content.length <= MAX_LOG_CHARS) {
    return content;
  }
  return content.slice(0, MAX_LOG_CHARS) + '\n\n[... log truncated for analysis ...]';
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as AnalyzeLogsRequest;
    const { endpoint, apiKey, deploymentName, logContent, serverVersion } = body;

    if (!endpoint || !apiKey || !deploymentName || !logContent) {
      return NextResponse.json(
        { error: 'Missing required fields: endpoint, apiKey, deploymentName, logContent' },
        { status: 400 },
      );
    }

    if (!validateEndpoint(endpoint)) {
      return NextResponse.json(
        { error: 'Invalid endpoint URL. Must be a valid HTTPS URL (e.g. https://myinstance.openai.azure.com)' },
        { status: 400 },
      );
    }

    const normalizedEndpoint = endpoint.replace(/\/+$/, '');
    const apiUrl = `${normalizedEndpoint}/openai/deployments/${encodeURIComponent(deploymentName)}/chat/completions?api-version=2024-08-01-preview`;

    const messages: ChatMessage[] = [
      { role: 'system', content: buildSystemPrompt(serverVersion) },
      { role: 'user', content: `Analyze these upgrade log entries:\n\n${truncateLogContent(logContent)}` },
    ];

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 60_000);

    try {
      const response = await fetch(apiUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'api-key': apiKey,
        },
        body: JSON.stringify({
          messages,
          max_completion_tokens: 2000,
          temperature: 0.3,
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        const errorBody = (await response.json().catch(() => ({}))) as AzureOpenAIResponse;
        const errorMessage = errorBody.error?.message ?? `Azure OpenAI returned ${response.status}`;

        if (response.status === 401) {
          return NextResponse.json({ error: 'Invalid API key. Please check your Azure OpenAI credentials.' }, { status: 401 });
        }
        if (response.status === 404) {
          return NextResponse.json({ error: 'Deployment not found. Please verify your deployment name and endpoint.' }, { status: 404 });
        }
        if (response.status === 429) {
          return NextResponse.json({ error: 'Rate limit exceeded. Please wait a moment and try again.' }, { status: 429 });
        }

        return NextResponse.json({ error: errorMessage }, { status: response.status });
      }

      const data = (await response.json()) as AzureOpenAIResponse;
      const analysis = data.choices?.[0]?.message?.content;

      if (!analysis) {
        return NextResponse.json({ error: 'No analysis returned from Azure OpenAI' }, { status: 502 });
      }

      return NextResponse.json({ data: { analysis } });
    } finally {
      clearTimeout(timeoutId);
    }
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return NextResponse.json({ error: 'Request timed out. Azure OpenAI took too long to respond.' }, { status: 504 });
    }

    const message = err instanceof Error ? err.message : 'An unexpected error occurred';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
