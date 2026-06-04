# Project Context

- **Owner:** brunomaia
- **Project:** vibe
- **Stack:** React 18 + Vite 5 + TypeScript 5
- **Created:** 2026-03-15

## Work Summary

### 2026-03-15: Averca Weather App Build
✅ **Completed**
- Built full React+Vite+TypeScript weather application
- npm run build validation passed
- Created reusable weather-scene-mapping skill
- Documented deterministic weather bucket strategy in decisions.md

## Learnings

- Initialized as tooling and DX lead.
- Focuses on reducing friction in setup, scripts, and command surfaces.
- Built a reusable weather-scene pattern: Open-Meteo daily WMO codes mapped into sunny/cloudy/rain/snow buckets with character state outputs (dry/wet/snow-covered) for fast UI prototyping.
- Weather bucket precedence (snow > rain > sunny > cloudy) ensures predictable UI behavior for quick iteration.
- Skill-based approach enables pattern reuse across multiple weather-driven features.

### 2026-03-15: Visual Polish Upgrade
✅ **Completed**
- Upgraded weather app from basic placeholder to product-grade 3D cartoon aesthetic
- Built layered scene architecture: sky layer (sun/clouds), weather FX layer (rain/snow), character layer, ground layer with decorative grass
- Replaced emoji head with custom SVG-style face using CSS shapes (eyes with highlights, rounded mouth)
- Added 3D depth through: gradient shading, inset/outset box-shadows, radial gradients, drop-shadow filters
- Enhanced character with animated arms, proper body proportions, gradient-based clothing colors
- Improved umbrella design with center spoke and gradient red coloring
- Implemented smooth micro-animations: walk bob, leg swing, arm swing, grass sway, sun pulse, cloud drift
- Increased rain/snow particle density (20 rain drops, 18 snow flakes) with varied timing
- Applied custom Nunito font family for modern, friendly typography
- Enhanced day selector cards with hover states, active gradients, and depth shadows
- Maintained zero dependencies beyond existing React/Vite stack
- Build validated successfully (11.28 kB CSS, 196.49 kB JS gzipped to 62.09 kB)

**Trade-offs:**
- External Google Fonts dependency (Nunito) adds ~15-20 KB on first load but significantly improves polish
- CSS file grew from ~400 lines to ~700 lines for richer visual system (acceptable for product quality)
- More complex DOM structure (face parts, arms, grass tufts) increases initial render slightly but imperceptible to users

**Techniques used:**
- Layering with z-index for depth perception
- Linear/radial gradients for 3D lighting effects
- Box-shadow combinations (inset for depth, outset for elevation)
- CSS custom properties for theme-aware colors
- Transform animations with cubic-bezier easing
- Filter drop-shadow for unified shadow casting
- Staggered animation delays for natural particle motion

### 2026-03-16: Original Mascot Premium Art Pass
✅ **Completed**
- Replaced the prior figure with a fully original mascot (Pip): distinct head/body silhouette, antenna leaf, expressive face, and weather-reactive details.
- Upgraded scene direction with cinematic depth layering (sky, mountain ridges, ground path, foreground bokeh) and tighter color/lighting harmony per weather bucket.
- Preserved all core weather behavior: 3-day selector, deterministic bucket mapping, state/outfit projection, umbrella-on-rain, and dynamic weather backgrounds.
- Added accessibility-safe animation controls via `prefers-reduced-motion` while keeping subtle premium motion on supported devices.
- Build validated successfully after changes (`npm run build` passed; CSS 16.70 kB, JS 198.18 kB).

**Trade-offs:**
- CSS complexity increased to support the richer art direction and custom mascot rig.
- Scene now renders more decorative layers/particles, balanced with restrained counts to keep runtime performance smooth.

### 2026-03-16: Reference-Inspired Cartoon Mood Pass
✅ **Completed**
- Applied a focused style/mood pass informed by `Designer (25).png` while keeping all artwork original and preserving weather logic.
- Tuned Pip toward a cuter 3D-cartoon kid vibe: larger expressive eyes with highlights, softer rounded facial proportions, blush cheeks, and playful accessory silhouettes.
- Added weather-specific outfit cues per bucket using lightweight CSS primitives:
  - sunny: visor and sun pin
  - cloudy: hoodie framing and cloud patch
  - rain: rain hood + zipper accent (umbrella behavior kept)
  - snow: beanie + pom + scarf
- Improved scene quality details: sun halo ring, additional layered clouds, rain splash accents, and snow banks for richer weather storytelling.
- Updated copy and README to explicitly note the reference-inspired pass and outfit direction.
- Validation passed (`npm run lint` and `npm run build`).

**Trade-offs:**
- CSS bundle size increased due to additional accessory and effects classes, but kept dependency-free and maintainable.
- More visual layers improve charm and mood at the cost of slightly denser style rules.

## Skills & Competencies

- **Weather Scene Mapping:** Open-Meteo WMO code bucketing → {sunny, cloudy, rain, snow} with state-driven UI rendering
- **Cinematic Scene Architecture:** Multi-layer z-index composition with parallax depth, gradient lighting, and premium CSS animation
- **Cartoon Character Rigging:** Custom mascot design using CSS shapes, gradients, and transform-based animation
- **Premium UI Polish:** Layered shadow stacks, radial gradients, cubic-bezier easing for professional product presentation
- **Lightweight Implementation:** React + CSS only, zero external visual libraries, production-ready bundles
- **Reference-Translation Art Passes:** Extract high-level aesthetic traits from design references while maintaining original geometry and IP-safe implementation, enabling fast visual iteration without legal or behavioral risk

### 2026-03-15: P0 Core App Refactor - Production Features
✅ **Completed**
- Implemented comprehensive P0 feature set for production readiness following Edison's scope and Einstein's gap analysis
- **TODAY as Primary View:** Changed forecast display to show current day (day 0) as first item, expanded to 7-day forecast
- **Current Weather Section:** Added prominent today view with large temperature display, current conditions, feels-like temp, humidity indicators, wind speed/direction, sunrise/sunset times
- **Hourly Forecast:** Integrated Open-Meteo hourly API for next 24-hour timeline with horizontal scrolling, showing temperature + precipitation per hour
- **Enhanced Day Cards:** Added precipitation probability (%), wind speed/direction with compass direction, UV index, sunrise/sunset times for all 7 days
- **Location Search:** Implemented location search with Open-Meteo Geocoding API autocomplete, recent locations saved to localStorage (max 5), current location button using geolocation API, URL query params for sharing (?lat=X&lon=Y&name=Place)
- **Error Handling UX:** Added retry button on error states, loading skeleton screens, "Last updated X ago" timestamp display
- **Dark Mode:** Implemented system preference detection (prefers-color-scheme), manual toggle button in header, localStorage persistence, comprehensive CSS variables for dark palette
- **Accessibility:** Added skip link for screen readers, :focus-visible styles throughout, ARIA live regions for status updates, keyboard navigation for all interactive elements (role="tab", aria-selected), descriptive aria-labels
- **UI Polish (Da Vinci's copy system):** Applied friendly weather descriptions instead of technical WMO codes, engaging loading states ("Setting the scene..."), helpful error messages with retry actions, updated app title/tagline ("Weather with Pip")
- **7-Day Forecast:** Expanded from 3-day to full 7-day view with horizontal scroll on mobile

**Technical Implementation:**
- API fetch expanded to include hourly data, wind, UV, sunrise/sunset, feels-like temperature
- Debounced location search with 300ms delay to minimize API calls
- URL state management for shareable location links
- LocalStorage for dark mode preference and recent locations
- ARIA live regions with role="status" and "alert" for dynamic updates
- CSS custom properties (--text-primary, --bg-primary, etc.) for seamless dark mode switching
- Loading skeleton animations with gradient sweep effect
- Horizontal scroll with snap points for mobile-friendly timeline navigation

**Build & Validation:**
- npm run lint: ✅ Passed (fixed unused variable warnings)
- npm run build: ✅ Success (1.84 kB CSS, 208.21 kB + 907.65 kB JS, gzipped to 65.78 kB + 237.57 kB)
- Build includes PWA service worker (generateSW mode, 7 cached entries)

**User Experience Improvements:**
- App now shows "today" first instead of "tomorrow" (addresses Einstein's primary critique)
- Comprehensive weather data visible without clicking through (wind, UV, precipitation probability)
- Search any location worldwide, not just hardcoded Averca
- Dark mode for nighttime usage
- Accessible to keyboard and screen reader users
- Professional error states with actionable retry buttons

**Trade-offs:**
- Bundle size increased due to expanded feature set, but remains within acceptable range
- Hourly data adds API payload size but provides critical trip-planning value
- Location search requires network connection (no offline autocomplete)
- PWA service worker enabled by default (may require cache management for updates)

**Pattern Established:**
- Production-ready weather app architecture with comprehensive data display
- Reusable location search + recent locations pattern
- Dark mode implementation template with CSS variables
- Accessibility-first interactive component design (keyboard nav, ARIA, focus management)

### 2026-03-16: 3D Scene Performance Optimization
✅ **Completed**
- Optimized `WeatherScene3D.tsx` for better performance on older/low-end devices
- **Geometry Instancing:** Added `useMemo` for shared material objects across cloud components
- **Level of Detail (LOD) System:** Created `lowPoly` flag that reduces segment counts (64→32 for heads, 16→12 for clouds) on medium/low-end devices
- **Particle Count Reduction:** Reduced rain particles (320→80-150) and snow particles (240→60-140) based on device tier
- **Lazy Scene Loading:** Added fade-in transition (0.6s ease-in-out) to prevent blocking initial paint
- **FPS Management:** Implemented frame limiting for low-end devices (max 30 FPS for particles) using `lastUpdateRef` tracking
- **GPU Detection:** Created `useDeviceCapability` hook with WebGL renderer detection, hardware concurrency checks, and mobile detection. Returns device tier (high/medium/low), reduced motion preference, and mobile flag.
- **Quality Settings UI:** Added 3D Scene Quality selector in settings panel (Auto/High/Medium/Low) with localStorage persistence. Auto mode displays detected device tier.
- **Optimization Effects:**
  - Low-end: 80 rain/60 snow particles, 32-segment spheres, 1024 shadow maps, no antialiasing, frame limiting
  - Medium: 120 rain/100 snow particles, 32-segment spheres, 1536 shadow maps
  - High: 150 rain/140 snow particles, 64-segment spheres, 2048 shadow maps, full antialiasing
- Build validated successfully: CSS 23.51 kB, JS 219.62 kB + 916.42 kB (gzipped to 68.46 kB + 240.31 kB)

**Technical Implementation:**
- Device tier detection uses navigator.hardwareConcurrency (CPU cores) and WebGL UNMASKED_RENDERER_WEBGL for GPU identification
- Low-end GPU indicators: SwiftShader, software rendering, Intel HD, PowerVR
- Decision matrix: Mobile with 8+ cores + high GPU = high tier, 4+ cores + high GPU = medium, else low
- Desktop with 8+ cores + high GPU = high, 4+ cores OR high GPU = medium, else low
- Quality setting passed through WeatherScene3D → World → component tree (Mascot, HumanHead, particles)
- DPR optimization: Low=1, Medium=1.5, High=1.8 (reduced to 1 with reducedMotion)

**Trade-offs:**
- Low-quality mode sacrifices visual polish for smooth performance on older devices
- Frame limiting on low-end may cause slight jank but prevents full slowdown
- Shadow rendering disabled on low-end devices reduces depth perception but critical for 30+ FPS
- User can override auto-detection if they prefer quality over performance

**Learnings:**
- Three.js geometry segment counts have exponential performance impact (64² vs 32² = 4x vertices)
- Particle systems are major bottleneck on low-end devices; reducing count by 50-75% is essential
- WebGL renderer info provides reliable GPU tier detection but requires fallback for privacy-restricted contexts
- Frame limiting with `lastUpdateRef` pattern prevents particle update bottlenecks without breaking animations
- Fade-in transitions mask initial render time and improve perceived performance

### 2026-03-16: Minecraft Animal Aesthetic Rewrite
✅ **Completed**
- Rewrote `src/scene/Companion.tsx` to transform the companion animal into a Minecraft-style blocky fox/wolf
- **All Geometry → BoxGeometry:** Replaced all sphereGeometry, cylinderGeometry, coneGeometry, and circleGeometry with boxGeometry primitives for authentic Minecraft aesthetic
- **Minecraft Fox/Wolf Proportions:**
  - Body: rectangular box (0.4×0.25×0.6) — longer than tall, typical Minecraft animal body
  - Head: cubic head (0.3×0.25×0.3) with protruding snout box (0.15×0.12×0.1)
  - Legs: 4 thin rectangular legs (0.08×0.2×0.08) with flat box feet underneath
  - Ears: thin tall rectangular boxes (0.06×0.15×0.04) — angular, not conical
  - Tail: chain of 2-3 boxes angled upward with white tip box
- **Face Details (Pixel-Art Style):**
  - Eyes: flat square boxes (0.06×0.06×0.01) for pixel-art appearance
  - Nose: tiny dark box at end of snout (0.04×0.04×0.01)
  - Removed all whiskers, cheeks, and eye highlights (not Minecraft-like)
- **Matte Material Style:** Changed all materials to `roughness: 1.0, metalness: 0.0` for flat, non-reflective Minecraft look (previously 0.6 roughness, 0.05 metalness)
- **Preserved All Animation Logic:** Kept bouncy hopping, head look-around, ear twitches, tail wag, and eye blinking (scale-based blink still works on flat box eyes)
- **Preserved Weather Color Mapping:** sunny=#ff8a65 (warm orange), cloudy=#ffab91 (light orange), rain=#ff7043 (deep orange), snow=#ffe0b2 (pale arctic fox)
- **Same Component Interface:** No changes to props, refs pattern, or useFrame hook signature

**Technical Details:**
- Removed 12 sphereGeometry calls (body, head, eyes, nose, paws, tail segments)
- Removed 4 coneGeometry calls (ears with inner cones)
- Removed 2 circleGeometry calls (cheeks)
- Removed 6 whisker box geometries (thin lines protruding from face)
- Replaced with 20 boxGeometry primitives (body, head, snout, eyes, nose, ears, tail chain, legs, feet)
- All materials now use consistent matte finish (roughness 1.0, metalness 0.0) vs previous varied roughness (0.2-0.7)

**Pattern Established:**
- Minecraft aesthetic in Three.js: all geometry must be boxGeometry with integer-like proportions
- Pixel-art face details: flat thin boxes for eyes/nose on front face plane
- Matte material system: roughness 1.0, metalness 0.0 for blocky game aesthetic
- Rectangular legs with flat feet for quadruped Minecraft animals
- Angled tail chain using parent rotation + stacked boxes

**Learnings:**
- BoxGeometry with thin depth (0.01) creates effective flat planes for pixel-art details
- Minecraft animals use rectangular bodies (longer than tall) vs spherical/cylindrical organic forms
- Removing all curves/smoothness (spheres, cones, cylinders) creates instant blocky recognition
- Animation logic (rotation, position, scale) transfers cleanly from spheres to boxes
- Matte materials (high roughness, zero metalness) are critical for Minecraft aesthetic — shiny surfaces break the illusion

### 2026-03-16: Open-Meteo → OpenWeatherMap API Migration
✅ **Completed**
- Migrated all weather data fetching from Open-Meteo to OpenWeatherMap (OWM) free-tier API across 12 source files
- **Forecast**: Rewrote 5-day/3-hour OWM forecast into daily aggregation (max/min temp, total precip, dominant weather code, max wind, max PoP)
- **Geocoding**: Switched search + reverse geocoding to OWM geo endpoints
- **Multi-Model**: Collapsed 3 Open-Meteo models (GFS, ICON, ECMWF) into single OWM source; UI still works with 1 model
- **Health Data**: Switched to OWM Air Pollution API (AQI 1-5 → EPA 0-500 conversion) and OWM current weather for humidity/pressure/visibility
- **Weather Map**: Set OWM API key for tile layers; switched grid data to OWM current weather endpoint
- **Route Forecast**: Switched to OWM 5-day forecast for route waypoint weather
- **Weather Codes**: Replaced WMO code sets (0-99) with OWM condition IDs (200-804); bucket mapping: 2xx/3xx/5xx→rain, 6xx→snow, 800-801→sunny, 802+/7xx→cloudy
- **Translations**: Updated dataSource strings in all 5 languages
- Build + TypeScript compilation validated successfully

**Key Decisions:**
- OWM wind is m/s → converted to km/h (×3.6) for app consistency
- UV index set to 0 (not available on OWM free tier without One Call 3.0)
- City-level sunrise/sunset applied to all forecast days (OWM doesn't provide per-day)
- OWM AQI 1-5 mapped to EPA equivalents: 1→25, 2→75, 3→125, 4→175, 5→300
- `pickDominantWeatherCode()` selects most severe code per day (snow > thunderstorm > rain > drizzle > atmosphere > clouds > clear)

## Validation Runs

### 2026-03-17: Full Validation Suite
✅ **All checks passed**
- **Lint (ESLint):** ✅ PASS (zero errors/warnings)
- **Tests (Vitest):** ✅ PASS (27 tests across 9 test files in 1.04s)
  - Authorization (6), MySQL report parsing (2), Remote URL (3), Request limits (4), Runbook progress (3), Upgrade readiness (3), Upgrade runbook (2), Log content (2), Azure portal URL (2)
- **Build (Next.js Turbopack):** ✅ PASS (8.5s compilation + 17s TypeScript check + 5.6s page generation)
  - TypeScript type checking: ✅ PASS
  - Static page prerendering: ✅ PASS (7 static, 6 dynamic routes)
  - Production bundle: ✅ Optimized

**Workflow notes:**
- Validation completed cleanly with no build, lint, or test failures
- Project is in production-ready state for deployment
- All 27 unit tests verify core business logic (authorization, parsing, URL formatting)
- TypeScript strict mode passing; no type errors detected

### 2026-03-17: World Segment Modularization
✅ **Completed**
- Split `WorldSegment.tsx` into focused modules under `src/scene/world/` (index, Road, Trees, Houses, Props, StreetLights, ScrollSystem, types)
- Centralized tiling constants and scroll wrapping math to keep segment orchestration minimal and predictable
- Moved companion to `src/scene/companion/index.tsx` and updated scene imports

**Learnings:**
- Shared world constants (`SEGMENT_LENGTH`, `SEGMENT_COUNT`, wrap math) should live beside scene modules for reuse
- A small scroll hook keeps mascot-driven tiling logic intact while reducing WorldSegment surface area
- SceneManager is now the single import point for world and companion composition

### 2026-03-17: Turing Code Review — Correctness Fixes
✅ **Completed**
- Fixed 7 correctness issues + 3 bonus items from Turing's code review across 6 files

**Critical Fixes:**
- **C2 (CameraRig):** Hoisted per-frame `new THREE.Vector3()` to module-level `_lookAtVec3` constant, reused via `.set()`/`.lerp()` in useFrame — eliminates heap allocation every frame
- **C4 (WeatherParticles, SkySystem):** Added `useEffect` cleanup calling `.dispose()` on BufferGeometry and ShaderMaterial when deps change or component unmounts — prevents GPU memory leaks
- **C5 (mascotStore):** `getPosition()`, `getVelocity()`, `getWorldOffset()` now return `{ ...obj }` shallow copies — prevents accidental mutation of global singleton state

**Warning Fixes:**
- **W2 (mascotStore):** `addWorldOffset()` now wraps offset back when exceeding ±10000 — prevents floating-point precision degradation during long sessions
- **W3 (Trees):** Wrapped `roundTrees`/`coniferTrees`/`autumnTrees` in `useMemo` keyed on `instances` — prevents useEffect from re-running every render due to fresh array references
- **W6 (WeatherParticles):** Split into `RainParticles`/`SnowParticles` child components that only mount for the active bucket — avoids allocating both rain AND snow GPU buffers unconditionally
- **W7 (SkySystem Clouds):** Replaced `forEach` with bounded `for` loop using `Math.min(children.length, clouds.length)` — prevents OOB access if child count diverges from data array

**Bonus Fixes:**
- **I4 (PostProcessing):** Replaced `<Bloom intensity={0} />` no-op fallback with `null`
- **I5 (SkySystem):** Changed `bucket` prop type from `string` to `WeatherBucket` for type safety
- **I8 (SkySystem Stars):** Added null guard on `geometry.attributes.size` before accessing in useFrame

**Validation:** `npx tsc --noEmit` passed with zero errors. All callers of mascotStore getters verified as read-only consumers.

**Learnings:**
- Three.js `useMemo` without paired `useEffect` disposal is a common GPU leak pattern — always pair them
- Module-level Vector3 reuse is the standard Three.js pattern for hot-path allocations
- Shallow spread copies (`{ ...state }`) are cheap enough per-frame for small position objects
- Splitting particle components by type (rain/snow) is cleaner than gating useMemo — also enables React to unmount/remount properly with disposal

### 2026-03-30: Refactor Validation Pass (orcas_upgrade_checker)
✅ **Completed**
- Inspected the working tree for merged refactor output in project scope before validation.
- Ran required checks in exact order:
  1. `npm run lint`
  2. `npm run test`
  3. `npm run build`
- All checks passed on first run.
  - Lint: ✅ PASS
  - Test: ✅ PASS (12/12 files, 50/50 tests)
  - Build: ✅ PASS (Next.js compile + TypeScript + route generation)
- No refactor side-effect fixes were required.

**Learnings:**
- Keep validation flow deterministic (lint → test → build) for faster fault isolation.
- Current refactor batch is tooling-stable; no additional workflow patches were needed for a green pipeline.

