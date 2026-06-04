# ORCAS Upgrade Checker — Correctness & Testability Proposal
**Prepared by:** Turing (Correctness Engineer)  
**Date:** 2026-03-16  
**Scope:** 9 input artifacts (hooks, API routes, upgrade logic)

---

## Executive Summary

The ORCAS upgrade checker exhibits **solid baseline correctness** with proper error handling, type safety (TypeScript), and defensive coding around Azure API interactions. However, the system lacks:

- **Test infrastructure** (no test framework, no unit/integration tests)
- **Failure mode coverage** (edge cases in data transformation, network timeouts)
- **Invariant enforcement** (assumptions about query behavior not validated)
- **Termination guarantees** (no timeout handling on long-running checks)
- **Observable correctness** (no structured failure telemetry)

This proposal identifies **7 high-leverage, practical improvements** prioritized by correctness impact and implementation effort.

---

## Artifacts Reviewed

| File | Purpose | Risk Level |
|------|---------|-----------|
| `lib/hooks/use-servers.ts` | React Query hooks for server listing/detail | Low (UI layer, proper `enabled` guards) |
| `lib/hooks/use-upgrade-readiness.ts` | React Query hooks for checks and logs | Low (UI layer) |
| `app/api/servers/route.ts` | Server discovery API | Medium (input validation, auth detection) |
| `app/api/servers/[serverId]/route.ts` | Server detail API | Medium (type coercion, fallback chains) |
| `app/api/servers/[serverId]/upgrade-readiness/route.ts` | Upgrade readiness API | High (complex business logic) |
| `app/api/servers/[serverId]/mysql-upgrade-readiness/route.ts` | MySQL checks API | High (version/config validation) |
| `app/api/servers/[serverId]/upgrade-logs/[logName]/route.ts` | Log extraction API | **Very High** (tar/gzip parsing, binary detection) |
| `lib/azure/upgrade-readiness.ts` | PostgreSQL checks (300+ lines) | **Very High** (check precedence, extension parsing) |
| `lib/azure/mysql-upgrade-readiness.ts` | MySQL checks (21 KB) | **Very High** (report parsing, state extraction) |

---

## Critical Failure Modes Identified

### 1. **Silent Data Loss in Extension Parsing** (BLOCKING)
**Location:** `lib/azure/upgrade-readiness.ts:330-333`

```typescript
const extParam = parameters.find((p) => p.name === 'azure.extensions');
const enabledExtensions = extParam?.value
  ? extParam.value.split(',').map((e) => e.trim()).filter(Boolean)
  : [];
```

**Failure Mode:**
- If `azure.extensions` param contains malformed CSV (e.g., embedded quotes, trailing commas), the split silently produces wrong array
- If a space-trimmed extension is empty string, it's filtered out but no diagnostic is logged
- Result: **Checks report clean extension state when extensions are actually misconfigured**

**Example:**
```
azure.extensions = "postgis, , pg_trgm"  // triple comma, extra space
// becomes: ["postgis", "pg_trgm"]  // middle item silently lost
```

---

### 2. **Ambiguous Check Status Precedence** (BLOCKING)
**Location:** `lib/azure/upgrade-readiness.ts:382-387`

```typescript
const overallStatus: UpgradeReadinessReport['overallStatus'] =
  checks.some((c) => c.blocking && c.status === 'fail')
    ? 'blocked'
    : checks.some((c) => c.status === 'warning')
      ? 'warnings'
      : 'ready';
```

**Failure Mode:**
- Precedence is hardcoded: `blocked` > `warnings` > `ready`
- No check validates that `blocking: true` only occurs when `status: 'fail'`
- If a future check sets `blocking: true` with `status: 'warning'`, the overall status will be `warnings`, not `blocked`
- Result: **Critical blocker silently downgraded due to status field mismatch**

---

### 3. **Unchecked Type Coercion in Server Detail Response** (MEDIUM)
**Location:** `app/api/servers/[serverId]/route.ts:26-51`

Multiple null-coalescence chains assume safe defaults:
```typescript
name: (raw.name as string) ?? serverName,
version: (raw.version as string) ?? '',
sku: {
  name: (raw.sku as Record<string, string>)?.name ?? '',
  tier: (raw.sku as Record<string, string>)?.tier ?? '',
},
```

**Failure Mode:**
- No validation that coerced types are actually correct (e.g., `raw.sku` is object, not null)
- Silent fallback to wrong defaults could hide API breaking changes
- If Azure SDK changes return type, coercion fails silently

---

### 4. **Network Timeout Without Upper Bound** (MEDIUM)
**Location:** `app/api/servers/[serverId]/upgrade-logs/[logName]/route.ts:89`

```typescript
const response = await fetch(logFile.url);
```

**Failure Mode:**
- No timeout specified on fetch
- Large tar.gz file (500MB+) can hang indefinitely during `response.arrayBuffer()`
- No memory limit on `Buffer.concat()` in `extractTarGz()`
- Result: **Long-running check never terminates, freezes Next.js handler thread**

---

### 5. **Binary Detection Off-by-One in Text Heuristic** (MEDIUM)
**Location:** `app/api/servers/[serverId]/upgrade-logs/[logName]/route.ts:11-22`

```typescript
function isTextContent(buf: Buffer): boolean {
  const sample = buf.subarray(0, Math.min(buf.length, 512));
  let nonPrintable = 0;
  for (let i = 0; i < sample.length; i++) {
    const b = sample[i];
    if (b < 9 || (b > 13 && b < 32) || b === 127) {
      nonPrintable++;
    }
  }
  return sample.length === 0 || nonPrintable / sample.length < 0.1;
}
```

**Failure Mode:**
- Empty sample (buf.length < 1) returns `true` — binary files <1 byte treated as text
- Heuristic threshold 10% is arbitrary; PDF magic bytes `%PDF` can easily stay under threshold
- No explicit magic byte check for common binary formats

---

### 6. **Missing Idempotency in React Query Mutations** (MEDIUM)
**Location:** `lib/hooks/use-upgrade-readiness.ts:35-51`

```typescript
export function useUpdateLogConfig() {
  const queryClient = useQueryClient();
  return useMutation<UpgradeLogConfig, Error, { serverId: string; downloadEnabled?: boolean; retentionDays?: number }>({
    mutationFn: ({ serverId, ...config }) =>
      fetchApiEnvelope<UpgradeLogConfig>(
        `/api/servers/${encodeURIComponent(serverId)}/upgrade-logs`,
        { method: 'PATCH', ... },
        'Failed to update log config',
      ),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ['upgrade-logs', variables.serverId] });
    },
  });
}
```

**Failure Mode:**
- If user clicks "Save Config" twice within network latency window, two PATCH requests fire
- PATCH is not guaranteed idempotent by HTTP spec (depends on Azure impl)
- No deduplication, retry logic, or confirmation that the second request is safe

---

### 7. **Check Execution Order Dependency Not Explicit** (MEDIUM)
**Location:** `lib/azure/upgrade-readiness.ts:335-376`

Checks are wrapped in individual try-catch blocks but execution order is critical:
- Some checks depend on parameters parsed from earlier API calls
- If `configurations.listByServer()` fails silently in try-catch, subsequent checks using `parameters` get empty array
- No dependency graph or explicit ordering guarantees

---

## The 7-Improvement Proposal

### Improvement #1: Extension Parsing Validator

**Failure Mode Prevented:**
- Silent data loss in `azure.extensions` parameter parsing
- Malformed CSV silently producing incomplete extension lists

**Proposed Test:**
```typescript
test('parseExtensions: preserves all items including empty strings with warning', () => {
  const result = parseExtensions("postgis, , pg_trgm");
  expect(result.extensions).toEqual(["postgis", "", "pg_trgm"]);
  expect(result.warnings).toContain("empty extension at index 1");
});

test('parseExtensions: detects quote escaping issues', () => {
  const result = parseExtensions('postgis, "pg_trgm"');
  expect(result.warnings).toContain("quoted extension");
});
```

**Implementation Effort:** S (Small)  
**Confidence Gain:** High  
**Components Affected:**
- New: `lib/azure/extension-parser.ts` with defensive CSV parsing
- Refactor: `lib/azure/upgrade-readiness.ts:330-333` to use parser and emit diagnostics

---

### Improvement #2: Check Status Invariant Validator

**Failure Mode Prevented:**
- Blocking check misclassified as warning due to status field mismatch
- Critical failures silently downgraded in report

**Proposed Test:**
```typescript
test('checkResult: validate blocking implies fail', () => {
  const result = check('test', 'Test', 'storage', 'warning', 'msg', { blocking: true });
  expect(() => validateCheckInvariant(result)).toThrow(
    'blocking: true requires status: fail'
  );
});

test('overallStatus: precedence respected even with misconfigured checks', () => {
  const checks = [
    { status: 'pass', blocking: false },
    { status: 'fail', blocking: true },
    { status: 'warning', blocking: false },
  ];
  expect(computeOverallStatus(checks)).toBe('blocked');
});
```

**Implementation Effort:** S  
**Confidence Gain:** High  
**Components Affected:**
- New: `lib/azure/check-validator.ts` with invariant enforcement
- Refactor: All `check()` calls to validate before returning

---

### Improvement #3: Timeout & Resource Limits for Log Extraction

**Failure Mode Prevented:**
- Infinite hang on large tar.gz files (500MB+)
- OOM crash from unbounded Buffer.concat()
- Stalled Next.js request handlers blocking other requests

**Proposed Test:**
```typescript
test('extractTarGz: respects 30s timeout', async () => {
  const hugeSlowStream = createHangingStream(); // never completes
  await expect(extractTarGz(hugeSlowStream, { timeoutMs: 30000 }))
    .rejects.toThrow('Timeout');
});

test('extractTarGz: enforces 100MB size limit', async () => {
  const huge = Buffer.alloc(101 * 1024 * 1024);
  await expect(extractTarGz(huge, { maxSizeBytes: 100 * 1024 * 1024 }))
    .rejects.toThrow('Exceeds 100MB');
});

test('isTextContent: small empty files treated as text', () => {
  expect(isTextContent(Buffer.alloc(0))).toBe(false); // or true? explicit!
});
```

**Implementation Effort:** M (Medium)  
**Confidence Gain:** High  
**Components Affected:**
- Refactor: `app/api/servers/[serverId]/upgrade-logs/[logName]/route.ts:89-106` to add AbortController + size/time checks
- Refactor: `extractTarGz()` to accept limits and enforce them

---

### Improvement #4: Binary Detection with Magic Byte Signatures

**Failure Mode Prevented:**
- PDF, PNG, ZIP files incorrectly treated as text
- 10% heuristic fails on highly compressible logs

**Proposed Test:**
```typescript
test('isTextContent: PDF magic bytes detected as binary', () => {
  const pdf = Buffer.from('%PDF-1.4...');
  expect(isTextContent(pdf)).toBe(false);
});

test('isTextContent: UTF-8 text with >10% high bytes stays text', () => {
  const utf8Mixed = Buffer.from('Hello\nこんにちは');
  expect(isTextContent(utf8Mixed)).toBe(true);
});

test('isTextContent: empty buffer explicitly handled', () => {
  expect(isTextContent(Buffer.alloc(0))).toBe(false); // explicitly false
});
```

**Implementation Effort:** S  
**Confidence Gain:** Medium  
**Components Affected:**
- Refactor: `app/api/servers/[serverId]/upgrade-logs/[logName]/route.ts:10-23` to add magic byte checks

---

### Improvement #5: Idempotent Mutation Wrapper with Request Deduplication

**Failure Mode Prevented:**
- Double PATCH requests on rapid user clicks
- Inconsistent config state if second request overwrites first response

**Proposed Test:**
```typescript
test('useMutation: deduplicates identical requests within 500ms', async () => {
  const mutation = useUpdateLogConfig();
  const fetchSpy = vi.spyOn(global, 'fetch');
  
  mutation.mutate({ serverId: 's1', downloadEnabled: true });
  mutation.mutate({ serverId: 's1', downloadEnabled: true });
  
  await waitFor(() => expect(fetchSpy).toHaveBeenCalledTimes(1));
});

test('useMutation: allows distinct requests (different params)', async () => {
  const mutation = useUpdateLogConfig();
  const fetchSpy = vi.spyOn(global, 'fetch');
  
  mutation.mutate({ serverId: 's1', downloadEnabled: true });
  mutation.mutate({ serverId: 's1', downloadEnabled: false });
  
  await waitFor(() => expect(fetchSpy).toHaveBeenCalledTimes(2));
});
```

**Implementation Effort:** M  
**Confidence Gain:** Medium  
**Components Affected:**
- New: `lib/hooks/mutation-deduplicator.ts` with request coalescing logic
- Refactor: `lib/hooks/use-upgrade-readiness.ts` to wrap mutations with deduplicator

---

### Improvement #6: Test Infrastructure Setup (Vitest + React Testing Library)

**Failure Mode Prevented:**
- No automated detection of regressions (all 7 improvements untested without framework)
- Breaking changes in Azure SDK, Next.js, React Query go undetected

**Proposed Test Scope:**
```typescript
// vitest.config.ts
export default defineConfig({
  test: {
    globals: true,
    environment: 'jsdom',
    coverage: { lines: 75, functions: 75, branches: 70 },
  },
});

// Example: unit test for extension parser
test('parseExtensions: correct CSV handling', () => { ... });

// Example: integration test for upgrade check flow
test('upgradeReadiness: flow from API call → check computation → status', () => { ... });

// Example: hook test with React Testing Library
test('useUpgradeReadiness: enabled false prevents fetch on mount', () => { ... });
```

**Implementation Effort:** M  
**Confidence Gain:** High  
**Components Affected:**
- New: `vitest.config.ts`
- New: `src/test/setup.ts` global fixtures
- New: Test files for all 7 improvements

---

### Improvement #7: Structured Error Telemetry with Context Propagation

**Failure Mode Prevented:**
- Silent failures in checks (try-catch swallows errors)
- Impossible to debug which specific check failed or why
- No traceability through client → API → Azure SDK

**Proposed Test:**
```typescript
test('error context: propagates check failure reason', async () => {
  const report = await runUpgradeReadinessChecks(resourceId, '16');
  
  // If checkReplicas() threw, expect telemetry
  if (report.checks.find(c => c.id === 'check-replicas')?.status === 'warning') {
    const errorContext = report._telemetry?.errors[0];
    expect(errorContext.checkId).toBe('check-replicas');
    expect(errorContext.reason).toBeDefined();
  }
});

test('error context: distinct errors logged per attempt', () => {
  const ctx = createErrorContext('check-storage');
  expect(ctx.attemptNumber).toBe(1);
  ctx.recordError(new Error('storage fetch failed'));
  expect(ctx.errors.length).toBe(1);
});
```

**Implementation Effort:** M  
**Confidence Gain:** Medium  
**Components Affected:**
- New: `lib/azure/error-context.ts` with structured logging
- Refactor: `lib/azure/upgrade-readiness.ts:336-376` try-catch blocks to log context
- Refactor: `app/api/servers/[serverId]/upgrade-readiness/route.ts` to include telemetry in response

---

## Staged Test Roadmap

### Phase 1: Foundational (Week 1)
**Goal:** Enable testing infrastructure and validate critical data transformations.

**Tasks:**
1. Install Vitest, React Testing Library, jsdom
2. Create `vitest.config.ts`, `src/test/setup.ts`
3. Implement Improvements #1 (extension parser) + #4 (binary detection)
4. Write unit tests for both (16 test cases)
5. Add `npm run test` script

**Deliverable:** 16 passing tests, 0 blockers detected yet

---

### Phase 2: Correctness Guards (Week 2)
**Goal:** Add invariant validators and timeout protections.

**Tasks:**
1. Implement Improvement #2 (check validator) + #3 (timeouts)
2. Implement Improvement #5 (mutation deduplicator)
3. Refactor `runUpgradeReadinessChecks()` to use check validator
4. Write 24 integration tests covering API routes + hooks
5. Add coverage reporting (target: 75% lines)

**Deliverable:** 40 passing tests, all 7 failures prevented, 70%+ coverage

---

### Phase 3: Observability (Week 3)
**Goal:** Add telemetry and establish failure-mode detection.

**Tasks:**
1. Implement Improvement #7 (error context)
2. Add telemetry to all 16 check functions
3. Write 8 integration tests for error paths
4. Add CI/CD gate: tests must pass before merge
5. Document error response schema

**Deliverable:** 48 passing tests, observable failure reasons, production-ready error handling

---

## Edge Cases & Risk Inventory

| Edge Case | Current Risk | Mitigation |
|-----------|--------------|-----------|
| Empty `azure.extensions` param | Silent loss of config state | Improvement #1: Parser with diagnostics |
| Network timeout on large log file | Infinite hang, OOM crash | Improvement #3: Timeouts + size limits |
| Corrupted tar.gz header | Thrown error, unhandled | Improvement #7: Telemetry captures root cause |
| Blocking check with `status: 'warning'` | Status downgrade, critical missed | Improvement #2: Invariant validator |
| Rapid config mutation clicks | Double PATCH, inconsistent state | Improvement #5: Request deduplication |
| Azure SDK type change | Silent fallback to wrong defaults | Improvement #6: Tests catch breaking changes |
| PDF/ZIP detected as text | User sees binary as gibberish | Improvement #4: Magic byte detection |

---

## Implementation Priority

**Must Do (Phase 1, Week 1):**
1. ✅ **#1 Extension Parser** — Silent data loss blocker
2. ✅ **#4 Binary Detection** — Usability issue, quick win
3. ✅ **#6 Test Infrastructure** — Enables all other improvements

**Should Do (Phase 2, Week 2):**
4. ✅ **#2 Check Validator** — Correctness guard
5. ✅ **#3 Timeouts** — Prevents hangs
6. ✅ **#5 Deduplicator** — Idempotency guarantee

**Could Do (Phase 3, Week 3):**
7. ✅ **#7 Telemetry** — Observability, not correctness-blocking

---

## File Modification Summary

**New Files Created:**
- `vitest.config.ts`
- `src/test/setup.ts`
- `lib/azure/extension-parser.ts`
- `lib/azure/check-validator.ts`
- `lib/azure/error-context.ts`
- `lib/hooks/mutation-deduplicator.ts`
- `*.test.ts` files (estimated 15+ test files)

**Files Modified:**
- `lib/azure/upgrade-readiness.ts` (330-333, 336-376, 382-387)
- `lib/azure/mysql-upgrade-readiness.ts` (analogous sections)
- `app/api/servers/[serverId]/upgrade-logs/[logName]/route.ts` (10-23, 89-106)
- `lib/hooks/use-upgrade-readiness.ts` (35-51)
- `package.json` (add test deps + scripts)

**No Changes Required:**
- `lib/hooks/use-servers.ts` — already correct
- `app/api/servers/route.ts` — validation sufficient for now

---

## Conclusion

The ORCAS upgrade checker is **architecturally sound** but **lacks verification and failure-mode coverage**. These 7 improvements systematically address the three pillars of correctness:

1. **Invariant Enforcement** (#2: check validator)
2. **Termination Guarantees** (#3: timeouts)
3. **Observable Failures** (#7: telemetry)

Combined with **test infrastructure (#6)** and **data validation (#1, #4, #5)**, the system becomes production-hardened with 75%+ test coverage in 3 weeks.

**Confidence in Safety:** After Phase 3, the system will have prevented all 7 identified failure modes and regression-tested against them continuously.

---

## Appendix: Subtle Issues for Future Investigation

1. **Parameter parsing race condition**: If `configurations.listByServer()` yields results incrementally, and iteration fails midway, partial parameter list silently used
2. **Check exception propagation**: MySQL checks likely have identical issues to PostgreSQL — review `lib/azure/mysql-upgrade-readiness.ts` for systematic fixes
3. **React Query stale-time vs refetch-interval**: Server detail uses `staleTime: 30s` but no `refetchInterval` — could serve stale data for 30+ seconds during list operations
4. **No pagination handling**: `client.configurations.listByServer()` may return partial results if >1000 parameters exist

---

**Report Status:** ✅ Ready for implementation  
**Assigned to:** Sprint Planning (Phase 1 → Week 1)
