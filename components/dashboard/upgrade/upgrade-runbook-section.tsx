'use client';

import { useEffect, useMemo, useState } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import type { UpgradeRunbook, UpgradeRunbookStep } from '@/types/azure';
import {
  countCompletedRunbookSteps,
  createInitialRunbookProgress,
  toggleRunbookStep,
  type RunbookProgressState,
} from '@/lib/upgrade/runbook-progress';
import { CheckCircle2, ClipboardList, Download, Loader2, RotateCcw, ShieldAlert } from 'lucide-react';
import { getErrorMessage } from './upgrade-utils';

const PRIORITY_STYLES: Record<UpgradeRunbookStep['priority'], { label: string; className: string }> = {
  required: { label: 'Required', className: 'border-[#f5c2c7] bg-[#fef2f2] text-[#b42318]' },
  recommended: { label: 'Recommended', className: 'border-[#ABBF7E]/45 bg-[#ABBF7E]/10 text-[#8a6a18]' },
  conditional: { label: 'Conditional', className: 'border-[#72C1F2]/35 bg-[#72C1F2]/12 text-[#3a8abf]' },
};

function copyRunbookAsText(runbook: UpgradeRunbook): string {
  const header = [
    `Upgrade Runbook — ${runbook.serverName}`,
    `Database: ${runbook.databaseType}`,
    `Current version: ${runbook.currentVersion}`,
    `Target version: ${runbook.targetVersion ?? 'latest available'}`,
    `Overall readiness: ${runbook.overallStatus}`,
    '',
    'Steps:',
  ];

  const stepLines = runbook.steps.map((step) => {
    const priority = PRIORITY_STYLES[step.priority]?.label ?? step.priority;
    return `${step.order}. [${priority}] ${step.title}\n   ${step.description}`;
  });

  return [...header, ...stepLines].join('\n');
}

function downloadTextFile(filename: string, content: string) {
  const blob = new Blob([content], { type: 'text/plain' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

export function UpgradeRunbookSection({
  runbook,
  isLoading,
  error,
  onGenerate,
}: {
  runbook?: UpgradeRunbook;
  isLoading: boolean;
  error: unknown;
  onGenerate: () => void;
}) {
  const blockerCount = useMemo(() => runbook?.blockers.length ?? 0, [runbook]);
  const [progress, setProgress] = useState<RunbookProgressState>({});
  const completedSteps = useMemo(() => countCompletedRunbookSteps(progress), [progress]);

  useEffect(() => {
    setProgress(createInitialRunbookProgress(runbook));
  }, [runbook]);

  const hasStepProgress = runbook ? Object.keys(progress).length > 0 : false;

  return (
    <Card className="border-[#d4e8d0]">
      <CardContent className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <ClipboardList className="h-5 w-5 text-[#3a8abf]" aria-hidden="true" />
            <h3 className="text-lg font-semibold text-[#1a2e1f]">Upgrade Runbook</h3>
          </div>
          <button
            type="button"
            onClick={onGenerate}
            disabled={isLoading}
            className="inline-flex items-center gap-2 rounded-lg bg-[#72C1F2] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#5ab0e8] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isLoading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                Generating...
              </>
            ) : (
              'Generate Runbook'
            )}
          </button>
        </div>

        {!runbook && !isLoading && !error && (
          <p className="text-sm text-[#5e7a65]">
            Generate an ordered upgrade runbook from your latest readiness checks, including prechecks, execution guidance, and post-upgrade validation.
          </p>
        )}

        {!!error && (
          <div className="rounded-lg border border-[#f5c2c7] bg-[#fef2f2] p-3 text-sm text-[#b42318]" role="alert">
            {getErrorMessage(error, 'Failed to generate upgrade runbook.')}
          </div>
        )}

        {runbook && (
          <div className="space-y-4">
            <div className="rounded-lg border border-[#d4e8d0] bg-[#f8fcfe] p-3 text-sm text-[#2f4a35]">
              <p><strong>Current:</strong> {runbook.currentVersion}</p>
              <p><strong>Target:</strong> {runbook.targetVersion ?? 'latest available'}</p>
              <p><strong>Overall readiness:</strong> {runbook.overallStatus}</p>
              {hasStepProgress && (
                <p><strong>Progress:</strong> {completedSteps} / {runbook.steps.length} completed</p>
              )}
            </div>

            {blockerCount > 0 && (
              <div className="rounded-lg border border-[#f5c2c7] bg-[#fef2f2] p-3">
                <div className="mb-2 flex items-center gap-2 text-[#b42318]">
                  <ShieldAlert className="h-4 w-4" aria-hidden="true" />
                  <p className="text-sm font-semibold">{blockerCount} blocking issue(s) must be resolved first</p>
                </div>
                <ul className="space-y-1 text-sm text-[#b42318]">
                  {runbook.blockers.map((check) => (
                    <li key={check.id}>• {check.name}: {check.message}</li>
                  ))}
                </ul>
              </div>
            )}

            <div className="space-y-2">
              {runbook.steps.map((step) => {
                const priority = PRIORITY_STYLES[step.priority] ?? PRIORITY_STYLES.conditional;
                const isCompleted = progress[step.id] ?? false;
                return (
                  <div
                    key={step.id}
                    className={`rounded-lg border p-3 ${
                      isCompleted ? 'border-[#86A641]/45 bg-[#86A641]/10' : 'border-[#d4e8d0] bg-white'
                    }`}
                  >
                    <div className="mb-1 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-semibold text-[#1a2e1f]">
                          {step.order}. {step.title}
                        </p>
                        {isCompleted && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-[#86A641]/45 bg-[#86A641]/12 px-2 py-0.5 text-xs font-medium text-[#58732F]">
                            <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                            Completed
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        <span className={`rounded-full border px-2 py-0.5 text-xs font-medium ${priority.className}`}>
                          {priority.label}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setProgress((previous) => toggleRunbookStep(previous, step.id));
                          }}
                          className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                            isCompleted
                              ? 'border border-[#72C1F2]/35 bg-[#72C1F2]/12 text-[#3a8abf] hover:bg-[#72C1F2]/20'
                              : 'bg-[#72C1F2] text-white hover:bg-[#5ab0e8]'
                          }`}
                        >
                          {isCompleted ? 'Mark as pending' : 'Mark complete'}
                        </button>
                      </div>
                    </div>
                    <p className="text-sm text-[#5e7a65]">{step.description}</p>
                  </div>
                );
              })}
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setProgress(createInitialRunbookProgress(runbook));
                }}
                disabled={!hasStepProgress || completedSteps === 0}
                className="inline-flex items-center gap-2 rounded-lg border border-[#d4e8d0] bg-white px-3 py-2 text-sm text-[#5e7a65] transition-colors hover:bg-[#f8fcfe] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                Reset Progress
              </button>
              <button
                type="button"
                onClick={() => {
                  const text = copyRunbookAsText(runbook);
                  downloadTextFile(`${runbook.serverName}-upgrade-runbook.txt`, text);
                }}
                className="inline-flex items-center gap-2 rounded-lg border border-[#72C1F2]/35 bg-[#72C1F2]/12 px-3 py-2 text-sm text-[#3a8abf] transition-colors hover:bg-[#72C1F2]/20"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                Export Runbook
              </button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
