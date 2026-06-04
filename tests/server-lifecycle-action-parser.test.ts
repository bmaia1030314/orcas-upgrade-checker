import { describe, expect, expectTypeOf, it } from 'vitest';
import { InvalidRequestError } from '@/lib/security/request-limits';
import {
  parseServerLifecycleAction,
  parseServerLifecycleActionRequest,
  SERVER_LIFECYCLE_ACTIONS,
} from '@/app/api/servers/[serverId]/route';
import type { ServerLifecycleAction } from '@/types/azure';

function expectInvalidRequest(fn: () => unknown, expectedMessage: string) {
  try {
    fn();
    throw new Error('Expected InvalidRequestError to be thrown');
  } catch (error) {
    expect(error).toBeInstanceOf(InvalidRequestError);
    expect((error as Error).message).toBe(expectedMessage);
  }
}

describe('parseServerLifecycleAction', () => {
  it('exposes the supported lifecycle action whitelist', () => {
    expect(SERVER_LIFECYCLE_ACTIONS).toEqual(['start', 'stop', 'restart']);
  });

  it('accepts valid lifecycle actions', () => {
    expect(parseServerLifecycleAction('start')).toBe('start');
    expect(parseServerLifecycleAction('stop')).toBe('stop');
    expect(parseServerLifecycleAction('restart')).toBe('restart');
  });

  it('trims whitespace around action values', () => {
    expect(parseServerLifecycleAction('  restart  ')).toBe('restart');
  });

  it('rejects non-string action values with explicit errors', () => {
    expectInvalidRequest(
      () => parseServerLifecycleAction(123),
      'Field "action" must be a string.',
    );
    expectInvalidRequest(
      () => parseServerLifecycleAction(null),
      'Field "action" must be a string.',
    );
  });

  it('rejects empty action strings with explicit errors', () => {
    expectInvalidRequest(
      () => parseServerLifecycleAction('    '),
      'Field "action" must be a non-empty string.',
    );
  });

  it('rejects unsupported actions and lists supported values', () => {
    expectInvalidRequest(
      () => parseServerLifecycleAction('pause'),
      'Unsupported action "pause". Supported actions: start, stop, restart.',
    );
  });

  it('uses strict lifecycle action typing', () => {
    const action = parseServerLifecycleAction('start');
    expectTypeOf(action).toEqualTypeOf<ServerLifecycleAction>();
    expectTypeOf<(typeof SERVER_LIFECYCLE_ACTIONS)[number]>().toEqualTypeOf<ServerLifecycleAction>();
  });
});

describe('parseServerLifecycleActionRequest', () => {
  it('parses valid request bodies', () => {
    expect(parseServerLifecycleActionRequest({ action: 'stop' })).toEqual({
      action: 'stop',
    });
    expect(parseServerLifecycleActionRequest({ action: ' restart ' })).toEqual({
      action: 'restart',
    });
  });

  it('rejects non-object request bodies', () => {
    expectInvalidRequest(
      () => parseServerLifecycleActionRequest(null),
      'Request body must be a JSON object with an "action" field.',
    );
    expectInvalidRequest(
      () => parseServerLifecycleActionRequest('start'),
      'Request body must be a JSON object with an "action" field.',
    );
    expectInvalidRequest(
      () => parseServerLifecycleActionRequest(['start']),
      'Request body must be a JSON object with an "action" field.',
    );
  });

  it('rejects missing action field', () => {
    expectInvalidRequest(
      () => parseServerLifecycleActionRequest({}),
      'Missing required field: action',
    );
  });

  it('surfaces action parser errors for invalid action payloads', () => {
    expectInvalidRequest(
      () => parseServerLifecycleActionRequest({ action: 1 }),
      'Field "action" must be a string.',
    );
    expectInvalidRequest(
      () => parseServerLifecycleActionRequest({ action: 'hibernate' }),
      'Unsupported action "hibernate". Supported actions: start, stop, restart.',
    );
  });
});
