---
name: "production-safe-refactor-planning"
description: "Identify and sequence high-value low-risk refactors in operational dashboards without behavior changes"
domain: "delivery-planning"
confidence: "high"
source: "edison"
---

## Context
Use when a user asks for a comprehensive refactor that must preserve UX/API behavior in a production-oriented app (especially Next.js + API routes + cloud integrations).

## Patterns

### Four-pass assessment model
1. **Surface map:** enumerate target files, tests, and route boundaries.
2. **Duplication scan:** identify repeated constants, auth/error handling, query keys, and mutation orchestration.
3. **Risk tagging:** classify each opportunity by behavior sensitivity (UI, API contract, async workflow).
4. **Sequencing:** prioritize mechanical refactors before structural extraction.

### Opportunity card format (required)
For each refactor opportunity, capture:
- **Why now**
- **Concrete scope** (exact files/functions)
- **Risk level** (minimal/low/medium)
- **Behavior-sensitive?** (yes/no + why)
- **Tests required** (specific files or new cases)

### Squad-aligned ownership split
- **Tesla:** architecture and extraction boundaries.
- **Gates:** safety, auth/error contracts, operational resilience.
- **Turing:** behavior equivalence and regression guardrails.
- **Jobs:** DX/tooling simplification and repetitive flow cleanup.

### Behavior-sensitive hotspots heuristic
Treat as high-sensitivity by default:
- Lifecycle/action state machines
- Async workflows with polling/retries/timeouts
- API error/status contract mapping
- Data-shaping logic feeding UI summaries

### Low-risk first sequencing
1. Constants + key centralization
2. Shared wrappers/helpers for repeated route logic
3. Module decomposition preserving existing contracts
4. UI orchestration deduplication

## Anti-Patterns
- Mixing feature additions into refactor slices.
- Refactoring large modules before establishing shared contract helpers.
- “Cleanup” changes without a corresponding regression test gate.
- Altering user-visible copy/flow during a behavior-preserving refactor request.
