import type { DatabaseType } from '@/types/azure';

interface DatabaseTypeBadgeProps {
  databaseType: DatabaseType;
  size?: 'sm' | 'md' | 'lg';
}

const config: Record<DatabaseType, { icon: string; label: string; className: string }> = {
  postgresql: {
    icon: 'PG',
    label: 'PostgreSQL',
    className: 'bg-[#72C1F2]/10 text-[#72C1F2] border-[#72C1F2]/30',
  },
  mysql: {
    icon: 'MySQL',
    label: 'MySQL',
    className: 'bg-[#86A641]/10 text-[#86A641] border-[#86A641]/30',
  },
};

const sizeClasses = {
  sm: 'px-2.5 py-0.5 text-xs',
  md: 'px-3 py-1 text-sm',
  lg: 'px-4 py-1.5 text-base',
};

export function DatabaseTypeBadge({ databaseType, size = 'sm' }: DatabaseTypeBadgeProps) {
  const { icon, label, className } = config[databaseType] ?? config.postgresql;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border font-medium ${className} ${sizeClasses[size]}`}
    >
      <span className="rounded-full bg-current/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide">
        {icon}
      </span>
      {label}
    </span>
  );
}

export function getDatabaseTypeLabel(databaseType: DatabaseType): string {
  return config[databaseType]?.label ?? 'PostgreSQL';
}
