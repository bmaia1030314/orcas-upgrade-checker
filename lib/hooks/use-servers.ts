'use client';

import { useQuery } from '@tanstack/react-query';
import type { AzureDatabaseServer } from '@/types/azure';
import { fetchApiEnvelope } from './api-client';

// Server configuration type for the config endpoint
export interface ServerConfiguration {
  parameters: Array<{
    name: string;
    value: string;
    source: string;
    dataType: string;
  }>;
  firewallRules: Array<{
    name: string;
    startIpAddress: string;
    endIpAddress: string;
  }>;
  highAvailability?: {
    mode: string;
    state: string;
  };
}

export function useServers(subscriptionIds?: string[]) {
  const params = subscriptionIds?.length
    ? `?subscriptionIds=${subscriptionIds.join(',')}`
    : '';

  return useQuery<AzureDatabaseServer[]>({
    queryKey: ['servers', subscriptionIds],
    queryFn: async () => {
      const data = await fetchApiEnvelope<{ servers: AzureDatabaseServer[] }>(
        `/api/servers${params}`,
        undefined,
        'Failed to list servers',
      );
      return data.servers;
    },
    enabled: !!subscriptionIds && subscriptionIds.length > 0,
    refetchInterval: 60 * 1000, // 60s — keeps server states reasonably fresh
    staleTime: 30 * 1000,
  });
}

export function useServerDetail(serverId: string | undefined) {
  return useQuery<AzureDatabaseServer>({
    queryKey: ['server', serverId],
    queryFn: async () => {
      return fetchApiEnvelope<AzureDatabaseServer>(
        `/api/servers/${encodeURIComponent(serverId!)}`,
        undefined,
        'Failed to load server details',
      );
    },
    enabled: !!serverId,
    staleTime: 30 * 1000, // 30s — server state must be fresh for management ops
  });
}

export function useServerConfig(serverId: string | undefined) {
  return useQuery<ServerConfiguration>({
    queryKey: ['server-config', serverId],
    queryFn: async () => {
      return fetchApiEnvelope<ServerConfiguration>(
        `/api/servers/${encodeURIComponent(serverId!)}/config`,
        undefined,
        'Failed to load server configuration',
      );
    },
    enabled: !!serverId,
  });
}
