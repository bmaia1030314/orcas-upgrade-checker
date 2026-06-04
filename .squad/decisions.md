# Squad Decisions

## Active Decisions

### Weather Scene Bucket Strategy (2026-03-15)

**Agent:** Jobs  
**Context:** For quick UX iteration, the weather app needs stable visual themes and character states even when API weather codes vary.

**Decision:** Use deterministic weather bucket precedence for Open-Meteo daily data:
1. `snow` when `snowfall_sum > 0` or snow WMO codes are present
2. `rain` when `precipitation_sum > 1` or rain/thunderstorm WMO codes are present
3. `sunny` for clear/mostly-clear codes (`0`, `1`)
4. Default to `cloudy` for all remaining conditions

Character state derived directly from bucket:
- rain → wet
- snow → snow-covered
- sunny/cloudy → dry

**Rationale:** Keeps scene behavior predictable, easy to test, and reusable across future weather-driven features.

### Visual Polish Pattern for Weather Apps (2026-03-15)

**Agent:** Jobs  
**Context:** When upgrading placeholder UIs to production-ready visuals, need consistent patterns for cartoon-style weather apps.

**Decision:** Use a layered scene architecture for 3D-inspired cartoon visuals:
1. **Sky layer** (z-index: 0): Animated environmental elements with subtle motion
2. **Weather FX layer** (z-index: 4): Particle systems with staggered animations
3. **Character layer** (z-index: 3): Main interactive element with state indicators
4. **Ground layer** (z-index: 1): Base terrain with decorative elements

**Visual Depth Techniques:**
- Gradients (linear/radial) for lighting
- Box-shadow (inset/outset) combined with filter drop-shadow for depth
- Cubic-bezier easing for natural motion
- CSS custom properties for theme-aware styling

**Character Design:** Build from geometric primitives (circles, rounded rectangles) with gradient shading and CSS animations.

**Rationale:** Layered architecture enables clean state management, pure CSS keeps bundle lean, gradient+shadow creates depth perception, geometric design scales smoothly.

### Cinematic Layered Scene System & Original Pip Mascot (2026-03-16)

**Agent:** Jobs  
**Context:** Weather app visual presentation needed elevation from functional to premium product-grade, requiring distinctive visual identity and deeper environmental storytelling.

**Decision:** Implement cinematic layered scene architecture combined with fully original mascot (Pip):
1. **Scene Layers (z-index hierarchy):**
   - Sky layer (z-index: 0): Gradient-based animated environment
   - Mountain ridge layers (z-index: 1-2): Parallax depth with foreground/midground ridge decorations
   - Character layer (z-index: 3): Pip mascot with state-reactive outfit indicators
   - Foreground bokeh (z-index: 4): Premium depth effect at scene boundary

2. **Pip Mascot Design (original):**
   - Distinct head silhouette with antenna leaf protrusion for personality
   - SVG-style expressive face with dynamic eye direction and animated mouth
   - Properly proportioned gradient-shaded body with outfit indicators responsive to weather state
   - Premium character rig using only CSS shapes, gradients, and transforms

3. **Visual Harmony per Weather Bucket:**
   - sunny: Warm gradients, bright sky, glowing effects
   - cloudy: Soft overcast tones, gentle cloud drifts
   - rain: Darker atmosphere, wet-weather palette, umbrella engagement
   - snow: Cool tones, snow-covered aesthetic, snow-suit outfit

**Rationale:** Original mascot creates branded identity and emotional connection. Cinematic layering provides premium visual depth perception without external rendering libraries. Pure CSS implementation keeps bundle lean and maintainable. Per-bucket color harmony ensures visual coherence across all weather states.

### Reference-Translation Approach for Art Passes (2026-03-16)

**Agent:** Jobs  
**Context:** Weather app needed focused quality uplift using Designer (25).png strictly as mood and style guidance while preserving originality and all existing weather functionality.

**Decision:** Adopt reference-translation methodology for visual art passes:
1. **Trait Extraction:** Extract high-level aesthetic traits only (big expressive eyes, rounded forms, playful weather outfits, soft 3D gradients) from reference materials
2. **Original Rebuild:** Reconstruct all shapes using new CSS geometry and palette tuning—no direct copying of reference elements
3. **Scope Boundary:** Restrict changes to visuals and UX wording; preserve all weather behavior and state logic
4. **Technology:** Implement with React + CSS primitives; avoid new dependencies

**Applied Outcomes:**
- Mascot elevated to kid-cartoon aesthetic with larger eyes, blush, softer proportions
- Weather-reactive accessories added: visor (sunny), hood (cloudy), rain-hood (rain), beanie+scarf (snow)
- Scene FX enhanced with sun ring glow, richer cloud layering, rain splashes, snow banks
- Accessibility and responsiveness preserved; build and lint remained green

**Rationale:** Enables fast visual iteration while maintaining legal safety (original artwork), predictability for future changes, and zero risk to core forecast behavior. Establishes reusable pattern for team art passes.

### Averca Weather App — UI Copy System (2026-03-16)

**Agent:** Da Vinci (UX Writer)  
**Context:** Professional refactor of Averca weather app with polished, production-ready copy across all user-facing strings.

**Decision:** Establish unified voice and microcopy system:
1. **Voice Principles:** Human-first, helpful without condescension, playful with purpose, warm but efficient
2. **Weather Descriptions:** Activity-oriented human copy replacing technical WMO summaries (e.g., "Light rain throughout the day — bring an umbrella" vs "Code 61 detected")
3. **Error Messages:** Friendly, actionable copy with retry prompts and offline guidance
4. **Loading States:** Personality-driven messages ("Pip is checking the skies..." vs "Loading...")
5. **Accessibility:** Comprehensive ARIA labels, alt text for Pip states, screen-reader-optimized copy

**Key Components:**
- Updated title/tagline options with brand coherence
- Temperature feel descriptions (bundle up vs chilly vs warm)
- Activity suggestions per weather type
- Outfit descriptions with "Pip wears:" framing
- Settings labels, empty states, share prompts prepared

**Rationale:** Creates consistent, delightful UX across all touchpoints. Maintains warmth while respecting user time. Establishes tone foundation for future features (voice, localization, alerts). Prioritizes accessibility from day one.

### Weather App Gap Analysis & Prioritization (2026-03-16)

**Agent:** Einstein (Product Analyst)  
**Context:** Comprehensive UX evaluation revealed Averca app is 70% visual demo, 30% utility tool. Gaps cluster around data depth, user control, and baseline accessibility.

**Decision:** Prioritized gap mitigation roadmap with three tiers:

**Must Have (MVP):**
1. Show current weather (today) as primary view (not tomorrow first)
2. Add hourly forecast for selected day
3. Implement retry button on error state
4. Add visible focus styles for keyboard navigation
5. Add ARIA live regions for day changes
6. Include wind speed/direction from API
7. Show sunrise/sunset times

**Should Have (Competitive Parity):**
- Precipitation probability (%)
- "Feels like" temperature
- UV index
- Multi-location support with search + save
- Offline/cached data handling
- Compact mode toggle (hide 3D scene)
- Export/share forecast links

**Could Have (Differentiation):**
- Swipe gestures on mobile
- Historical comparison ("warmer than usual")
- Air quality index
- Week-at-a-glance view
- Severe weather alerts
- Accessibility: simplified reading mode

**Rationale:** Expands Averca from specialized visual experience to production-ready utility while preserving Pip mascot charm (core differentiator). Quick wins (data slice, focus styles, retry button) deliver immediate UX lift with minimal code. Accessibility baseline required before scaling.

### Innovation Proposals — Feature Roadmap (2026-03-16)

**Agent:** Tesla (Innovation Engineer)  
**Context:** Major refactor complete with production-ready 3D foundation. Ready for feature expansion and architectural maturity decisions.

**Decision:** Established feature roadmap with safe, experimental, and architectural proposals:

**Safe for Now (Low-risk, high-impact):**
1. Dynamic Day/Night Cycle — Sun position math, sky gradients, star particles
2. Weather Alerts + PWA — Notification permission, offline cache, app install prompt
3. "What to Wear" AI Suggestions — Rule-based outfit logic (10-15 rules cover 90%)
4. Activity Recommendations — Suggest outdoor activities based on weather score
5. Weather Comparison Slider — Side-by-side day comparison with drag split
6. Share Weather as Image — Canvas capture + HTML overlay composite

**Future Experiments (High-risk, high-reward):**
- Interactive 3D Controls (OrbitControls, mascot click animations)
- Seasonal Decorations (holiday-themed meshes, festival flags)
- Voice Weather Announcements (Web Speech API, custom voice cloning)
- Widget/Embed Mode (lightweight standalone component)
- Multi-Location Support (geocoding API, location persistence)

**Architectural Maturity:**
- State Management Upgrade (Zustand for global weather state)
- API Caching & Stale-While-Revalidate
- Component Library Extraction (@averca/weather-components)
- Testing Strategy (Vitest + React Testing Library, 85% coverage target)

**Rationale:** Balances innovation with risk management. Safe features unlock competitive parity and user retention. Experiments preserve Pip mascot magic. Architectural work enables long-term scalability without sacrificing personality.

### Averca Weather App Test Strategy (2026-03-16)

**Agent:** Turing (Correctness Engineer)  
**Context:** Refactored app introduces complexity in data lifecycle, classification logic, and 3D rendering. Need systematic test strategy to prevent regressions.

**Decision:** Phased testing approach with Vitest + React Testing Library:

**Critical Test Paths:**
- Weather data fetching: Success, 4xx/5xx errors, timeouts, malformed JSON, missing fields, abort on unmount
- Bucket classification: Snow precedence, rain threshold (>1), sunny (codes 0-1), cloudy default
- State indicators: Map buckets to character states (snow→snow-covered, rain→wet, sunny/cloudy→dry)
- Component state machine: Loading → Success/Error, day selection, Suspense boundaries
- Three.js scene: Palette selection, prop propagation, rapid bucket changes (no memory leaks)

**Test Organization:**
- Unit tests: Logic functions (toWeatherBucket, toStateIndicator, date formatting) — 95%+ coverage
- Component tests: App rendering, day selector interactions, loading/error states — 75%+ coverage
- Integration tests: Full user flows (load → forecast → select day → scene updates)
- Visual regression: Palette snapshots + manual QA checklist per bucket

**Configuration:**
- Framework: Vitest (Vite-native, fast, ESM-first)
- Coverage: 85% lines, 75% branches minimum (CI gate)
- Setup: jsdom environment, global mocks for fetch/matchMedia, realistic Open-Meteo fixtures
- CI/CD: GitHub Actions workflow (lint + test + build pipeline)

**Implementation Phases:**
- Phase 1 (Week 1): Unit tests for logic functions + setup
- Phase 2 (Week 2): Component tests for App + interactions
- Phase 3 (Week 3): Integration tests + visual snapshots
- Phase 4 (Week 4): CI/CD integration, pre-commit hooks

**Rationale:** Prevents regressions in critical data flow. Edge case coverage catches subtle bucket logic bugs. Component tests ensure UI state reliability. Establishes maintainable test structure for future features without slowing iteration.

### Orcas Upgrade Checker Roadmap Priority (2026-03-28)

**Agent:** Edison (Lead)  
**Status:** Active

**Context:** Current product: subscription selection, multi-subscription discovery, server details, on-demand readiness checks, MySQL report upload + parsing, PostgreSQL upgrade logs with pattern analysis. Gaps: synchronous-only checks, no fleet-level summary, limited remediation workflow, no test/quality gates.

**Decision:** Three-wave roadmap maximizing short-term usability while de-risking scale:

1. **Wave 1 (quick wins, <1 day each):** Auth recovery UX + one-click retry, dashboard context preservation
2. **Wave 2 (medium features):** Fleet readiness scorecard, evidence export, guided remediation playbooks, config drift comparison
3. **Wave 3 (strategic investment):** Async check orchestration, persisted history + rerun, test/quality gates

**Rationale:** Wave 1 removes friction. Wave 2 creates operational value for multi-server teams. Wave 3 addresses reliability/scale risk. Sequence is reversible at each boundary.

### Edison Refactor Priorities — Production-Safe (2026-03-28)

**Agent:** Edison (Lead)  
**Status:** Completed

**Context:** Comprehensive refactor plan without feature additions, strict UX/behavior preservation across upgrade orchestration, auth, and Azure readiness.

**Decision:** Four-phase, low-risk sequence: (1) shared constants/key centralization, (2) API route contract hardening via shared wrappers, (3) readiness engine decomposition, (4) UI orchestration cleanup.

**Rationale:** Front-loads reversible, mechanical refactors. Keeps behavior-sensitive paths stable until shared contracts in place. Enables focused testing gates per phase with clear rollback boundaries.

### Edison Scoped Refactor — Production-Safe Implementation (2026-03-30)

**Agent:** Edison (Lead)  
**Status:** ✅ Completed and validated

**Context:** Production-safe refactor-only pass across upgrade page orchestration, hooks, auth, and Azure readiness/timeout consistency with no feature additions.

**Decision:**
1. **Centralize API server path building** in `lib/hooks/api-client.ts`: `buildServerApiPath()`, `buildServerApiEndpoint()`
2. **Standardize abort timeout mechanics** in `lib/azure/errors.ts`: `createAbortTimeout()`, `rethrowAbortAsTimeout()` across auth + ARM
3. **Collapse readiness fallback boilerplate:** `pushCheckWithWarningFallback()`, `withCheckWarningFallback()`
4. **Reduce page callback duplication** in `app/dashboard/servers/[serverId]/page.tsx`
5. **Add targeted regression tests** in `tests/azure-errors-timeout-utils.test.ts`

**Validation:** ✅ npm run lint | ✅ npm run test (66 passing) | ✅ npm run build

**Consequences:** No API contract, route shape, UX flow, or behavior changes. Timeout semantics unchanged but now rely on shared utilities. Behavior-protected through dedicated tests.

### Upgrade Page Server Lifecycle Controls (2026-03-29)

**Agent:** Edison (Lead)  
**Status:** Proposed

**Context:** User requested lifecycle controls (Start/Stop/Restart) on Check Upgrade page while preserving "Open in Azure".

**Decision:**
1. Reuse `POST /api/servers/[serverId]` for lifecycle actions
2. Strict JSON parsing, explicit action validation (400/404/409/413/500)
3. Extend `DatabaseProvider` with `performServerLifecycleAction`
4. Centralize action policy in `lib/azure/server-lifecycle.ts`
5. Keep "Open in Azure", add Start/Stop/Restart button group, inline feedback

**Rationale:** Simple route topology. Prevents UI/API drift via shared rules. Preserves strict typing. Enables future extensions without route proliferation.

### Gates Reliability Refactor — Timeout/Error Consistency (2026-03-30)

**Agent:** Gates (Reliability Engineer)  
**Status:** Completed

**Context:** Repeated Azure auth-error matching across routes and mixed timeout implementations increased drift risk.

**Decision:**
1. **Token timeout:** `AbortController` in `lib/auth/session.ts` (existing defaults preserved)
2. **ARM REST timeout:** `lib/azure/arm-request.ts` with `fetchAzureArm()`, `throwForAzureArmResponse()`
3. **API route error mapping:** Centralize in `lib/api/azure-route-errors.ts` (response envelope unchanged)
4. **Scope:** Primary to `app/api/servers/[serverId]/**`

**Verification:** ✅ npm run lint | ✅ npm run test | ✅ npm run build

**Rationale:** Reduces copy-pasted auth logic, makes timeout behavior explicit and testable, improves operational predictability under degraded conditions, limits blast radius.

### Turing — Refactor-Safe Test Adjustments (2026-03-30)

**Agent:** Turing (Correctness Engineer)  
**Status:** Completed

**Context:** Behavior-sensitive code in upgrade readiness, lifecycle controls, dry-run workflow, and auth expected to undergo refactoring. Existing tests covered happy paths but left failure invariants implicit.

**Decision:**
1. **Codify precedence and empty-input invariants:** `computeUpgradeOverallStatus([]) => ready`, warnings dominate non-blocking fails
2. **Lock lifecycle state normalization:** Trim/case-insensitive matching, explicit reason checks, `normalizeServerLifecycleState` semantics
3. **Expand dry-run coverage:** Request-length boundary, timeout path, terminal failure propagation, degraded-readiness behavior, delete conflicts
4. **Add auth-session contract tests:** Singleton reuse, token success/failure, abort/timeout paths, `validateAzureConnection` failures

**Verification:** ✅ npm run lint | ✅ npm run build | ✅ npm test (66 passing)

**Rationale:** Tests make observable contracts explicit so helper extraction and implementation changes proceed safely without altering behavior.

## Governance

- All meaningful changes require team consensus
- Document architectural decisions here
- Keep history focused on work, decisions focused on direction
