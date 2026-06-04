'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { AlertTriangle, Check, Copy } from 'lucide-react';

interface GuidanceStep {
  id: string;
  title: string;
  command?: string;
  text: string;
}

const COPY_RESET_MS = 2000;
const COPY_BUTTON_CLASS =
  'ml-2 inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-xs text-[#5e7a65] transition-colors hover:bg-[#BBDDF2]/25 hover:text-[#2f4a35] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#72C1F2] focus-visible:ring-offset-1';

const XA_GUIDANCE_STEPS: GuidanceStep[] = [
  {
    id: 'connect',
    title: 'Connect to your MySQL database',
    text: 'Connect to your MySQL database',
  },
  {
    id: 'recover',
    title: 'Check for XA transactions',
    text: 'Run the following command to check for XA transactions:',
    command: 'XA RECOVER;',
  },
  {
    id: 'rollback',
    title: 'Rollback prepared XA transactions',
    text: 'If any transactions are found, roll them back:',
    command: "XA ROLLBACK '{xid}';",
  },
  {
    id: 'verify',
    title: 'Verify no prepared transactions remain',
    text: 'Verify clean: Run XA RECOVER; again — should return empty',
  },
];

function fallbackCopy(text: string) {
  const textarea = document.createElement('textarea');
  textarea.value = text;
  document.body.appendChild(textarea);
  textarea.select();
  document.execCommand('copy');
  document.body.removeChild(textarea);
}

function useCopyToClipboard(resetMs: number = COPY_RESET_MS) {
  const [copiedText, setCopiedText] = useState<string | null>(null);
  const timeoutRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timeoutRef.current) {
        window.clearTimeout(timeoutRef.current);
      }
    };
  }, []);

  const copy = useCallback(
    async (text: string) => {
      try {
        await navigator.clipboard.writeText(text);
      } catch {
        fallbackCopy(text);
      }

      setCopiedText(text);

      if (timeoutRef.current) {
        window.clearTimeout(timeoutRef.current);
      }

      timeoutRef.current = window.setTimeout(() => {
        setCopiedText(null);
      }, resetMs);
    },
    [resetMs],
  );

  return { copiedText, copy };
}

function CopyButton({ text }: { text: string }) {
  const { copiedText, copy } = useCopyToClipboard();
  const copied = copiedText === text;

  return (
    <button
      type="button"
      onClick={() => void copy(text)}
      className={COPY_BUTTON_CLASS}
      aria-label={`Copy command: ${text}`}
      title="Copy to clipboard"
    >
      {copied ? (
        <>
          <Check className="h-3 w-3 text-[#58732F]" aria-hidden="true" />
          <span className="text-[#58732F]">Copied</span>
        </>
      ) : (
        <>
          <Copy className="h-3 w-3" aria-hidden="true" />
          Copy
        </>
      )}
    </button>
  );
}

function StepNumber({ index }: { index: number }) {
  return (
    <span
      className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full bg-[#ABBF7E]/20 text-xs font-bold text-[#8a6a18]"
      aria-hidden="true"
    >
      {index}
    </span>
  );
}

function CommandBlock({ command }: { command: string }) {
  return (
    <div className="mt-1 flex items-center rounded border border-[#d4e8d0] bg-white px-3 py-1.5">
      <code className="text-xs text-[#58732F]">{command}</code>
      <CopyButton text={command} />
    </div>
  );
}

function XAGuidanceStep({ step, stepNumber }: { step: GuidanceStep; stepNumber: number }) {
  return (
    <li className="flex items-start gap-3">
      <StepNumber index={stepNumber} />
      <div>
        <p className="text-sm text-[#2f4a35]">{step.text}</p>
        {step.command && <CommandBlock command={step.command} />}
      </div>
    </li>
  );
}

export function MySQLXAGuidance() {
  return (
    <Card className="border-[#ABBF7E]/45 bg-[#ABBF7E]/10">
      <CardContent>
        <div className="mb-4 flex items-center gap-2">
          <AlertTriangle className="h-5 w-5 text-[#8a6a18]" aria-hidden="true" />
          <h3 className="text-lg font-semibold text-[#8a6a18]">XA Transaction Check (Manual)</h3>
        </div>

        <div className="space-y-4">
          <ol className="space-y-3" aria-label="XA transaction manual verification steps">
            {XA_GUIDANCE_STEPS.map((step, index) => (
              <XAGuidanceStep key={step.id} step={step} stepNumber={index + 1} />
            ))}
          </ol>

          <div className="rounded-lg border border-[#ABBF7E]/35 bg-[#ABBF7E]/10 p-3">
            <p className="text-xs text-[#8a6a18]">
              <strong>Note:</strong> Active XA transactions in &apos;prepared&apos; state will block the
              upgrade process
            </p>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
