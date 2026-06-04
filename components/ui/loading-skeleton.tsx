import { Database } from 'lucide-react';

interface SkeletonProps {
  className?: string;
}

export function Skeleton({ className = '' }: SkeletonProps) {
  return (
    <div className={`relative overflow-hidden rounded-md bg-[#BBDDF2]/15 ${className}`}>
      <div className="absolute inset-0 -translate-x-full animate-shimmer bg-[linear-gradient(110deg,transparent,rgba(114,193,242,0.2),transparent)]" />
    </div>
  );
}

export function CardSkeleton() {
  return (
    <div className="rounded-2xl border border-[#d4e8d0] bg-white p-6 shadow-sm">
      <Skeleton className="mb-4 h-4 w-28" />
      <Skeleton className="mb-3 h-8 w-20" />
      <Skeleton className="h-3 w-24" />
    </div>
  );
}

export function TableRowSkeleton() {
  return (
    <div className="grid grid-cols-7 items-center gap-4 px-6 py-4">
      <Skeleton className="col-span-2 h-4 w-40" />
      <Skeleton className="h-4 w-20" />
      <Skeleton className="h-4 w-16" />
      <Skeleton className="h-4 w-20" />
      <Skeleton className="h-4 w-24" />
      <div className="flex justify-end">
        <Skeleton className="h-8 w-24 rounded-full" />
      </div>
    </div>
  );
}

export function ServerListSkeleton() {
  return (
    <div className="overflow-hidden rounded-2xl border border-[#d4e8d0] bg-white shadow-sm">
      <div className="grid grid-cols-7 gap-4 border-b border-[#d4e8d0] px-6 py-4">
        <Skeleton className="col-span-2 h-3 w-24" />
        <Skeleton className="h-3 w-16" />
        <Skeleton className="h-3 w-16" />
        <Skeleton className="h-3 w-16" />
        <Skeleton className="h-3 w-16" />
        <Skeleton className="h-3 w-16 justify-self-end" />
      </div>
      <div className="divide-y divide-[#d4e8d0]/60">
        {Array.from({ length: 5 }).map((_, i) => (
          <TableRowSkeleton key={i} />
        ))}
      </div>
    </div>
  );
}

export function ChartSkeleton() {
  return (
    <div className="rounded-2xl border border-[#d4e8d0] bg-white p-6 shadow-sm">
      <Skeleton className="mb-4 h-5 w-32" />
      <Skeleton className="h-64 w-full" />
    </div>
  );
}

export function DashboardSkeleton() {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <CardSkeleton key={i} />
        ))}
      </div>
      <ServerListSkeleton />
    </div>
  );
}

interface FullPageLoaderProps {
  message?: string;
}

export function FullPageLoader({ message = 'Connecting to Azure...' }: FullPageLoaderProps) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-white">
      <div className="flex flex-col items-center gap-5 text-center">
        <div className="flex h-20 w-20 items-center justify-center rounded-2xl bg-gradient-to-br from-[#72C1F2] to-[#86A641] shadow-xl shadow-[#72C1F2]/25">
          <Database className="h-10 w-10 animate-pulse-glow text-white" />
        </div>
        <p className="text-sm font-medium text-[#58732F]">{message}</p>
        <div className="h-1.5 w-48 overflow-hidden rounded-full bg-[#BBDDF2]/30">
          <div className="h-full w-1/2 animate-shimmer bg-[linear-gradient(90deg,transparent,rgba(134,166,65,0.5),transparent)]" />
        </div>
      </div>
    </div>
  );
}
