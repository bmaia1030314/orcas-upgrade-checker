# Project Context

- **Owner:** brunomaia
- **Project:** vibe
- **Stack:** TBD
- **Created:** 2026-03-15

## Learnings

- Initialized as Lead for the Misfits roster.
- Responsible for routing, reviewer gates, and shipping decisions.
- The current Next.js app already delivers per-server PostgreSQL/MySQL upgrade readiness checks, MySQL report parsing, and PostgreSQL upgrade log analysis, but discovery and checks are still mostly single-server workflows.
- The highest leverage roadmap shape here is: quick UX recovery wins first, then fleet-level workflow features, then reliability platform investments (async jobs + test/observability guardrails).
- For server lifecycle controls, a robust pattern is a single canonical POST endpoint at `app/api/servers/[serverId]/route.ts` with strict request parsing, permission gate (`canModifyServers`), explicit 400/404/409/413/500 statuses, and a follow-up ARM read for post-action state.
- Keep lifecycle action eligibility centralized in `lib/azure/server-lifecycle.ts` so API route and UI button-state logic remain consistent and reversible.
- Provider abstraction now cleanly owns engine-specific ARM lifecycle calls via `performServerLifecycleAction` in `lib/azure/providers/{postgresql,mysql}.ts`, which keeps API/controller code engine-agnostic.
- Upgrade page controls should preserve "Open in Azure" and colocate Start/Stop/Restart beside run-check controls in `components/dashboard/upgrade/upgrade-shared.tsx`, with single-action pending UX and inline feedback.
- Hook-level convention for action workflows: add focused mutation hooks in `lib/hooks/use-upgrade-readiness.ts` and invalidate affected server/readiness queries immediately after success to refresh state predictably.
- Production-safe refactor sequencing for this repo should prioritize: (1) version/source-of-truth consolidation via `lib/azure/upgrade-target-versions.ts`, (2) shared API route auth/error wrappers across `app/api/servers/[serverId]/**`, (3) decomposition of monolithic readiness engines in `lib/azure/upgrade-readiness.ts` and `lib/azure/mysql-upgrade-readiness.ts`, then (4) React Query key/invalidation cleanup in `lib/hooks/use-upgrade-readiness.ts`.
- Behavior-sensitive surfaces that need explicit regression protection are: server state action eligibility (`lib/azure/server-lifecycle.ts` + `app/api/servers/[serverId]/route.ts`), dry-run job lifecycle and polling (`lib/azure/dry-run-workflow.ts`, `components/dashboard/upgrade/dry-run-section.tsx`), and readiness/runbook outputs consumed by `app/dashboard/servers/[serverId]/page.tsx`.
- User preference for this workstream: surgical, reversible refactors only; no feature additions; preserve UX copy/flow and API behavior while improving maintainability.
- Scoped refactor pass was most effective when limited to cross-cutting utility extraction: API server-path builders in `lib/hooks/api-client.ts`, abort-timeout helpers in `lib/azure/errors.ts`, and readiness fallback wrappers in `lib/azure/*-upgrade-readiness.ts`.
- For upgrade page cleanup, small callback deduplication (`handleRunChecks` / `handleGenerateRunbook`) and shared empty-state wiring reduced duplication without changing UX flow or copy.
- Timeout behavior is now regression-protected through dedicated tests in `tests/azure-errors-timeout-utils.test.ts`, complementing existing auth timeout tests.

## Completed Outcomes (2026-03-30)

### Production-Safe Refactor Pass ✅

**Status:** Executed and validated  
**All validations passing:** npm run lint | npm run test (66 tests) | npm run build

**Deliverables:**
1. **Cross-cutting utility extraction**
   - `lib/hooks/api-client.ts`: `buildServerApiPath()`, `buildServerApiEndpoint()`
   - `lib/azure/errors.ts`: `createAbortTimeout()`, `rethrowAbortAsTimeout()`
   - Applied to session auth, ARM requests, readiness checks

2. **Readiness fallback consolidation**
   - `lib/azure/upgrade-readiness.ts`: `pushCheckWithWarningFallback()`
   - `lib/azure/mysql-upgrade-readiness.ts`: `withCheckWarningFallback()`
   - Eliminates repeated try/catch boilerplate

3. **Upgrade page callback deduplication**
   - `app/dashboard/servers/[serverId]/page.tsx`: Local callback aliases, empty-state wiring
   - Zero UX/copy changes

4. **Regression test suite**
   - `tests/azure-errors-timeout-utils.test.ts`: Abort timeout creation/cleanup, abort→timeout mapping
   - Complements existing auth timeout tests

**Scope integrity:** No API contracts, route shapes, UX flows, or readiness semantics changed. Timeout behavior preserved; error handling now unified.
