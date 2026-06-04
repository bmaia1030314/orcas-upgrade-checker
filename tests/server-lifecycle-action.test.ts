import { describe, expect, it } from 'vitest';
import {
  createServerLifecycleSuccessMessage,
  getServerLifecycleActionAvailability,
  isServerLifecycleAction,
  normalizeServerLifecycleState,
} from '@/lib/azure/server-lifecycle';
import type { ServerLifecycleAction } from '@/types/azure';

describe('isServerLifecycleAction', () => {
  it('accepts supported lifecycle actions only', () => {
    const supportedActions: ServerLifecycleAction[] = ['start', 'stop', 'restart'];
    for (const action of supportedActions) {
      expect(isServerLifecycleAction(action)).toBe(true);
    }
  });

  it('rejects unsupported action values', () => {
    expect(isServerLifecycleAction('pause')).toBe(false);
    expect(isServerLifecycleAction('')).toBe(false);
    expect(isServerLifecycleAction(undefined)).toBe(false);
    expect(isServerLifecycleAction(null)).toBe(false);
  });
});

describe('getServerLifecycleActionAvailability', () => {
  it('treats state comparisons as trim + case-insensitive', () => {
    expect(getServerLifecycleActionAvailability(' stopped ', 'start')).toEqual({ enabled: true });
    expect(getServerLifecycleActionAvailability(' ready ', 'stop')).toEqual({ enabled: true });
    expect(getServerLifecycleActionAvailability(' available ', 'restart')).toEqual({ enabled: true });
  });

  it('allows start only from Stopped state', () => {
    expect(getServerLifecycleActionAvailability('Stopped', 'start')).toEqual({ enabled: true });
    expect(getServerLifecycleActionAvailability('Ready', 'start').enabled).toBe(false);
  });

  it('allows stop and restart only from running states', () => {
    expect(getServerLifecycleActionAvailability('Ready', 'stop')).toEqual({ enabled: true });
    expect(getServerLifecycleActionAvailability('Available', 'restart')).toEqual({ enabled: true });
    expect(getServerLifecycleActionAvailability('Stopped', 'restart').enabled).toBe(false);
  });

  it('blocks all actions while server is transitioning', () => {
    for (const action of ['start', 'stop', 'restart'] as const) {
      const availability = getServerLifecycleActionAvailability('Starting', action);
      expect(availability.enabled).toBe(false);
      expect(availability.reason).toContain('currently Starting');
    }
  });

  it('returns explicit reasons for non-actionable states', () => {
    expect(getServerLifecycleActionAvailability('Stopped', 'stop')).toEqual({
      enabled: false,
      reason: 'Server is already stopped.',
    });
    expect(getServerLifecycleActionAvailability('Ready', 'restart')).toEqual({ enabled: true });
    expect(getServerLifecycleActionAvailability('Unknown', 'restart')).toEqual({
      enabled: false,
      reason: 'Cannot restart server while state is Unknown.',
    });
  });
});

describe('normalizeServerLifecycleState', () => {
  it('keeps explicit states and trims whitespace', () => {
    expect(normalizeServerLifecycleState(' Ready ')).toBe('Ready');
  });

  it('falls back to Unknown for missing state', () => {
    expect(normalizeServerLifecycleState(undefined)).toBe('Unknown');
  });
});

describe('createServerLifecycleSuccessMessage', () => {
  it('builds explicit success messages', () => {
    expect(createServerLifecycleSuccessMessage('start', 'orders-db', 'Ready')).toBe(
      'Server "orders-db" started successfully. Current state: Ready.',
    );
  });
});
