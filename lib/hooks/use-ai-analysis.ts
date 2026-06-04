'use client';

import { useCallback, useState } from 'react';

const AI_CONFIG_KEY = 'orcas.aiConfig';

export interface AiConfig {
  endpoint: string;
  apiKey: string;
  deploymentName: string;
}

export function useAiConfig() {
  const [config, setConfigState] = useState<AiConfig | null>(() => {
    if (typeof window === 'undefined') {
      return null;
    }
    try {
      const stored = localStorage.getItem(AI_CONFIG_KEY);
      return stored ? (JSON.parse(stored) as AiConfig) : null;
    } catch {
      return null;
    }
  });

  const saveConfig = useCallback((newConfig: AiConfig) => {
    localStorage.setItem(AI_CONFIG_KEY, JSON.stringify(newConfig));
    setConfigState(newConfig);
  }, []);

  const clearConfig = useCallback(() => {
    localStorage.removeItem(AI_CONFIG_KEY);
    setConfigState(null);
  }, []);

  return { config, saveConfig, clearConfig };
}

interface AnalyzeLogsResult {
  analysis: string;
}

export function useAnalyzeLogs() {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<string | null>(null);

  const analyze = useCallback(
    async (params: {
      config: AiConfig;
      logContent: string;
      serverVersion?: string;
    }) => {
      setIsLoading(true);
      setError(null);
      setAnalysis(null);

      try {
        const response = await fetch('/api/ai/analyze-logs', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            endpoint: params.config.endpoint,
            apiKey: params.config.apiKey,
            deploymentName: params.config.deploymentName,
            logContent: params.logContent,
            serverVersion: params.serverVersion,
          }),
        });

        if (!response.ok) {
          const body = (await response.json().catch(() => ({}))) as { error?: string };
          throw new Error(body.error ?? `Request failed with status ${response.status}`);
        }

        const result = (await response.json()) as { data: AnalyzeLogsResult };
        setAnalysis(result.data.analysis);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'An unexpected error occurred');
      } finally {
        setIsLoading(false);
      }
    },
    [],
  );

  const reset = useCallback(() => {
    setAnalysis(null);
    setError(null);
  }, []);

  return { analyze, isLoading, error, analysis, reset };
}
