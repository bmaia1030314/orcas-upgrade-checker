# Squad Team

> vibe

## Coordinator

| Name | Role | Notes |
|------|------|-------|
| Squad | Coordinator | Routes work, enforces handoffs and reviewer gates. |

## Members

| Name | Role | Charter | Status |
|------|------|---------|--------|
| Edison | Lead | `.squad/agents/edison/charter.md` | ✅ Active |
| Einstein | Product Analyst | `.squad/agents/einstein/charter.md` | ✅ Active |
| Tesla | Innovation Engineer | `.squad/agents/tesla/charter.md` | ✅ Active |
| Turing | Correctness Engineer | `.squad/agents/turing/charter.md` | ✅ Active |
| Jobs | Tooling Engineer | `.squad/agents/jobs/charter.md` | ✅ Active |
| Gates | Security & Scale Engineer | `.squad/agents/gates/charter.md` | ✅ Active |
| Da Vinci | UX Writer | `.squad/agents/davinci/charter.md` | ✅ Active |
| Scribe | Session Logger | `.squad/agents/scribe/charter.md` | 📋 Silent |
| Ralph | Work Monitor | — | 🔄 Monitor |

## Coding Agent

<!-- copilot-auto-assign: false -->

| Name | Role | Charter | Status |
|------|------|---------|--------|
| @copilot | Coding Agent | — | 🤖 Coding Agent |

### Capabilities

**🟢 Good fit — auto-route when enabled:**
- Bug fixes with clear reproduction steps
- Test coverage updates and flaky test fixes
- Lint and style cleanups
- Dependency updates
- Small isolated features with explicit acceptance criteria

**🟡 Needs review — route with squad review required:**
- Medium features with clear specs
- Refactors backed by existing tests
- API additions that follow established patterns

**🔴 Not suitable — route to squad member instead:**
- Architecture and system design decisions
- Security-sensitive changes (auth, encryption, access control)
- Ambiguous requirements requiring product clarification

## Project Context

- **Owner:** brunomaia
- **Project:** vibe
- **Stack:** TBD
- **Description:** New project initialized with the Misfits operating model.
- **Created:** 2026-03-15
