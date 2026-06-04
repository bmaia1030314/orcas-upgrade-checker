import type { AzureDatabaseServer } from '@/types/azure';

type ServerState = AzureDatabaseServer['state'];

const stateConfig: Record<ServerState, { label: string; className: string; dot: string }> = {
  Ready: {
    label: 'Ready',
    className: 'bg-[#86A641]/15 text-[#58732F] border-[#86A641]/30',
    dot: 'bg-[#86A641]',
  },
  Available: {
    label: 'Available',
    className: 'bg-[#86A641]/15 text-[#58732F] border-[#86A641]/30',
    dot: 'bg-[#86A641]',
  },
  Stopped: {
    label: 'Stopped',
    className: 'bg-[#eef6ed] text-[#6f8775] border-[#c9ddc3]',
    dot: 'bg-[#7d9686]',
  },
  Starting: {
    label: 'Starting',
    className: 'bg-[#72C1F2]/15 text-[#3a8abf] border-[#72C1F2]/30',
    dot: 'bg-[#72C1F2] animate-pulse',
  },
  Stopping: {
    label: 'Stopping',
    className: 'bg-[#ABBF7E]/15 text-[#58732F] border-[#ABBF7E]/30',
    dot: 'bg-[#ABBF7E] animate-pulse',
  },
  Updating: {
    label: 'Updating',
    className: 'bg-[#72C1F2]/15 text-[#3a8abf] border-[#72C1F2]/30',
    dot: 'bg-[#72C1F2] animate-pulse',
  },
  Dropping: {
    label: 'Dropping',
    className: 'bg-[#fef2f2] text-[#b42318] border-[#f5c2c7]',
    dot: 'bg-[#b42318] animate-pulse',
  },
  Disabled: {
    label: 'Disabled',
    className: 'bg-[#eef6ed] text-[#6f8775] border-[#c9ddc3]',
    dot: 'bg-[#7d9686]',
  },
  Failed: {
    label: 'Failed',
    className: 'bg-[#fef2f2] text-[#b42318] border-[#f5c2c7]',
    dot: 'bg-[#b42318]',
  },
};

interface StatusBadgeProps {
  state: ServerState;
  size?: 'sm' | 'md';
}

export function StatusBadge({ state, size = 'sm' }: StatusBadgeProps) {
  const config = stateConfig[state] ?? stateConfig.Failed;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border font-medium ${config.className} ${
        size === 'sm' ? 'px-2.5 py-0.5 text-xs' : 'px-3 py-1 text-sm'
      }`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${config.dot}`} />
      {config.label}
    </span>
  );
}
