import type { AzureDatabaseServer, ServerLifecycleAction } from '@/types/azure';

const RUNNING_STATES = new Set(['ready', 'available']);
const STOPPED_STATES = new Set(['stopped']);
const TRANSITIONING_STATES = new Set(['starting', 'stopping', 'updating', 'dropping']);

export interface ServerLifecycleActionAvailability {
  enabled: boolean;
  reason?: string;
}

export function normalizeServerLifecycleState(state: AzureDatabaseServer['state'] | string | undefined): string {
  return (state ?? 'Unknown').trim();
}

export function getServerLifecycleActionAvailability(
  state: AzureDatabaseServer['state'] | string,
  action: ServerLifecycleAction,
): ServerLifecycleActionAvailability {
  const normalizedState = state.trim().toLowerCase();
  const isRunning = RUNNING_STATES.has(normalizedState);
  const isStopped = STOPPED_STATES.has(normalizedState);
  const isTransitioning = TRANSITIONING_STATES.has(normalizedState);

  if (isTransitioning) {
    return {
      enabled: false,
      reason: `Server is currently ${state}. Wait for the active operation to complete.`,
    };
  }

  if (action === 'start') {
    if (isStopped) {
      return { enabled: true };
    }

    return {
      enabled: false,
      reason: isRunning ? 'Server is already running.' : `Cannot start server while state is ${state}.`,
    };
  }

  if (action === 'stop') {
    if (isRunning) {
      return { enabled: true };
    }

    return {
      enabled: false,
      reason: isStopped ? 'Server is already stopped.' : `Cannot stop server while state is ${state}.`,
    };
  }

  if (isRunning) {
    return { enabled: true };
  }

  return {
    enabled: false,
    reason: isStopped
      ? 'Cannot restart a stopped server. Start it first.'
      : `Cannot restart server while state is ${state}.`,
  };
}

export function isServerLifecycleAction(value: unknown): value is ServerLifecycleAction {
  return value === 'start' || value === 'stop' || value === 'restart';
}

const SERVER_ACTION_PAST_TENSE: Record<ServerLifecycleAction, string> = {
  start: 'started',
  stop: 'stopped',
  restart: 'restarted',
};

export function createServerLifecycleSuccessMessage(
  action: ServerLifecycleAction,
  serverName: string,
  currentState: string,
): string {
  return `Server "${serverName}" ${SERVER_ACTION_PAST_TENSE[action]} successfully. Current state: ${currentState}.`;
}
