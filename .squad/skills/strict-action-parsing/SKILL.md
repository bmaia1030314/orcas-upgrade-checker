---
name: "strict-action-parsing"
description: "Build strongly-typed action parsers with explicit validation errors and deterministic tests"
domain: "correctness"
confidence: "high"
source: "turing"
---

## Context
Use for API endpoints that accept command/action payloads (especially operational actions like start/stop/restart) where ambiguous validation causes safety or workflow failures.

## Patterns

### Typed whitelist as single source of truth
- Define allowed actions as an `as const` tuple.
- Derive runtime checks from the tuple and align it with a union type.

```ts
export const ACTIONS = ['start', 'stop', 'restart'] as const;
export type LifecycleAction = (typeof ACTIONS)[number];
```

### Two-layer parser structure
1. **Value parser** for `action: unknown -> LifecycleAction`
2. **Body parser** for `body: unknown -> { action: LifecycleAction }`

This keeps tests focused and route handlers thin.

### Explicit error contract
Emit deterministic, user-readable errors for each failure mode:
- wrong primitive type,
- empty string after trim,
- unsupported value (include supported list),
- non-object body,
- missing required field.

Use a dedicated request-validation error class (`InvalidRequestError`) for these failures.

### Deterministic test strategy
- Test each accepted action.
- Test normalization rules (e.g., trim).
- Test each rejection path with **exact message** assertions.
- Add type-level assertions (`expectTypeOf`) to prevent accidental widening.

## Example

```ts
export function parseAction(value: unknown): LifecycleAction {
  if (typeof value !== 'string') throw new InvalidRequestError('Field "action" must be a string.');
  const normalized = value.trim();
  if (!normalized) throw new InvalidRequestError('Field "action" must be a non-empty string.');
  if (!ACTIONS.some((a) => a === normalized)) {
    throw new InvalidRequestError(`Unsupported action "${normalized}". Supported actions: ${ACTIONS.join(', ')}.`);
  }
  return normalized;
}
```

## Anti-Patterns
- Accepting arbitrary strings and validating later in provider code.
- Returning generic `"Invalid request"` messages for distinct failure causes.
- Mixing body-shape and action-value validation in one untestable branch.
- Keeping separate runtime/action lists that can drift out of sync.
