'use client';

import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { Card, CardContent } from '@/components/ui/card';
import { FullPageLoader } from '@/components/ui/loading-skeleton';
import type { AzureSubscription } from '@/types/azure';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  PlugZap,
  Sparkles,
} from 'lucide-react';

const AZURE_CONNECTION_SESSION_KEY = 'orcas.azureConnectionEstablished';
const AZURE_CONNECTION_EVENT = 'orcas-azure-connection-changed';

function readAzureConnectionFlag() {
  if (typeof window === 'undefined') {
    return false;
  }

  return window.sessionStorage.getItem(AZURE_CONNECTION_SESSION_KEY) === 'true';
}

function subscribeToAzureConnection(callback: () => void) {
  if (typeof window === 'undefined') {
    return () => {};
  }

  const onChange = () => callback();

  window.addEventListener('storage', onChange);
  window.addEventListener(AZURE_CONNECTION_EVENT, onChange);

  return () => {
    window.removeEventListener('storage', onChange);
    window.removeEventListener(AZURE_CONNECTION_EVENT, onChange);
  };
}

async function fetchSubscriptions(): Promise<AzureSubscription[]> {
  const res = await fetch('/api/subscriptions', {
    cache: 'no-store',
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error ?? 'Failed to list subscriptions');
  }
  const json = (await res.json()) as { data: { subscriptions: AzureSubscription[] } };
  return json.data.subscriptions;
}

export default function HomePage() {
  const router = useRouter();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const hasKnownAzureConnection = useSyncExternalStore(
    subscribeToAzureConnection,
    readAzureConnectionFlag,
    () => false,
  );
  const { data, isLoading, error } = useQuery({
    queryKey: ['subscriptions'],
    queryFn: fetchSubscriptions,
    retry: false,
    refetchOnWindowFocus: false,
  });

  const errorMessage = error instanceof Error ? error.message : '';
  const isAuthError =
    errorMessage.toLowerCase().includes('az login') ||
    errorMessage.toLowerCase().includes('not connected');

  useEffect(() => {
    if (data && !error && !readAzureConnectionFlag()) {
      window.sessionStorage.setItem(AZURE_CONNECTION_SESSION_KEY, 'true');
      window.dispatchEvent(new Event(AZURE_CONNECTION_EVENT));
    }
  }, [data, error]);

  useEffect(() => {
    if (isAuthError && readAzureConnectionFlag()) {
      window.sessionStorage.removeItem(AZURE_CONNECTION_SESSION_KEY);
      window.dispatchEvent(new Event(AZURE_CONNECTION_EVENT));
    }
  }, [isAuthError]);

  const subscriptions = data ?? [];
  const selectedIds = useMemo(() => Array.from(selected), [selected]);
  const showConnectionLoader = !hasKnownAzureConnection && isLoading;

  const toggleSubscription = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const handleViewServers = () => {
    if (selectedIds.length === 0) return;
    const query = encodeURIComponent(selectedIds.join(','));
    router.push(`/dashboard?subscriptionIds=${query}`);
  };

  const ctaDisabled = selectedIds.length === 0 || isLoading || !!error;

  return (
    <div className="relative space-y-12">
      {showConnectionLoader && (
        <FullPageLoader
          message={
            isAuthError
              ? "Azure connection not established. Run 'az login' and refresh."
              : 'Connecting to Azure...'
          }
        />
      )}

      {/* Hero */}
      <section className="relative mx-auto flex max-w-4xl flex-col items-center gap-5 text-center">
        <div className="inline-flex items-center gap-2 rounded-full border border-[#BBDDF2] bg-[#BBDDF2]/20 px-4 py-2 text-xs font-semibold text-[#58732F]">
          <Sparkles className="h-4 w-4 text-[#72C1F2]" />
          Azure Database Upgrade Validation
        </div>
        <h1 className="text-5xl font-bold leading-[1.15] tracking-tight pb-1 text-transparent bg-clip-text bg-gradient-to-r from-[#72C1F2] via-[#58732F] to-[#86A641]">
          Orcas Upgrade Checker
        </h1>
        <p className="max-w-2xl text-lg text-[#5e7a65] animate-fade-in-up">
          Confidently validate PostgreSQL &amp; MySQL major upgrades with real-time readiness checks
          and polished insights.
        </p>
      </section>

      {/* Content grid */}
      <div className="relative grid gap-8 lg:grid-cols-[1.05fr_1.4fr]">
        {/* Azure Connection card */}
        <Card className="relative overflow-hidden">
          <CardContent className="space-y-5">
            <div className="flex items-start gap-4">
              <div className="rounded-2xl bg-[#72C1F2]/15 p-3 text-[#72C1F2] shadow-md">
                <PlugZap className="h-6 w-6" />
              </div>
              <div className="flex-1 space-y-1">
                <div className="flex items-center gap-2">
                  <h2 className="text-lg font-semibold text-[#1a2e1f]">Azure Connection</h2>
                  {isLoading && (
                    <span className="h-2.5 w-2.5 rounded-full bg-[#72C1F2] shadow-[0_0_8px_rgba(114,193,242,0.6)] animate-pulse" />
                  )}
                </div>
                <p className="text-sm text-[#5e7a65]">
                  Monitor your session and ensure Azure access is ready for discovery.
                </p>
              </div>
            </div>

            {isLoading && (
              <div className="flex items-center gap-2 text-sm text-[#5e7a65]">
                <span className="h-2 w-2 rounded-full bg-[#72C1F2] animate-pulse" />
                Checking Azure connection...
              </div>
            )}
            {!isLoading && !error && (
              <div className="flex items-center gap-2 text-sm text-[#58732F] font-medium">
                <CheckCircle2 className="h-4 w-4 text-[#86A641]" />
                Connected to Azure
              </div>
            )}
            {!isLoading && error && (
              <div className="flex items-start gap-2 text-sm text-[#8a6a18]">
                <AlertTriangle className="mt-0.5 h-4 w-4 text-[#8a6a18]" />
                <span>
                  {isAuthError
                    ? "Run `az login` to connect your Azure account."
                    : errorMessage || 'Unable to connect to Azure.'}
                </span>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Subscriptions card */}
        <Card className="relative overflow-hidden">
          <CardContent className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="text-lg font-semibold text-[#1a2e1f]">Subscriptions</h2>
                <p className="text-sm text-[#5e7a65]">
                  Select the Azure subscriptions you want to scan.
                </p>
              </div>
              <button
                onClick={handleViewServers}
                disabled={ctaDisabled}
                className="group inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#72C1F2] to-[#86A641] px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-[#72C1F2]/25 transition hover:shadow-xl hover:shadow-[#86A641]/30 disabled:cursor-not-allowed disabled:opacity-40"
              >
                View Servers
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
              </button>
            </div>

            {!isLoading && error && (
              <p className="text-sm text-[#5e7a65]">
                Connect to Azure to list subscriptions.
              </p>
            )}

            {!isLoading && !error && subscriptions.length === 0 && (
              <p className="text-sm text-[#5e7a65]">No subscriptions found.</p>
            )}

            {!isLoading && !error && subscriptions.length > 0 && (
              <div className="grid gap-4 sm:grid-cols-2">
                {subscriptions.map((sub) => {
                  const isSelected = selected.has(sub.subscriptionId);
                  return (
                    <button
                      type="button"
                      key={sub.subscriptionId}
                      onClick={() => toggleSubscription(sub.subscriptionId)}
                      aria-pressed={isSelected}
                      className={`group relative rounded-2xl border p-4 text-left transition hover:-translate-y-0.5 hover:shadow-md ${
                        isSelected
                          ? 'border-[#86A641] bg-[#86A641]/5 shadow-md shadow-[#86A641]/15'
                          : 'border-[#d4e8d0] bg-white hover:border-[#ABBF7E]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-4">
                        <div>
                          <p className="font-medium text-[#1a2e1f]">{sub.displayName}</p>
                          <p className="mt-1 text-xs text-[#5e7a65]">{sub.subscriptionId}</p>
                        </div>
                        <span
                          className={`flex h-8 w-8 items-center justify-center rounded-full border ${
                            isSelected
                              ? 'border-[#86A641] bg-[#86A641] text-white'
                              : 'border-[#d4e8d0] bg-white text-[#ABBF7E]'
                          }`}
                        >
                          {isSelected ? <Check className="h-4 w-4" /> : <span className="h-2 w-2 rounded-full bg-[#d4e8d0]" />}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="flex justify-center">
        <Link
          href="/application-notes"
          className="inline-flex items-center gap-2 rounded-full border border-[#d4e8d0] bg-white px-5 py-2.5 text-sm font-semibold text-[#1a2e1f] shadow-sm transition hover:border-[#ABBF7E] hover:bg-[#f8fbf6] hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#72C1F2] focus-visible:ring-offset-2"
        >
          Read Me
          <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
    </div>
  );
}
