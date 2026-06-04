import { type ReactNode } from 'react';
import { Inbox } from 'lucide-react';

interface EmptyStateProps {
  icon?: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: EmptyStateProps) {
  return (
    <div className="flex min-h-[360px] flex-col items-center justify-center rounded-2xl border border-[#d4e8d0] bg-white p-10 text-center shadow-sm">
      <div className="mb-6 flex h-20 w-20 items-center justify-center rounded-full bg-[#BBDDF2]/20 text-[#72C1F2]">
        <div className="animate-float-slow">
          {icon ?? <Inbox className="h-10 w-10" />}
        </div>
      </div>
      <h3 className="mb-2 text-xl font-semibold text-[#1a2e1f]">{title}</h3>
      {description && (
        <p className="mb-5 max-w-md text-sm text-[#5e7a65]">{description}</p>
      )}
      {action && <div>{action}</div>}
    </div>
  );
}
