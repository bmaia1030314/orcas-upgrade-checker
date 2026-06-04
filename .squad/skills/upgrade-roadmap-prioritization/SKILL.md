---
name: "upgrade-roadmap-prioritization"
description: "Prioritize product+engineering roadmap for upgrade-assessment apps with quick wins, medium features, and strategic investments"
domain: "product-planning"
confidence: "high"
source: "edison"
---

## Context
Use when planning roadmap work for operational tools (cloud/database upgrade checkers) that already have baseline checks but need stronger user workflow and scale reliability.

## Patterns

### Three-wave sequencing
1. **Wave 1 (quick wins):** remove friction in existing flow (auth recovery, context persistence, retry UX).
2. **Wave 2 (medium features):** add high-user-value workflow capabilities (fleet prioritization, remediation guidance, evidence export).
3. **Wave 3 (strategic investment):** address scaling/reliability risks (async orchestration, run history, test gates).

### Opportunity card format
For each opportunity, always define:
- **Impact:** High / Medium / Low
- **Effort:** S / M / L
- **Why now:** immediate business or risk driver
- **First thin slice:** smallest shippable increment (1 sprint-safe)

### Dependency-first ordering
- Ship quick wins first only if they do not block strategic infra.
- Place shared platform enablers (async runs, data model for history) before dependent UX features.
- Keep at least one strategic item in top priorities to avoid “feature-only” drift.

### Trade-off framing
- Tag each item as primarily **user-value** or **risk-reduction**.
- For each medium/large item, state one reversible scope cut to de-risk delivery.

## Anti-Patterns
- Starting with broad feature expansion before fixing workflow friction.
- Prioritizing only UX polish without reliability/test investment.
- Defining roadmap items without a concrete first thin slice.
