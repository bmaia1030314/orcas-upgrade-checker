---
name: "server-lifecycle-controls"
description: "Implement consistent Start/Stop/Restart controls across API, provider layer, hooks, and UI with explicit error semantics"
domain: "full-stack-pattern"
confidence: "high"
source: "edison"
---

## Context
Use when adding server lifecycle controls to an operations dashboard where state-sensitive actions must be exposed safely and consistently across backend and frontend.

## Patterns

### Single canonical action endpoint
- Prefer a single resource endpoint (`POST /api/servers/[serverId]`) with `{ action }` payload over one route per action.
- Keep `GET` and `POST` side-by-side for discoverability and shared resource parsing.

### Shared action policy module
- Put action availability rules in one shared helper (e.g., `lib/azure/server-lifecycle.ts`).
- Reuse it in both API validation and UI button enablement to avoid drift.
- Include explicit reasons for disallowed actions to power UI tooltips and API 409 messages.

### Provider abstraction first
- Add action method to provider interface (`performServerLifecycleAction`).
- Implement engine-specific SDK calls in each provider class.
- Keep route code provider-agnostic.

### Explicit API error contract
- Validate JSON body with size limits.
- Return explicit statuses:
  - `400` malformed payload/invalid action
  - `404` resource missing
  - `409` action-state conflict
  - `413` payload too large
  - `500` runtime failure
- Do not swallow broad errors; map known classes and pass through explicit messages.

### Hook + UI mutation flow
- Create focused mutation hook with strict request/response types.
- Invalidate server/readiness queries on success.
- In UI: single pending action at a time, action-specific spinner label, inline success/error feedback, state text refresh after mutation.

## Anti-Patterns
- Duplicating action-eligibility logic separately in API and UI.
- Creating one ad-hoc route per lifecycle action (`/start`, `/stop`, `/restart`) without need.
- Returning generic `500` for validation and conflict scenarios.
- Firing lifecycle action without refreshing server state/readiness caches.
