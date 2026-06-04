'use client';

import { Suspense, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useServers } from '@/lib/hooks/use-servers';
import { Card, CardContent } from '@/components/ui/card';
import { ServerListSkeleton } from '@/components/ui/loading-skeleton';
import { EmptyState } from '@/components/ui/empty-state';
import { DatabaseTypeBadge } from '@/components/ui/database-type-badge';
import { StatusBadge } from '@/components/ui/status-badge';
import { ArrowRight, Search } from 'lucide-react';

function DashboardContent() {
  const searchParams = useSearchParams();
  const subscriptionParam = searchParams.get('subscriptionIds') ?? '';
  const subscriptionIds = subscriptionParam
    .split(',')
    .map((id) => id.trim())
    .filter(Boolean);
  const { data, isLoading, error } = useServers(subscriptionIds);
  const [filter, setFilter] = useState('');

  const filteredServers = useMemo(() => {
    if (!data) return [];
    const term = filter.trim().toLowerCase();
    return data.filter((server) => (term ? server.name.toLowerCase().includes(term) : true));
  }, [data, filter]);

  const serverCountLabel = isLoading
    ? 'Loading'
    : `${filteredServers.length} server${filteredServers.length === 1 ? '' : 's'}`;

  if (subscriptionIds.length === 0) {
    return (
      <EmptyState
        title="Select subscriptions to continue"
        description="Return to the landing page to choose one or more subscriptions."
        action={
          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#72C1F2] to-[#86A641] px-5 py-2.5 text-sm font-semibold text-[#1a2e1f] shadow-[0_0_25px_rgba(114,193,242,0.35)]"
          >
            Back to landing <ArrowRight className="h-4 w-4" />
          </Link>
        }
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-3xl font-semibold text-[#1a2e1f]">Servers</h1>
            <span className="rounded-full bg-[#72C1F2]/15 px-3 py-1 text-xs font-semibold text-[#58732F]">
              {serverCountLabel}
            </span>
          </div>
          <p className="mt-1 text-sm text-[#5e7a65]">
            {subscriptionIds.length} subscription{subscriptionIds.length === 1 ? '' : 's'} selected
          </p>
        </div>
        <div className="relative w-full max-w-sm">
          <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#ABBF7E]" />
          <input
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Search by name"
            className="w-full rounded-full border border-[#d4e8d0] bg-white py-2.5 pl-11 pr-4 text-sm text-[#1a2e1f] placeholder:text-[#ABBF7E] focus:border-[#72C1F2] focus:outline-none focus:ring-2 focus:ring-[#72C1F2]/30"
          />
        </div>
      </div>

      {isLoading && <ServerListSkeleton />}

      {!isLoading && error && (
        <EmptyState
          title="Unable to load servers"
          description={error instanceof Error ? error.message : 'An unexpected error occurred.'}
          action={
            <Link
              href="/"
              className="inline-flex items-center gap-2 rounded-full bg-[#72C1F2] px-5 py-2 text-sm font-semibold text-white hover:bg-[#5ab0e8]"
            >
              Back to landing <ArrowRight className="h-4 w-4" />
            </Link>
          }
        />
      )}

      {!isLoading && !error && filteredServers.length === 0 && (
        <EmptyState
          title="No servers found"
          description="Try adjusting your search or subscription selection."
        />
      )}

      {!isLoading && !error && filteredServers.length > 0 && (
        <Card className="overflow-hidden">
          <CardContent className="p-0">
            <div className="grid grid-cols-7 gap-4 border-b border-[#d4e8d0] px-6 py-4 text-xs font-semibold uppercase tracking-wider text-[#58732F]">
              <span className="col-span-2">Name</span>
              <span>Type</span>
              <span>Version</span>
              <span>State</span>
              <span>Location</span>
              <span className="text-right">Action</span>
            </div>
            <div className="divide-y divide-[#d4e8d0]/60">
              {filteredServers.map((server) => {
                const href = subscriptionParam
                  ? `/dashboard/servers/${encodeURIComponent(server.id)}?subscriptionIds=${encodeURIComponent(subscriptionParam)}`
                  : `/dashboard/servers/${encodeURIComponent(server.id)}`;
                return (
                  <div
                    key={server.id}
                    className="grid grid-cols-7 items-center gap-4 px-6 py-4 text-sm text-[#1a2e1f] transition hover:bg-[#BBDDF2]/10"
                  >
                    <div className="col-span-2">
                      <p className="font-medium text-[#1a2e1f]">{server.name}</p>
                      <p className="text-xs text-[#5e7a65]">{server.resourceGroup}</p>
                    </div>
                    <DatabaseTypeBadge databaseType={server.databaseType} />
                    <span>{server.version || '—'}</span>
                    <StatusBadge state={server.state} />
                    <span className="ml-1 text-[10px] text-[#5e7a65]" title="State may lag behind Azure by a few minutes">⏱</span>
                    <span className="text-[#5e7a65]">{server.location}</span>
                    <div className="flex justify-end">
                      <Link
                        href={href}
                        className="group inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#72C1F2] to-[#86A641] px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:shadow-md"
                      >
                        Check Upgrade
                        <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

export default function DashboardPage() {
  return (
    <Suspense fallback={<ServerListSkeleton />}>
      <DashboardContent />
    </Suspense>
  );
}
