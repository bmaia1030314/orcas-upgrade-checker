import { StatusBadge } from '@/components/ui/status-badge';
import { DatabaseTypeBadge } from '@/components/ui/database-type-badge';
import { MapPin, HardDrive, Globe } from 'lucide-react';
import type { AzureDatabaseServer } from '@/types/azure';

interface ServerHeaderProps {
  server: AzureDatabaseServer;
}

export function ServerHeader({ server }: ServerHeaderProps) {
  const dbType = server.databaseType ?? 'postgresql';
  const dbLabel = dbType === 'mysql' ? 'MySQL' : 'PostgreSQL';

  return (
    <div className="rounded-xl border border-[#d4e8d0] bg-white p-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="mb-2 flex items-center gap-3">
            <h1 className="text-2xl font-bold text-[#1a2e1f]">{server.name}</h1>
            <StatusBadge state={server.state} size="md" />
            <DatabaseTypeBadge databaseType={dbType} size="md" />
          </div>
          <div className="flex flex-wrap items-center gap-4 text-sm text-[#5e7a65]">
            {server.fullyQualifiedDomainName && (
              <span className="flex items-center gap-1.5">
                <Globe className="h-4 w-4" />
                {server.fullyQualifiedDomainName}
              </span>
            )}
            <span className="flex items-center gap-1.5">
              <MapPin className="h-4 w-4" />
              {server.location}
            </span>
            <span className="flex items-center gap-1.5">
              <HardDrive className="h-4 w-4" />
              {server.resourceGroup}
            </span>
          </div>
        </div>
        <div className="flex flex-col items-end gap-1 text-sm text-[#5e7a65]">
          <span>
            {server.sku?.tier} — {server.sku?.name}
          </span>
          <span>{dbLabel} {server.version}</span>
        </div>
      </div>
    </div>
  );
}
