'use client';

import { useCallback, useMemo, useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { useMySQLUpgradeReportUpload } from '@/lib/hooks/use-upgrade-readiness';
import {
  cx,
  getErrorMessage,
  toggleSetItem,
  UPGRADE_FOCUS_RING_CLASS,
} from './upgrade-utils';
import type {
  MySQLUpgradeReport,
  MySQLUpgradeReportCheck,
  MySQLUpgradeReportCheckStatus,
} from '@/types/azure';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  FileText,
  HelpCircle,
  Info,
  Loader2,
  Upload,
  XCircle,
} from 'lucide-react';

const CHECK_STATUS_CONFIG: Record<
  MySQLUpgradeReportCheckStatus,
  { icon: typeof CheckCircle2; color: string; bg: string; label: string }
> = {
  OK: { icon: CheckCircle2, color: 'text-[#58732F]', bg: 'bg-[#86A641]/10', label: 'OK' },
  WARNING: { icon: AlertTriangle, color: 'text-[#92700c]', bg: 'bg-[#fef9c3]', label: 'Warning' },
  ERROR: { icon: XCircle, color: 'text-[#b42318]', bg: 'bg-[#fbe9e7]', label: 'Error' },
  NOTICE: { icon: Info, color: 'text-[#3a8abf]', bg: 'bg-[#72C1F2]/12', label: 'Notice' },
};

const SUMMARY_CARD_STYLES = {
  error: 'border-[#f5c2c7] bg-[#fef2f2] text-[#b42318]',
  warning: 'border-[#facc15]/40 bg-[#fef9c3] text-[#92700c]',
  notice: 'border-[#72C1F2]/30 bg-[#72C1F2]/8 text-[#3a8abf]',
};

const INSTRUCTIONS_PANEL_ID = 'mysql-upgrade-report-instructions';

interface MySQLUpgradeReportSectionProps {
  serverId: string;
  serverName?: string;
  adminLogin?: string;
}

function getDetailsId(checkId: string) {
  return `mysql-check-details-${checkId.replace(/[^a-zA-Z0-9_-]/g, '-')}`;
}

function normalizeProblemStatus(level: string): MySQLUpgradeReportCheckStatus {
  const normalizedLevel = level.toUpperCase();
  if (
    normalizedLevel === 'OK' ||
    normalizedLevel === 'WARNING' ||
    normalizedLevel === 'ERROR' ||
    normalizedLevel === 'NOTICE'
  ) {
    return normalizedLevel;
  }
  return 'NOTICE';
}

function UploadDropZone({
  dragOver,
  uploading,
  onOpenFilePicker,
  onDragOver,
  onDragLeave,
  onDrop,
}: {
  dragOver: boolean;
  uploading: boolean;
  onOpenFilePicker: () => void;
  onDragOver: (event: DragEvent<HTMLButtonElement>) => void;
  onDragLeave: () => void;
  onDrop: (event: DragEvent<HTMLButtonElement>) => void;
}) {
  return (
    <button
      type="button"
      onClick={onOpenFilePicker}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
      disabled={uploading}
      aria-label="Upload MySQL Shell upgrade report"
      className={cx(
        'flex w-full flex-col items-center justify-center rounded-lg border-2 border-dashed p-8 text-center transition-colors disabled:cursor-not-allowed disabled:opacity-80',
        UPGRADE_FOCUS_RING_CLASS,
        dragOver
          ? 'border-[#72C1F2]/40 bg-[#72C1F2]/12'
          : 'border-[#b8d5b0] hover:border-[#ABBF7E] hover:bg-[#BBDDF2]/15',
      )}
    >
      {uploading ? (
        <>
          <Loader2 className="mb-2 h-8 w-8 animate-spin text-[#3a8abf]" aria-hidden="true" />
          <p className="text-sm text-[#2f4a35]">Processing report...</p>
        </>
      ) : (
        <>
          <Upload className="mb-2 h-8 w-8 text-[#6f8775]" aria-hidden="true" />
          <p className="text-sm text-[#2f4a35]">Drag &amp; drop your report file here, or click to browse</p>
          <p className="mt-1 text-xs text-[#6f8775]">Accepts .json and .txt files</p>
        </>
      )}
    </button>
  );
}

function UploadError({ error }: { error: unknown }) {
  if (!error) {
    return null;
  }

  return (
    <div className="mt-3 flex items-start gap-2 rounded-lg border border-[#f5c2c7] bg-[#fef2f2] p-3" role="alert">
      <XCircle className="mt-0.5 h-4 w-4 flex-shrink-0 text-[#b42318]" aria-hidden="true" />
      <p className="text-sm text-[#b42318]">
        {getErrorMessage(error, 'Upload failed')}
      </p>
    </div>
  );
}

function ReportSummary({ report }: { report: MySQLUpgradeReport }) {
  const summaryItems = [
    { id: 'errors', label: 'Errors', value: report.errorCount, style: SUMMARY_CARD_STYLES.error },
    { id: 'warnings', label: 'Warnings', value: report.warningCount, style: SUMMARY_CARD_STYLES.warning },
    { id: 'notices', label: 'Notices', value: report.noticeCount, style: SUMMARY_CARD_STYLES.notice },
  ];

  return (
    <dl className="grid grid-cols-3 gap-3">
      {summaryItems.map((item) => (
        <div key={item.id} className={cx('rounded-lg border p-3 text-center', item.style)}>
          <dt className="text-xs text-[#5e7a65]">{item.label}</dt>
          <dd className="text-2xl font-bold">{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}

function DetectedProblemList({
  problems,
}: {
  problems: MySQLUpgradeReportCheck['detectedProblems'];
}) {
  return (
    <div className="space-y-1.5">
      <p className="text-xs font-medium uppercase tracking-wider text-[#6f8775]">Detected Problems</p>
      {problems.map((problem, index) => {
        const statusConfig = CHECK_STATUS_CONFIG[normalizeProblemStatus(problem.level)] ?? CHECK_STATUS_CONFIG.NOTICE;
        const ProblemIcon = statusConfig.icon;
        const problemKey = `${problem.dbObject}-${problem.description}-${index}`;

        return (
          <div key={problemKey} className="flex items-start gap-2 rounded bg-white p-2">
            <ProblemIcon className={cx('mt-0.5 h-3 w-3 flex-shrink-0', statusConfig.color)} aria-hidden="true" />
            <div className="min-w-0">
              <p className="text-xs font-medium text-[#2f4a35]">{problem.dbObject}</p>
              <p className="text-xs text-[#5e7a65]">{problem.description}</p>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function CheckResultItem({
  check,
  isExpanded,
  onToggle,
}: {
  check: MySQLUpgradeReportCheck;
  isExpanded: boolean;
  onToggle: () => void;
}) {
  const config = CHECK_STATUS_CONFIG[check.status] ?? CHECK_STATUS_CONFIG.NOTICE;
  const StatusIcon = config.icon;
  const hasDetails = (check.detectedProblems && check.detectedProblems.length > 0) || Boolean(check.description);
  const detailsId = getDetailsId(check.id);
  const summary = (
    <>
      <StatusIcon className={cx('mt-0.5 h-4 w-4 flex-shrink-0', config.color)} aria-hidden="true" />
      <span className="min-w-0 flex-1 text-sm text-[#1a2e1f]">{check.title}</span>
      {hasDetails && (
        <span className="mt-0.5 flex-shrink-0 text-[#6f8775]" aria-hidden="true">
          {isExpanded ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
        </span>
      )}
    </>
  );

  return (
    <div className={cx('rounded-lg border border-[#d4e8d0]', config.bg)}>
      {hasDetails ? (
        <button
          type="button"
          onClick={onToggle}
          className={cx('flex w-full items-start gap-3 p-3 text-left', UPGRADE_FOCUS_RING_CLASS)}
          aria-expanded={isExpanded}
          aria-controls={detailsId}
          aria-label={`${config.label}: ${check.title}`}
        >
          {summary}
        </button>
      ) : (
        <div className="flex items-start gap-3 p-3" aria-label={`${config.label}: ${check.title}`}>
          {summary}
        </div>
      )}

      {isExpanded && hasDetails && (
        <div id={detailsId} className="ml-7 space-y-2 border-t border-[#d4e8d0] px-3 pb-3 pt-2">
          {check.description && <p className="text-xs text-[#5e7a65]">{check.description}</p>}
          {check.detectedProblems && check.detectedProblems.length > 0 && (
            <DetectedProblemList problems={check.detectedProblems} />
          )}
        </div>
      )}
    </div>
  );
}

function ReportChecks({
  report,
  expandedChecks,
  onToggleCheck,
}: {
  report: MySQLUpgradeReport;
  expandedChecks: Set<string>;
  onToggleCheck: (checkId: string) => void;
}) {
  return (
    <div className="space-y-2">
      {report.checks.map((check) => (
        <CheckResultItem
          key={check.id}
          check={check}
          isExpanded={expandedChecks.has(check.id)}
          onToggle={() => onToggleCheck(check.id)}
        />
      ))}
    </div>
  );
}

function ManualChecksCard({
  manualChecks,
}: {
  manualChecks: MySQLUpgradeReport['manualChecks'];
}) {
  if (!manualChecks || manualChecks.length === 0) {
    return null;
  }

  return (
    <div className="rounded-lg border border-[#72C1F2]/30 bg-[#72C1F2]/8 p-4">
      <div className="mb-2 flex items-center gap-2">
        <Info className="h-4 w-4 text-[#3a8abf]" aria-hidden="true" />
        <p className="text-sm font-medium text-[#3a8abf]">Manual Checks Required</p>
      </div>
      <ul className="space-y-1">
        {manualChecks.map((check) => (
          <li key={check.id} className="text-sm text-[#2f4a35]">
            • <span className="font-medium">{check.title}</span>
            {check.description && <span className="text-[#5e7a65]"> — {check.description}</span>}
          </li>
        ))}
      </ul>
    </div>
  );
}

function GenerateInstructions({ displayHost, adminLogin }: { displayHost: string; adminLogin: string }) {
  return (
    <div className="mt-3 space-y-3 rounded-lg border border-[#d4e8d0] bg-white p-4" id={INSTRUCTIONS_PANEL_ID}>
      <div className="flex items-start gap-3">
        <span
          className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full bg-[#72C1F2]/20 text-xs font-bold text-[#3a8abf]"
          aria-hidden="true"
        >
          1
        </span>
        <div>
          <p className="text-sm text-[#2f4a35]">Install MySQL Shell</p>
          <a
            href="https://dev.mysql.com/downloads/shell/"
            target="_blank"
            rel="noopener noreferrer"
            className={cx('mt-1 inline-flex items-center gap-1 text-xs text-[#3a8abf]', UPGRADE_FOCUS_RING_CLASS)}
          >
            dev.mysql.com/downloads/shell/ <ExternalLink className="h-3 w-3" aria-hidden="true" />
          </a>
        </div>
      </div>

      <div className="flex items-start gap-3">
        <span
          className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full bg-[#72C1F2]/20 text-xs font-bold text-[#3a8abf]"
          aria-hidden="true"
        >
          2
        </span>
        <div>
          <p className="text-sm text-[#2f4a35]">Connect to your server:</p>
          <code className="mt-1 block rounded bg-[#f8fcfe] px-2 py-1 text-xs text-[#58732F]">
            mysqlsh {adminLogin}@{displayHost}
          </code>
        </div>
      </div>

      <div className="flex items-start gap-3">
        <span
          className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full bg-[#72C1F2]/20 text-xs font-bold text-[#3a8abf]"
          aria-hidden="true"
        >
          3
        </span>
        <div>
          <p className="text-sm text-[#2f4a35]">Run the upgrade check:</p>
          <code className="mt-1 block rounded bg-[#f8fcfe] px-2 py-1 text-xs text-[#58732F]">
            util.checkForServerUpgrade(&apos;{adminLogin}@{displayHost}&apos;,{' '}
            {`{"targetVersion":"8.0.34","outputFormat":"JSON"}`})
          </code>
        </div>
      </div>

      <div className="flex items-start gap-3">
        <span
          className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full bg-[#72C1F2]/20 text-xs font-bold text-[#3a8abf]"
          aria-hidden="true"
        >
          4
        </span>
        <p className="text-sm text-[#2f4a35]">Save the output to a file and upload it here</p>
      </div>
    </div>
  );
}

function ReportResults({
  report,
  expandedChecks,
  onToggleCheck,
  onResetReport,
}: {
  report: MySQLUpgradeReport;
  expandedChecks: Set<string>;
  onToggleCheck: (checkId: string) => void;
  onResetReport: () => void;
}) {
  return (
    <div className="space-y-4">
      <ReportSummary report={report} />
      <ReportChecks report={report} expandedChecks={expandedChecks} onToggleCheck={onToggleCheck} />
      <ManualChecksCard manualChecks={report.manualChecks} />
      <button
        type="button"
        onClick={onResetReport}
        className={cx(
          'text-sm text-[#3a8abf] transition-colors hover:text-[#2a77a8]',
          UPGRADE_FOCUS_RING_CLASS,
        )}
      >
        Upload a different report
      </button>
    </div>
  );
}

export function MySQLUpgradeReportSection({ serverId, serverName, adminLogin }: MySQLUpgradeReportSectionProps) {
  const [report, setReport] = useState<MySQLUpgradeReport | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [expandedChecks, setExpandedChecks] = useState<Set<string>>(new Set());
  const [showInstructions, setShowInstructions] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const { mutate: uploadReport, isPending: uploading, error: uploadError } = useMySQLUpgradeReportUpload();

  const displayHost = useMemo(
    () => (serverName ? `${serverName}.mysql.database.azure.com` : 'your-server.mysql.database.azure.com'),
    [serverName],
  );

  const handleFile = useCallback(
    (file: File) => {
      const reader = new FileReader();
      reader.onload = (event) => {
        const buffer = event.target?.result as ArrayBuffer;
        const bytes = new Uint8Array(buffer);

        // Detect UTF-16LE BOM (FF FE) and decode accordingly
        let content: string;
        if (bytes.length >= 2 && bytes[0] === 0xFF && bytes[1] === 0xFE) {
          content = new TextDecoder('utf-16le').decode(bytes);
        } else if (bytes.length >= 2 && bytes[0] === 0xFE && bytes[1] === 0xFF) {
          content = new TextDecoder('utf-16be').decode(bytes);
        } else {
          content = new TextDecoder('utf-8').decode(bytes);
        }

        uploadReport(
          { serverId, content },
          {
            onSuccess: (data) => {
              setReport(data);
            },
          },
        );
      };
      reader.readAsArrayBuffer(file);
    },
    [uploadReport, serverId],
  );

  const handleDrop = useCallback(
    (event: DragEvent<HTMLButtonElement>) => {
      event.preventDefault();
      setDragOver(false);
      const file = event.dataTransfer.files[0];
      if (file) {
        handleFile(file);
      }
    },
    [handleFile],
  );

  const handleFileSelect = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      if (file) {
        handleFile(file);
      }
      event.currentTarget.value = '';
    },
    [handleFile],
  );

  const toggleCheck = useCallback((checkId: string) => {
    setExpandedChecks((previous) => toggleSetItem(previous, checkId));
  }, []);

  const resetReport = useCallback(() => {
    setReport(null);
    setExpandedChecks(new Set());
  }, []);

  return (
    <Card className="border-[#d4e8d0]">
      <CardContent>
        <div className="mb-4 flex items-center gap-2">
          <FileText className="h-5 w-5 text-[#3a8abf]" aria-hidden="true" />
          <h3 className="text-lg font-semibold text-[#1a2e1f]">MySQL Shell Upgrade Report</h3>
        </div>
        <p className="mb-4 text-sm text-[#5e7a65]">
          Upload the output from MySQL Shell&apos;s{' '}
          <code className="rounded bg-[#BBDDF2]/35 px-1.5 py-0.5 text-xs text-[#3a8abf]">
            util.checkForServerUpgrade()
          </code>{' '}
          for schema compatibility analysis
        </p>

        {!report && (
          <>
            <UploadDropZone
              dragOver={dragOver}
              uploading={uploading}
              onOpenFilePicker={() => fileInputRef.current?.click()}
              onDragOver={(event) => {
                event.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={handleDrop}
            />

            <input
              ref={fileInputRef}
              type="file"
              accept=".json,.txt"
              onChange={handleFileSelect}
              className="hidden"
              aria-label="Select MySQL upgrade report file"
            />

            <UploadError error={uploadError} />
          </>
        )}

        {report && (
          <ReportResults
            report={report}
            expandedChecks={expandedChecks}
            onToggleCheck={toggleCheck}
            onResetReport={resetReport}
          />
        )}

        <div className="mt-4 border-t border-[#d4e8d0] pt-4">
          <button
            type="button"
            onClick={() => setShowInstructions((previous) => !previous)}
            aria-expanded={showInstructions}
            aria-controls={INSTRUCTIONS_PANEL_ID}
            className={cx(
              'flex items-center gap-2 text-sm text-[#5e7a65] transition-colors hover:text-[#2f4a35]',
              UPGRADE_FOCUS_RING_CLASS,
            )}
          >
            <HelpCircle className="h-4 w-4" aria-hidden="true" />
            How to generate this report
            {showInstructions ? (
              <ChevronDown className="h-3 w-3" aria-hidden="true" />
            ) : (
              <ChevronRight className="h-3 w-3" aria-hidden="true" />
            )}
          </button>

          {showInstructions && <GenerateInstructions displayHost={displayHost} adminLogin={adminLogin ?? 'admin'} />}
        </div>
      </CardContent>
    </Card>
  );
}
