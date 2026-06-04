'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Card, CardContent } from '@/components/ui/card';
import {
  useLogFileContent,
  useUpdateLogConfig,
  useUpgradeLogs,
} from '@/lib/hooks/use-upgrade-readiness';
import { useAiConfig, useAnalyzeLogs, type AiConfig } from '@/lib/hooks/use-ai-analysis';
import type { UpgradeLogConfig, UpgradeLogFile } from '@/types/azure';
import { cx, getErrorMessage, UPGRADE_FOCUS_RING_CLASS } from './upgrade-utils';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  Eye,
  FileText,
  Info,
  Loader2,
  Save,
  Search,
  Settings,
  Sparkles,
  ToggleLeft,
  ToggleRight,
  X,
  XCircle,
  type LucideIcon,
} from 'lucide-react';

interface UpgradeLogsSectionProps {
  serverId: string;
  serverVersion?: string;
}

interface LogAnalysisLine {
  num: number;
  text: string;
}

interface LogAnalysisItem {
  id: string;
  icon: LucideIcon;
  color: string;
  bg: string;
  message: string;
  lines: LogAnalysisLine[];
}

const LOG_FILTER_PLACEHOLDER = 'Filter log files...';
const LOG_DIALOG_TITLE_ID = 'upgrade-log-dialog-title';
const LOG_FILES_TABLE_ID = 'upgrade-logs-table';

function copyTextWithFallback(text: string) {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    return navigator.clipboard.writeText(text).catch(() => {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
    });
  }

  const textarea = document.createElement('textarea');
  textarea.value = text;
  document.body.appendChild(textarea);
  textarea.select();
  document.execCommand('copy');
  document.body.removeChild(textarea);
  return Promise.resolve();
}

function buildCopilotPrompt(errorLines: LogAnalysisLine[], serverVersion?: string) {
  const errorText = errorLines.map((line) => line.text).join('\n');
  const versionInfo = serverVersion ? ` (PostgreSQL ${serverVersion})` : '';

  return `I'm managing an Azure Database for PostgreSQL Flexible Server${versionInfo}. I found the following error(s) in the server logs during a major version upgrade. Please explain what caused this and how to fix it:\n\n${errorText}`;
}

function analyzeLogContent(content: string) {
  const lines = content.split('\n');
  let errorCount = 0;
  let warningCount = 0;
  let hasFailure = false;
  let hasSuccess = false;
  const errorLines: LogAnalysisLine[] = [];
  const warningLines: LogAnalysisLine[] = [];
  const failureLines: LogAnalysisLine[] = [];

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    const upper = line.toUpperCase();
    const lineInfo = { num: index + 1, text: line };

    if (upper.includes('ERROR')) {
      errorCount += 1;
      errorLines.push(lineInfo);
    }

    if (upper.includes('WARNING')) {
      warningCount += 1;
      warningLines.push(lineInfo);
    }

    if (upper.includes('COULD NOT') || upper.includes('FAILED')) {
      hasFailure = true;
      failureLines.push(lineInfo);
    }

    if (upper.includes('COMPLETED') || upper.includes('SUCCESSFULLY')) {
      hasSuccess = true;
    }
  }

  const items: LogAnalysisItem[] = [];

  if (errorCount > 0) {
    items.push({
      id: 'errors',
      icon: XCircle,
      color: 'text-[#b42318]',
      bg: 'bg-[#fbe9e7] border-[#f5c2c7]',
      message: `Errors detected in upgrade log (${errorCount} occurrence${errorCount > 1 ? 's' : ''})`,
      lines: errorLines,
    });
  }

  if (hasFailure) {
    items.push({
      id: 'failures',
      icon: XCircle,
      color: 'text-[#b42318]',
      bg: 'bg-[#fbe9e7] border-[#f5c2c7]',
      message: 'Potential failures detected',
      lines: failureLines,
    });
  }

  if (warningCount > 0) {
    items.push({
      id: 'warnings',
      icon: AlertTriangle,
      color: 'text-[#8a6a18]',
      bg: 'bg-[#ABBF7E]/18 border-[#ABBF7E]/45',
      message: `Warnings found — review recommended (${warningCount} occurrence${warningCount > 1 ? 's' : ''})`,
      lines: warningLines,
    });
  }

  if (hasSuccess) {
    items.push({
      id: 'success',
      icon: CheckCircle2,
      color: 'text-[#58732F]',
      bg: 'bg-[#86A641]/10 border-[#86A641]/35',
      message: 'Upgrade operation completed successfully',
      lines: [],
    });
  }

  if (items.length === 0) {
    items.push({
      id: 'info',
      icon: Info,
      color: 'text-[#3a8abf]',
      bg: 'bg-[#72C1F2]/12 border-[#72C1F2]/35',
      message: 'No notable patterns detected',
      lines: [],
    });
  }

  return { items, lines };
}

function sortAndFilterLogs({
  logs,
  filterText,
  showAllLogs,
}: {
  logs: UpgradeLogFile[] | undefined;
  filterText: string;
  showAllLogs: boolean;
}) {
  if (!logs) {
    return [];
  }

  let filtered = logs;

  if (!showAllLogs) {
    filtered = filtered.filter((log) => log.name.toLowerCase().includes('pg_upgrade'));
  }

  if (filterText) {
    const normalizedFilter = filterText.toLowerCase();
    filtered = filtered.filter((log) => log.name.toLowerCase().includes(normalizedFilter));
  }

  return [...filtered].sort(
    (a, b) => new Date(b.lastModifiedTime).getTime() - new Date(a.lastModifiedTime).getTime(),
  );
}

function AiConfigPanel({
  config,
  onSave,
  onClear,
  isCollapsed,
  onToggleCollapse,
}: {
  config: AiConfig | null;
  onSave: (config: AiConfig) => void;
  onClear: () => void;
  isCollapsed: boolean;
  onToggleCollapse: () => void;
}) {
  const [endpoint, setEndpoint] = useState(config?.endpoint ?? '');
  const [apiKey, setApiKey] = useState(config?.apiKey ?? '');
  const [deploymentName, setDeploymentName] = useState(config?.deploymentName ?? '');

  const canSave = endpoint.trim() !== '' && apiKey.trim() !== '' && deploymentName.trim() !== '';

  const handleSave = () => {
    if (canSave) {
      onSave({ endpoint: endpoint.trim(), apiKey: apiKey.trim(), deploymentName: deploymentName.trim() });
    }
  };

  return (
    <div className="rounded-lg border border-[#72C1F2]/35 bg-[#72C1F2]/6">
      <button
        type="button"
        onClick={onToggleCollapse}
        className={cx(
          'flex w-full items-center justify-between px-3 py-2 text-xs font-medium text-[#3a8abf] transition-colors hover:bg-[#72C1F2]/10',
          UPGRADE_FOCUS_RING_CLASS,
        )}
      >
        <span className="flex items-center gap-1.5">
          <Settings className="h-3.5 w-3.5" aria-hidden="true" />
          Azure OpenAI Settings
          {config && <span className="text-[#58732F]">✓ Configured</span>}
        </span>
        {isCollapsed ? (
          <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
        ) : (
          <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
        )}
      </button>

      {!isCollapsed && (
        <div className="space-y-3 border-t border-[#72C1F2]/20 px-3 py-3">
          <div>
            <label htmlFor="ai-endpoint" className="mb-1 block text-xs font-medium text-[#5e7a65]">
              Endpoint
            </label>
            <input
              id="ai-endpoint"
              type="url"
              placeholder="https://myinstance.openai.azure.com"
              value={endpoint}
              onChange={(e) => setEndpoint(e.target.value)}
              className={cx(
                'w-full rounded-lg border border-[#b8d5b0] bg-[#f8fcfe] px-2.5 py-1.5 text-xs text-[#1a2e1f] placeholder-[#7d9686] focus:border-[#72C1F2] focus:outline-none focus:ring-1 focus:ring-[#72C1F2]',
                UPGRADE_FOCUS_RING_CLASS,
              )}
            />
          </div>
          <div>
            <label htmlFor="ai-apikey" className="mb-1 block text-xs font-medium text-[#5e7a65]">
              API Key
            </label>
            <input
              id="ai-apikey"
              type="password"
              placeholder="Enter your Azure OpenAI API key"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              className={cx(
                'w-full rounded-lg border border-[#b8d5b0] bg-[#f8fcfe] px-2.5 py-1.5 text-xs text-[#1a2e1f] placeholder-[#7d9686] focus:border-[#72C1F2] focus:outline-none focus:ring-1 focus:ring-[#72C1F2]',
                UPGRADE_FOCUS_RING_CLASS,
              )}
            />
          </div>
          <div>
            <label htmlFor="ai-deployment" className="mb-1 block text-xs font-medium text-[#5e7a65]">
              Deployment Name
            </label>
            <input
              id="ai-deployment"
              type="text"
              placeholder="gpt-4o"
              value={deploymentName}
              onChange={(e) => setDeploymentName(e.target.value)}
              className={cx(
                'w-full rounded-lg border border-[#b8d5b0] bg-[#f8fcfe] px-2.5 py-1.5 text-xs text-[#1a2e1f] placeholder-[#7d9686] focus:border-[#72C1F2] focus:outline-none focus:ring-1 focus:ring-[#72C1F2]',
                UPGRADE_FOCUS_RING_CLASS,
              )}
            />
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={handleSave}
              disabled={!canSave}
              className={cx(
                'inline-flex items-center gap-1 rounded-lg bg-[#72C1F2] px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[#5ab0e8] disabled:opacity-50',
                UPGRADE_FOCUS_RING_CLASS,
              )}
            >
              <Save className="h-3 w-3" aria-hidden="true" />
              Save
            </button>
            {config && (
              <button
                type="button"
                onClick={onClear}
                className={cx(
                  'rounded-lg px-3 py-1.5 text-xs text-[#5e7a65] transition-colors hover:text-[#b42318]',
                  UPGRADE_FOCUS_RING_CLASS,
                )}
              >
                Clear
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function AiAnalysisResult({
  analysis,
  error,
  isLoading,
  onReset,
}: {
  analysis: string | null;
  error: string | null;
  isLoading: boolean;
  onReset: () => void;
}) {
  if (isLoading) {
    return (
      <div className="flex items-center gap-2 rounded-lg border border-[#72C1F2]/35 bg-[#72C1F2]/8 p-3">
        <Loader2 className="h-4 w-4 animate-spin text-[#3a8abf]" aria-hidden="true" />
        <span className="text-xs text-[#3a8abf]">Analyzing logs with Azure OpenAI...</span>
      </div>
    );
  }

  if (error) {
    return (
      <div className="space-y-2 rounded-lg border border-[#f5c2c7] bg-[#fef2f2] p-3">
        <div className="flex items-start gap-2">
          <XCircle className="mt-0.5 h-4 w-4 flex-shrink-0 text-[#b42318]" aria-hidden="true" />
          <div>
            <p className="text-xs font-medium text-[#b42318]">AI Analysis Failed</p>
            <p className="mt-0.5 text-xs text-[#5e7a65]">{error}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={onReset}
          className={cx(
            'rounded-lg px-2 py-1 text-xs text-[#5e7a65] transition-colors hover:text-[#1a2e1f]',
            UPGRADE_FOCUS_RING_CLASS,
          )}
        >
          Dismiss
        </button>
      </div>
    );
  }

  if (!analysis) {
    return null;
  }

  return (
    <div className="space-y-2 rounded-lg border border-[#86A641]/35 bg-[#86A641]/8 p-3">
      <div className="flex items-center justify-between">
        <p className="flex items-center gap-1.5 text-xs font-medium text-[#58732F]">
          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
          AI Analysis
        </p>
        <button
          type="button"
          onClick={onReset}
          className={cx(
            'rounded-lg p-1 text-[#5e7a65] transition-colors hover:text-[#1a2e1f]',
            UPGRADE_FOCUS_RING_CLASS,
          )}
          aria-label="Dismiss AI analysis"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
      <div className="max-h-64 overflow-auto rounded-lg bg-white/60 p-3">
        <div className="prose-sm text-xs leading-relaxed text-[#2f4a35] whitespace-pre-wrap">
          {analysis}
        </div>
      </div>
    </div>
  );
}

function LogAnalysisPanel({
  content,
  serverVersion,
}: {
  content: string;
  serverVersion?: string;
}) {
  const [expandedItemId, setExpandedItemId] = useState<string | null>(null);
  const [copilotPromptItemId, setCopilotPromptItemId] = useState<string | null>(null);
  const [showAiConfig, setShowAiConfig] = useState(false);
  const { items } = useMemo(() => analyzeLogContent(content), [content]);
  const { config: aiConfig, saveConfig, clearConfig } = useAiConfig();
  const { analyze, isLoading: aiLoading, error: aiError, analysis, reset: resetAnalysis } = useAnalyzeLogs();

  const openCopilot = useCallback(
    async (itemId: string, lines: LogAnalysisLine[]) => {
      const prompt = buildCopilotPrompt(lines, serverVersion);
      await copyTextWithFallback(prompt);
      setCopilotPromptItemId(itemId);
    },
    [serverVersion],
  );

  const handleAnalyzeWithAi = useCallback(
    (lines: LogAnalysisLine[]) => {
      if (!aiConfig) {
        setShowAiConfig(true);
        return;
      }
      const logText = lines.map((l) => l.text).join('\n');
      void analyze({ config: aiConfig, logContent: logText, serverVersion });
    },
    [aiConfig, analyze, serverVersion],
  );

  // Collect all notable lines for the "Analyze all" button
  const allNotableLines = useMemo(
    () => items.flatMap((item) => item.lines),
    [items],
  );

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <p className="text-xs font-medium uppercase tracking-wider text-[#6f8775]">Log Analysis</p>
        {allNotableLines.length > 0 && (
          <button
            type="button"
            onClick={() => handleAnalyzeWithAi(allNotableLines)}
            disabled={aiLoading}
            className={cx(
              'inline-flex items-center gap-1.5 rounded-lg border border-[#86A641]/35 bg-[#86A641]/12 px-3 py-1 text-xs font-medium text-[#58732F] transition-colors hover:bg-[#86A641]/20 disabled:opacity-50',
              UPGRADE_FOCUS_RING_CLASS,
            )}
          >
            {aiLoading ? (
              <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
            ) : (
              <Sparkles className="h-3 w-3" aria-hidden="true" />
            )}
            Analyze with AI
          </button>
        )}
      </div>

      <AiConfigPanel
        config={aiConfig}
        onSave={(cfg) => {
          saveConfig(cfg);
          setShowAiConfig(false);
        }}
        onClear={clearConfig}
        isCollapsed={!showAiConfig && aiConfig !== null}
        onToggleCollapse={() => setShowAiConfig((prev) => !prev)}
      />

      <AiAnalysisResult
        analysis={analysis}
        error={aiError}
        isLoading={aiLoading}
        onReset={resetAnalysis}
      />

      {items.map((item) => {
        const Icon = item.icon;
        const hasLines = item.lines.length > 0;
        const isExpanded = expandedItemId === item.id;

        return (
          <div key={item.id}>
            <button
              type="button"
              onClick={() => {
                if (hasLines) {
                  setExpandedItemId((previous) => (previous === item.id ? null : item.id));
                }
              }}
              aria-expanded={hasLines ? isExpanded : undefined}
              aria-label={item.message}
              className={cx(
                'flex w-full items-center gap-2 rounded-lg border p-2.5 text-left transition-colors',
                item.bg,
                hasLines ? 'cursor-pointer hover:brightness-110' : 'cursor-default',
                hasLines && UPGRADE_FOCUS_RING_CLASS,
              )}
            >
              <Icon className={cx('h-4 w-4 flex-shrink-0', item.color)} aria-hidden="true" />
              <span className="flex-1 text-sm text-[#2f4a35]">{item.message}</span>
              {hasLines && (
                <span className="text-xs text-[#6f8775]" aria-hidden="true">
                  {isExpanded ? '▲ collapse' : '▼ show lines'}
                </span>
              )}
            </button>

            {isExpanded && hasLines && (
              <div className="mt-1 space-y-2">
                <div className="max-h-48 overflow-auto rounded-lg bg-[#f3f8fd] p-3">
                  <pre className="font-mono text-xs leading-relaxed">
                    {item.lines.map((line) => (
                      <div key={line.num} className="flex">
                        <span className="mr-3 inline-block w-10 select-none text-right text-[#7d9686]">
                          {line.num}
                        </span>
                        <span className="text-[#b42318]">{line.text}</span>
                      </div>
                    ))}
                  </pre>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      void openCopilot(item.id, item.lines);
                    }}
                    className={cx(
                      'inline-flex items-center gap-1.5 rounded-lg border border-[#72C1F2]/35 bg-[#72C1F2]/12 px-3 py-1.5 text-xs font-medium text-[#3a8abf] transition-colors hover:bg-[#5ab0e8]/20',
                      UPGRADE_FOCUS_RING_CLASS,
                    )}
                  >
                    <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                      <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 17.93c-3.95-.49-7-3.85-7-7.93 0-.62.08-1.21.21-1.79L9 15v1c0 1.1.9 2 2 2v1.93zm6.9-2.54c-.26-.81-1-1.39-1.9-1.39h-1v-3c0-.55-.45-1-1-1H8v-2h2c.55 0 1-.45 1-1V7h2c1.1 0 2-.9 2-2v-.41c2.93 1.19 5 4.06 5 7.41 0 2.08-.8 3.97-2.1 5.39z" />
                    </svg>
                    Ask Microsoft Copilot to explain
                  </button>

                  <button
                    type="button"
                    onClick={() => handleAnalyzeWithAi(item.lines)}
                    disabled={aiLoading}
                    className={cx(
                      'inline-flex items-center gap-1.5 rounded-lg border border-[#86A641]/35 bg-[#86A641]/12 px-3 py-1.5 text-xs font-medium text-[#58732F] transition-colors hover:bg-[#86A641]/20 disabled:opacity-50',
                      UPGRADE_FOCUS_RING_CLASS,
                    )}
                  >
                    {aiLoading ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    Analyze with AI
                  </button>
                </div>

                {copilotPromptItemId === item.id && (
                  <div className="space-y-2 rounded-lg border border-[#72C1F2]/35 bg-[#72C1F2]/8 p-3">
                    <p className="text-xs font-medium text-[#3a8abf]">✓ Prompt copied to clipboard!</p>
                    <p className="text-xs text-[#5e7a65]">
                      Paste it (Ctrl+V) in the Copilot chat box after clicking the button below.
                    </p>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          window.open('https://copilot.microsoft.com/', '_blank', 'noopener,noreferrer');
                          setCopilotPromptItemId(null);
                        }}
                        className={cx(
                          'inline-flex items-center gap-1.5 rounded-lg bg-[#72C1F2] px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[#5ab0e8]',
                          UPGRADE_FOCUS_RING_CLASS,
                        )}
                      >
                        Open Microsoft Copilot →
                      </button>
                      <button
                        type="button"
                        onClick={() => setCopilotPromptItemId(null)}
                        className={cx(
                          'rounded-lg px-3 py-1.5 text-xs text-[#5e7a65] transition-colors hover:text-[#1a2e1f]',
                          UPGRADE_FOCUS_RING_CLASS,
                        )}
                      >
                        Dismiss
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function LogViewerModal({
  serverId,
  logFile,
  onClose,
  serverVersion,
}: {
  serverId: string;
  logFile: UpgradeLogFile;
  onClose: () => void;
  serverVersion?: string;
}) {
  const { data: content, isLoading, error } = useLogFileContent(serverId, logFile.name);
  const numberedLines = useMemo(() => (content ? content.split('\n') : []), [content]);

  const handleDownload = useCallback(() => {
    if (!content) {
      return;
    }

    const blob = new Blob([content], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = logFile.name.endsWith('.txt') ? logFile.name : `${logFile.name}.txt`;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    URL.revokeObjectURL(url);
  }, [content, logFile.name]);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };

    document.addEventListener('keydown', onKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [onClose]);

  return createPortal(
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-[#1a2e1f]/20"
      onClick={onClose}
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={LOG_DIALOG_TITLE_ID}
        className="mx-4 flex w-full max-w-5xl flex-col rounded-xl border border-[#d4e8d0] bg-white shadow-2xl"
        style={{ maxHeight: '85vh' }}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#d4e8d0] px-6 py-4">
          <div className="flex items-center gap-3">
            <FileText className="h-5 w-5 text-[#3a8abf]" aria-hidden="true" />
            <h2 id={LOG_DIALOG_TITLE_ID} className="text-lg font-semibold text-[#1a2e1f]">
              {logFile.name}
            </h2>
            <span className="text-xs text-[#6f8775]">{logFile.sizeInKB} KB</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleDownload}
              disabled={!content}
              aria-label={`Download ${logFile.name}`}
              className={cx(
                'inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-sm text-[#2f4a35] transition-colors hover:bg-[#BBDDF2]/25 disabled:opacity-50',
                UPGRADE_FOCUS_RING_CLASS,
              )}
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Download
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close log viewer"
              className={cx(
                'rounded-lg p-1.5 text-[#5e7a65] transition-colors hover:bg-[#BBDDF2]/20 hover:text-[#1a2e1f]',
                UPGRADE_FOCUS_RING_CLASS,
              )}
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-auto">
          {isLoading ? (
            <div className="flex items-center justify-center py-16">
              <Loader2 className="h-6 w-6 animate-spin text-[#3a8abf]" aria-hidden="true" />
              <span className="ml-3 text-[#5e7a65]">Loading log content (this may take up to a minute)...</span>
            </div>
          ) : error ? (
            <div className="flex items-center justify-center px-6 py-16">
              <div className="text-center">
                <XCircle className="mx-auto h-8 w-8 text-[#b42318]" aria-hidden="true" />
                <p className="mt-2 font-medium text-[#b42318]">Failed to load log content</p>
                <p className="mt-1 max-w-md text-sm text-[#5e7a65]">
                  {getErrorMessage(error, 'The log file could not be fetched. It may have expired or the server may no longer exist.')}
                </p>
              </div>
            </div>
          ) : content ? (
            <>
              <div className="border-b border-[#d4e8d0] px-6 py-4">
                <LogAnalysisPanel content={content} serverVersion={serverVersion} />
              </div>
              <div className="overflow-auto bg-[#f8fcfe] p-4">
                <pre className="font-mono text-xs leading-relaxed">
                  {numberedLines.map((line, index) => (
                    <div key={`${index}-${line}`} className="flex">
                      <span className="mr-4 inline-block w-10 select-none text-right text-[#7d9686]">
                        {index + 1}
                      </span>
                      <span className="text-[#2f4a35]">{line}</span>
                    </div>
                  ))}
                </pre>
              </div>
            </>
          ) : (
            <div className="flex items-center justify-center py-16 text-[#6f8775]">No content available</div>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}

function UpgradeLogsHeader() {
  return (
    <div className="mb-5 flex items-center gap-3">
      <FileText className="h-5 w-5 text-[#3a8abf]" aria-hidden="true" />
      <h2 className="text-lg font-semibold text-[#1a2e1f]">Upgrade Logs</h2>
    </div>
  );
}

function UpgradeLogsLoadingState() {
  return (
    <div className="flex items-center justify-center gap-3 py-8" role="status" aria-live="polite">
      <Loader2 className="h-5 w-5 animate-spin text-[#3a8abf]" aria-hidden="true" />
      <span className="text-[#5e7a65]">Loading log configuration...</span>
    </div>
  );
}

function UpgradeLogsErrorState({ error }: { error: unknown }) {
  return (
    <div className="flex items-start gap-3 rounded-lg border border-[#f5c2c7] bg-[#fef2f2] p-4" role="alert">
      <XCircle className="mt-0.5 h-5 w-5 flex-shrink-0 text-[#b42318]" aria-hidden="true" />
      <div>
        <p className="font-medium text-[#b42318]">Failed to load logs</p>
        <p className="text-sm text-[#5e7a65]">{getErrorMessage(error, 'An error occurred.')}</p>
      </div>
    </div>
  );
}

function UpgradeLogsConfigPanel({
  config,
  isUpdating,
  displayRetention,
  retentionDirty,
  onToggle,
  onRetentionInputChange,
  onSaveRetention,
}: {
  config: UpgradeLogConfig;
  isUpdating: boolean;
  displayRetention: number;
  retentionDirty: boolean;
  onToggle: () => void;
  onRetentionInputChange: (value: number) => void;
  onSaveRetention: () => void;
}) {
  return (
    <div className="rounded-lg border border-[#d4e8d0] bg-white p-4">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onToggle}
            disabled={isUpdating}
            aria-pressed={config.downloadEnabled}
            aria-label={config.downloadEnabled ? 'Disable upgrade logs' : 'Enable upgrade logs'}
            className={cx('flex-shrink-0 transition-colors disabled:opacity-50', UPGRADE_FOCUS_RING_CLASS)}
          >
            {config.downloadEnabled ? (
              <ToggleRight className="h-8 w-8 text-[#58732F]" aria-hidden="true" />
            ) : (
              <ToggleLeft className="h-8 w-8 text-[#6f8775]" aria-hidden="true" />
            )}
          </button>

          <div>
            <div className="flex items-center gap-2">
              <span className="font-medium text-[#1a2e1f]">Enable Upgrade Logs</span>
              <span
                className={cx(
                  'inline-block h-2 w-2 rounded-full',
                  config.downloadEnabled ? 'bg-[#86A641]' : 'bg-[#7d9686]',
                )}
                aria-hidden="true"
              />
            </div>
            <p className="text-xs text-[#6f8775]">
              {config.downloadEnabled ? 'Log collection is active' : 'Log collection is disabled'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor="upgrade-log-retention" className="text-sm text-[#5e7a65]">
            Retention:
          </label>
          <input
            id="upgrade-log-retention"
            type="number"
            min={1}
            max={35}
            value={displayRetention}
            onChange={(event) => {
              const value = parseInt(event.target.value, 10);
              if (!Number.isNaN(value)) {
                onRetentionInputChange(Math.min(35, Math.max(1, value)));
              }
            }}
            className={cx(
              'w-16 rounded-lg border border-[#b8d5b0] bg-[#f8fcfe] px-2 py-1 text-center text-sm text-[#1a2e1f] focus:border-[#72C1F2] focus:outline-none focus:ring-1 focus:ring-[#72C1F2]',
              UPGRADE_FOCUS_RING_CLASS,
            )}
          />
          <span className="text-sm text-[#6f8775]">days</span>

          {retentionDirty && (
            <button
              type="button"
              onClick={onSaveRetention}
              disabled={isUpdating}
              className={cx(
                'inline-flex items-center gap-1 rounded-lg bg-[#72C1F2] px-3 py-1 text-xs font-medium text-white transition-colors hover:bg-[#5ab0e8] disabled:opacity-50',
                UPGRADE_FOCUS_RING_CLASS,
              )}
            >
              <Save className="h-3 w-3" aria-hidden="true" />
              Save
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function UpgradeLogsFilterControls({
  filterText,
  showAllLogs,
  onFilterChange,
  onToggleShowAll,
}: {
  filterText: string;
  showAllLogs: boolean;
  onFilterChange: (value: string) => void;
  onToggleShowAll: () => void;
}) {
  return (
    <div className="flex items-center gap-3">
      <div className="relative flex-1">
        <label htmlFor="upgrade-log-filter" className="sr-only">
          Filter log files
        </label>
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6f8775]" aria-hidden="true" />
        <input
          id="upgrade-log-filter"
          type="text"
          placeholder={LOG_FILTER_PLACEHOLDER}
          value={filterText}
          onChange={(event) => onFilterChange(event.target.value)}
          className={cx(
            'w-full rounded-lg border border-[#d4e8d0] bg-[#f8fcfe] py-2 pl-9 pr-3 text-sm text-[#1a2e1f] placeholder-[#7d9686] focus:border-[#72C1F2] focus:outline-none focus:ring-1 focus:ring-[#72C1F2]',
            UPGRADE_FOCUS_RING_CLASS,
          )}
        />
      </div>
      <button
        type="button"
        onClick={onToggleShowAll}
        aria-pressed={showAllLogs}
        aria-controls={LOG_FILES_TABLE_ID}
        className={cx(
          'whitespace-nowrap rounded-lg border px-3 py-2 text-xs font-medium transition-colors',
          UPGRADE_FOCUS_RING_CLASS,
          showAllLogs
            ? 'border-[#72C1F2]/40 bg-[#72C1F2]/12 text-[#3a8abf]'
            : 'border-[#d4e8d0] bg-[#f8fcfe] text-[#5e7a65] hover:text-[#1a2e1f]',
        )}
      >
        <span className="inline-flex items-center gap-2">
          {showAllLogs ? (
            <ToggleRight className="h-4 w-4" aria-hidden="true" />
          ) : (
            <ToggleLeft className="h-4 w-4" aria-hidden="true" />
          )}
          {showAllLogs ? 'All Logs' : 'Upgrade Only'}
        </span>
      </button>
    </div>
  );
}

function UpgradeLogsTable({
  logs,
  onViewLog,
}: {
  logs: UpgradeLogFile[];
  onViewLog: (log: UpgradeLogFile) => void;
}) {
  return (
    <div className="overflow-x-auto rounded-lg border border-[#d4e8d0]">
      <table id={LOG_FILES_TABLE_ID} className="w-full text-sm">
        <caption className="sr-only">Upgrade log files</caption>
        <thead>
          <tr className="border-b border-[#d4e8d0] bg-[#eef6ed]">
            <th className="px-4 py-3 text-left font-medium text-[#5e7a65]">Name</th>
            <th className="px-4 py-3 text-right font-medium text-[#5e7a65]">Size (KB)</th>
            <th className="px-4 py-3 text-left font-medium text-[#5e7a65]">Created</th>
            <th className="px-4 py-3 text-left font-medium text-[#5e7a65]">Last Modified</th>
            <th className="px-4 py-3 text-right font-medium text-[#5e7a65]">Actions</th>
          </tr>
        </thead>
        <tbody>
          {logs.map((log) => (
            <tr
              key={log.name}
              className="border-b border-[#d4e8d0] last:border-b-0 transition-colors hover:bg-[#BBDDF2]/15"
            >
              <td className="px-4 py-3">
                <div className="flex items-center gap-2">
                  <FileText className="h-4 w-4 flex-shrink-0 text-[#6f8775]" aria-hidden="true" />
                  <span className="font-mono text-xs text-[#1a2e1f]">{log.name}</span>
                </div>
              </td>
              <td className="px-4 py-3 text-right text-[#5e7a65]">{log.sizeInKB}</td>
              <td className="px-4 py-3 text-[#5e7a65]">{new Date(log.createdTime).toLocaleString()}</td>
              <td className="px-4 py-3 text-[#5e7a65]">{new Date(log.lastModifiedTime).toLocaleString()}</td>
              <td className="px-4 py-3 text-right">
                <button
                  type="button"
                  onClick={() => onViewLog(log)}
                  aria-label={`View log file ${log.name}`}
                  className={cx(
                    'inline-flex items-center gap-1.5 rounded-lg bg-[#BBDDF2]/25 px-3 py-1.5 text-xs font-medium text-[#2f4a35] transition-colors hover:bg-[#BBDDF2]/30 hover:text-[#1a2e1f]',
                    UPGRADE_FOCUS_RING_CLASS,
                  )}
                >
                  <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                  View
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function UpgradeLogsEmptyState({ filterText }: { filterText: string }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-lg border border-[#d4e8d0]/70 py-10 text-center">
      <FileText className="mb-3 h-8 w-8 text-[#7d9686]" aria-hidden="true" />
      <p className="text-sm text-[#5e7a65]">
        {filterText ? 'No log files match your filter' : 'No log files available'}
      </p>
    </div>
  );
}

function UpgradeLogsContent({
  serverId,
  serverVersion,
  config,
  logs,
}: {
  serverId: string;
  serverVersion?: string;
  config: UpgradeLogConfig;
  logs: UpgradeLogFile[] | undefined;
}) {
  const updateConfig = useUpdateLogConfig();

  const [viewingLog, setViewingLog] = useState<UpgradeLogFile | null>(null);
  const [filterText, setFilterText] = useState('');
  const [retentionInput, setRetentionInput] = useState<number | null>(null);
  const [showAllLogs, setShowAllLogs] = useState(false);

  const displayRetention = retentionInput ?? config.retentionDays;
  const retentionDirty = retentionInput !== null && retentionInput !== config.retentionDays;

  const sortedLogs = useMemo(
    () =>
      sortAndFilterLogs({
        logs,
        filterText,
        showAllLogs,
      }),
    [logs, filterText, showAllLogs],
  );

  const handleToggle = useCallback(() => {
    updateConfig.mutate({
      serverId,
      downloadEnabled: !config.downloadEnabled,
    });
  }, [config.downloadEnabled, serverId, updateConfig]);

  const handleSaveRetention = useCallback(() => {
    updateConfig.mutate({
      serverId,
      retentionDays: displayRetention,
    });
    setRetentionInput(null);
  }, [displayRetention, serverId, updateConfig]);

  return (
    <>
      <div className="space-y-6">
        <UpgradeLogsConfigPanel
          config={config}
          isUpdating={updateConfig.isPending}
          displayRetention={displayRetention}
          retentionDirty={retentionDirty}
          onToggle={handleToggle}
          onRetentionInputChange={setRetentionInput}
          onSaveRetention={handleSaveRetention}
        />

        {config.downloadEnabled && (
          <div className="space-y-3">
            {logs && logs.length > 0 && (
              <UpgradeLogsFilterControls
                filterText={filterText}
                showAllLogs={showAllLogs}
                onFilterChange={setFilterText}
                onToggleShowAll={() => setShowAllLogs((previous) => !previous)}
              />
            )}

            {sortedLogs.length > 0 ? (
              <UpgradeLogsTable logs={sortedLogs} onViewLog={setViewingLog} />
            ) : (
              <UpgradeLogsEmptyState filterText={filterText} />
            )}
          </div>
        )}
      </div>

      {viewingLog && (
        <LogViewerModal
          serverId={serverId}
          logFile={viewingLog}
          onClose={() => setViewingLog(null)}
          serverVersion={serverVersion}
        />
      )}
    </>
  );
}

export function UpgradeLogsSection({ serverId, serverVersion }: UpgradeLogsSectionProps) {
  const { data, isLoading, error } = useUpgradeLogs(serverId);

  return (
    <Card>
      <CardContent>
        <UpgradeLogsHeader />

        {isLoading ? (
          <UpgradeLogsLoadingState />
        ) : error ? (
          <UpgradeLogsErrorState error={error} />
        ) : data?.config ? (
          <UpgradeLogsContent
            serverId={serverId}
            serverVersion={serverVersion}
            config={data.config}
            logs={data.logs}
          />
        ) : null}
      </CardContent>
    </Card>
  );
}
