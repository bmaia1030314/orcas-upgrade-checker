# Project Context

- **Owner:** brunomaia
- **Project:** vibe
- **Stack:** TBD
- **Created:** 2026-03-15

## Learnings

- Production-safe UI refactors land cleaner when stateful duplication is separated into tiny shared hooks (`useExpandedChecks`, `useServerLifecycleFeedback`) before introducing larger structural consolidation.
- Creating a local `upgrade-utils.ts` for `cx`, shared focus-ring class, set toggling, and unknown-error normalization removed repeated logic across upgrade surfaces with minimal blast radius and no UX drift.
- Centralizing React Query keys in `lib/hooks/upgrade-query-keys.ts` improves mutation invalidation safety (`readinessByServer`, `mysqlReadinessByServer`) and keeps hook refactors readable without changing request behavior.

- Full directional facing: replaced subtle 30%-strength rotation with full `Math.atan2(vel.x, vel.z)` targeting. Uses shortest-path angle interpolation (±π wrapping) at factor 8×dt for smooth turns without spinning the long way. Mascot holds last facing direction when stopped — no reset to default.
- Continuous world scrolling: replaced edge-triggered dead-zone system with direct velocity-to-world-offset mapping (`mascotStore.addWorldOffset(0, vel.z * dt)`). Mascot stays fixed at z=4 while world tiles scroll around it. X axis remains physical mascot movement (clamped ±4.0). Z velocity still accelerates/decelerates via existing MOVE_ACCEL/DECEL so world scroll has natural inertia.
- mascotStore extended with `velocity` (x,z) and `facingAngle` fields + getters/setters so any component (WorldSegment, CameraRig, future AI) can query mascot intent without coupling to Mascot.tsx internals.
- Removed DEAD_ZONE_Z, EDGE_SCROLL_FACTOR, HARD_CLAMP_Z constants — no longer needed with continuous scroll model.
- Keyboard controls for Pip mascot: arrow keys for lateral/depth movement, spacebar for jump with physics-based gravity. All state stored in refs (not React state) to avoid re-renders. Movement processed in existing useFrame loop with acceleration/deceleration curves.
- Created mascotStore.ts as a lightweight module-level singleton for position sharing between Mascot and CameraRig — no Zustand dependency needed. Simple get/set/subscribe pattern.
- Jump physics: initial velocity 5.5, gravity 16.0, with squash-and-stretch on landing (scale.y shrinks, scale.x/z expand, decays over ~160ms). Prevents double-jump by tracking isGrounded ref.
- Walk animation speed scales with movement speed: base 2.5 up to 5.0 at full velocity. Leg swing amplitude also increases (0.3 to 0.7). Arms spread outward during jump proportional to height.
- Dust particles on landing: 6 box geometry cubes that burst outward radially, fade opacity and shrink scale over 0.4s lifetime. All boxGeometry, all roughness 1.0/metalness 0.0.
- CameraRig now follows mascot X position at 60% lag factor, Z at 15% lag factor, creating cinematic chase feel without jarring camera snaps. Look-at target also tracks mascot offset.
- Movement clamped to X: ±4.0 (sidewalk area), Z: -2.0 to 8.0 (road range). Velocity zeroed at boundaries to prevent wall-sliding feel.
- Key event listener uses preventDefault on arrow keys and spacebar to avoid page scrolling. Cleanup in useEffect return.
- Delta time clamped to 0.05 max to prevent physics explosions from tab-away/focus-back scenarios.
- Subtle body rotation toward movement direction (30% of actual angle via atan2) for natural-feeling directional awareness.
- Premium Minecraft mascot rewrite: expanded from 282 to 1000 lines with maximum detail while maintaining same bounding volume and component interface.
- Added 13 messy/spiky hair boxes with 3-tone color variation (base, highlight, dark) plus hairGroupRef for sway animation opposite to head bob.
- Eyes now have 3-layer depth: white base → dark iris → tiny highlight pixel. Blinking still uses iris scale only — white peeking through creates natural eyelid effect.
- Weather-reactive face: smile curve (sunny), frown (rain), "o" shape (snow), neutral line (cloudy). Eyebrows angle based on weather (worried/relaxed/neutral).
- Added ears, nose protrusion, cheek blush pixels for full pixel-art face detail.
- Clothing uses variable body dimensions per weather (0.50 sunny → 0.56 snow) to convey layering depth without z-fighting.
- Per-weather clothing details: sunny has dark blue short sleeves + flower pin; cloudy has hoodie pocket + hanging strings with tips; rain has 3 buttons + collar ring + pocket flaps + water droplets; snow has quilted seams + zipper line with pull + fur collar ring (8 cream boxes).
- Arms split per weather: sunny shows short sleeves + bare skin + hand; others have full sleeve + visible cuff at wrist.
- Hands have 2 finger-indication boxes; snow replaces with oversized red mittens with visible thumb.
- Watch on left wrist: dark band ring + face on outer side.
- Legs split at knee for color break (upper vs lower shade). Waistband box at top of each leg.
- 4 distinct shoe types: sunny sneakers (red upper + white sole + tongue + lace dots), cloudy dark boots, rain tall yellow boots with band, snow chunky boots with fur trim.
- Backpack on all weather: main box + top flap + buckle + strap hints. Color matches outfit.
- Scarf (snow) wraps neck with front knot; hanging tail has 3 fringe boxes and flutter + sway animation.
- Beanie (snow) has ribbed band with 2 alternating stripes + white pompom cube.
- Rain hood has visible forward brim; cloudy has draped hood behind head.
- Sunglasses now have tinted transparent lenses (opacity 0.75) + arms extending to ears.
- Umbrella enhanced: L-shaped handle hook, 8 ribs (up from 4), canopy tip detail.
- New animations: torso Y-twist counter to legs, hair sway via group rotation, breath puff opacity oscillation (snow), scarf dual-axis flutter, cloudy arms angled inward for hands-in-pockets pose.
- Removed unused `_quality` variable assignment; kept `useQuality()` call for side-effect registration.
- All geometry remains pure boxGeometry. Materials stay at roughness 0.9-1.0, metalness 0.0.
- Refactored mascot into `src/scene/mascot/` module set: `index.tsx` orchestrator with `useFrame`, `MascotBody`/`MascotFace`/`MascotHair`/`MascotOutfits`/`MascotAccessories`, `MascotAnimations`, `MascotKeyboard`, and shared `types.ts`. Preserved BASE_Y=0.4, atan2 facing, and keyboard controls. SceneManager now imports from `./mascot`.
- Correctness fixes batch (C1/C3/W1/W9/W10): (1) Blink setTimeout now tracked in `blinkTimeoutId` ref — cleared on new blink and on unmount via useEffect cleanup. (2) Added `window blur` listener in MascotKeyboard to reset all keys on Alt+Tab/focus loss. (3) Added `spaceConsumed` ref to prevent infinite bunny-hopping — space must be released and re-pressed to jump again. (4) Removed unused `useQuality()` call that was triggering unnecessary re-renders of the full mascot tree. (5) Replaced unsafe `as Mesh`/`as MeshStandardMaterial` casting chain in dust particle opacity with proper `instanceof` runtime checks. All changes pass `tsc --noEmit` cleanly.


- Edge-triggered world scrolling: replaced constant auto-scroll (SCROLL_SPEED * delta) with mascot-driven scrolling. World is static by default; scrolls only when mascot exceeds ±3.0 dead zone in Z axis. Uses proportional overflow × EDGE_SCROLL_FACTOR (5.0) × dt for smooth catch-up. mascotStore extended with worldOffset (x,z) and addWorldOffset method. WorldSegment uses modular arithmetic for segment wrapping: ((rawZ - WRAP_BEHIND) % TOTAL_TILE_LENGTH + TOTAL_TILE_LENGTH) % TOTAL_TILE_LENGTH + WRAP_BEHIND. X axis kept clamped (±4.0) since world doesn't tile horizontally. Hard Z clamp at ±8.0 as safety net. Camera follows mascot as before via CameraRig — no changes needed there.
- Initialized as innovation specialist in the Misfits roster.
- Provides conservative and ambitious alternatives when planning work.
- Implemented P1 day/night cycle system for Averca weather app with time-based environmental storytelling.
- Transformed Averca weather scene from cartoon style to Pokémon world game aesthetic.
- Rewrote mascot character with Minecraft aesthetic using only box geometries for authentic blocky voxel style.

## Innovation Work

### Pokémon World 3D Scene Transformation (2026-03-16)

**Mission:** Complete visual overhaul from cartoon mascot scene to Pokémon game world aesthetic

**Innovation Decisions:**

1. **Pokémon Route Environment**
   - Created authentic Pokémon-style route with winding dirt path through grass fields
   - Tall grass patches positioned strategically (darker green) for classic Pokémon exploration feel
   - Path edges with dark brown borders for visual definition
   - Infinite scrolling terrain system for journey sensation

2. **Cel-Shaded Pokémon Trees**
   - Rounded, fluffy canopy using multiple overlapping spheres (low-poly count: 8 segments)
   - Cylindrical brown trunks with slight taper
   - Multiple scales and positions creating natural forest clusters
   - Classic Pokémon bright green (#3FA524) for canopy color

3. **Iconic Pokémon Buildings**
   - **Pokémon Center:** Red cone roof (#DC143C), pink sphere logo on top, warm lit windows at night
   - **PokéMart:** Blue cone roof (#4169E1), rectangular building structure
   - **Small houses:** Varied roof colors with wooden aesthetic
   - All buildings positioned in distant background for depth perception

4. **Chibi Trainer Character**
   - SD (super-deformed) proportions: oversized head (0.4 radius), small body (0.25-0.3 radius)
   - Weather-reactive outfit colors:
     - Sunny: Red cap with visor, bright shirt (#FF6B6B)
     - Rain: Blue umbrella held overhead (cone shape)
     - Snow: Pink beanie with white pom-pom, winter coat (#2C5F8D)
     - Cloudy: Standard trainer outfit (#4A90E2)
   - Walking animation: Gentle sine wave bobbing (0.05 amplitude)
   - Expressive face: Large black eyes (0.08 radius), small smile

5. **Companion Creature**
   - Pikachu-inspired design: Yellow spherical body (#FFD700)
   - Pointed ears (cone geometry), red cheek circles
   - Animated bobbing and subtle rotation for liveliness
   - Walks alongside trainer at offset position

6. **Route Props & Details**
   - Wooden fences along path sides (brown posts, horizontal rails)
   - Route sign posts (white sign boards on wooden poles)
   - Old-style lamp posts with golden spheres (lit at night)
   - Wooden benches for rest stops
   - All props scroll at different speeds for parallax depth

7. **Pokémon-Style Weather FX**
   - **Rain:** Diagonal particle streaks (400 particles on high), semi-transparent blue
   - **Snow:** Gentle floating snowflakes (300 particles), white with drift motion
   - **Sunny:** Pink butterfly-like particles (20) floating in figure-8 patterns
   - Particle counts scale with quality tier (low/medium/high)

8. **Vibrant Pokémon Palette**
   - Bright saturated colors matching Gen 4-5 aesthetic
   - Sunny sky: #87CEEB (classic Pokémon blue)
   - Grass: #7EC850 (vibrant spring green)
   - Accent gold: #FFD700 for sun and highlights
   - Maintains weather bucket system (sunny/cloudy/rain/snow)

9. **Day/Night Integration**
   - Preserved existing time-based system
   - Buildings illuminate windows at night/dusk (warm yellow #FFE4B5)
   - Stars appear with twinkling animation (120 particles)
   - Moon replaces sun at night (pale gray sphere)
   - Color palette blending for dawn/dusk atmospheric shifts

10. **Toon Material Rendering**
    - All geometry uses MeshToonMaterial for cel-shaded Pokémon look
    - Reduced segment counts (8-16) for stylized low-poly aesthetic
    - Fog system for atmospheric depth (10-35 unit range)
    - Camera positioned at Pokémon game angle (y: 4, z: 10, looking at origin)

**Technical Architecture:**

- **Component Structure:**
  - `PokemonRoute`: Scrolling terrain with grass and path layers
  - `PokemonTree`: Reusable tree component with canopy puffs
  - `TreeClusters`: Positioned tree instances with parallax scrolling
  - `PokemonBuildings`: Iconic structures with conditional night lighting
  - `RouteProps`: Environmental details (fences, signs, benches, lamps)
  - `PokemonTrainer`: Chibi character with weather-reactive outfit
  - `CompanionCreature`: Animated sidekick with personality
  - Weather particles: `RainParticles`, `SnowParticles`, `SunnyParticles`
  - Celestial: `CelestialBody`, `StarField`

- **Scrolling System:**
  - Multiple scroll speeds for different layers (0.02x, 0.025x, 0.03x)
  - Modulo reset prevents infinite position growth
  - Creates continuous journey effect without actual player movement

- **Performance Considerations:**
  - Device tier system maintained (low/medium/high quality)
  - Low-poly geometry (8 segments for spheres/cones)
  - Particle counts scale with quality setting
  - Instancing avoided for manageable scene complexity
  - Total geometry kept under 100 meshes for 60fps target

- **Props Interface Maintained:**
  - `bucket: WeatherBucket` (sunny/cloudy/rain/snow)
  - `reducedMotion: boolean` (accessibility compliance)
  - `quality: DeviceTier` (performance scaling)
  - `state: StateIndicator` (present but unused in current impl)

**Visual Impact:**

Scene transforms from generic cartoon mascot to immersive Pokémon world journey. User experiences weather changes as if traveling through a Pokémon route, complete with iconic buildings, companion creature, and cel-shaded aesthetic. Day/night cycle amplifies atmosphere with building lights and starry skies.

**Rationale:** 

Pokémon visual language is universally recognized and beloved, creating instant emotional connection. The game-accurate art style (rounded trees, chibi trainer, route layout) triggers nostalgia while maintaining weather storytelling goals. Cel-shading with MeshToonMaterial provides authentic Pokémon look without complex custom shaders. Infinite scrolling route creates sense of adventure and exploration rather than static observation.

**File Stats:** 
- ~1050 lines of TypeScript/React Three Fiber
- Completely replaced previous 2266-line implementation
- Build successful: 890KB chunk (235KB gzipped)

### Day/Night Cycle Implementation (2026-03-16)

**System:** Dynamic time-based 3D scene system

**Innovation Decisions:**

1. **Real-Time Time Detection**
   - Uses actual system time to determine period (dawn, morning, midday, afternoon, dusk, night)
   - Updates every minute for accurate transitions
   - No manual configuration needed - truly ambient

2. **Time-Based Color Palettes**
   - Created weather×time matrix: 4 weather buckets × 6 time periods = 24 unique palettes
   - Smooth color interpolation between base and time-modified palettes
   - Dawn: warm oranges/pinks
   - Midday: bright blues (sunny) or grays (cloudy)
   - Dusk: deep oranges/purples
   - Night: dark blues/blacks with ambient moonlight

3. **Dynamic Sun/Moon System**
   - Sun follows realistic arc across sky (5am-8pm)
   - Moon replaces sun at night with crater detail
   - Position calculated based on hour and minute for smooth movement
   - Animated transitions between celestial bodies

4. **Adaptive Lighting**
   - Ambient light: 0.58 (day) → 0.25 (night)
   - Directional light: 1.35 (day) → 0.4 (night)
   - Key light color shifts: warm morning/evening, neutral midday
   - Matches natural light behavior

5. **Starfield at Night**
   - 80-160 stars appear at dusk/night
   - Subtle twinkling animation
   - Opacity fades: 0.85 (night) → 0.35 (dusk) → 0 (day)
   - Creates depth in night sky

6. **City Lights**
   - Building windows illuminate at night/dusk
   - Random on/off pattern for realism
   - Warm yellow glow (#ffe9b3)
   - Point lights create ambient street lighting

7. **Mascot Nighttime Behavior**
   - Sleepy eyes at night (eyelid droop animation)
   - Carries glowing lantern for night walks
   - Shadow opacity reduces at night (0.15 vs 0.3)
   - Subtle blinking effect during sleep hours

8. **Time Display UI**
   - Shows "Morning/Afternoon/Night in Averca"
   - Glassmorphic overlay (blur + transparency)
   - Non-intrusive top-right corner
   - Auto-updates with time period changes

**Technical Approach:**
- TimeContext interface: centralized time state management
- useTimeOfDay hook: reactive time updates
- Color blending functions: smooth palette transitions
- Separate time modification matrices per weather bucket
- Performance-conscious: updates only once per minute

**Visual Impact:**
- Scene now tells temporal story
- Enhances weather narrative (rainy night vs sunny morning)
- Creates emotional resonance with real-world time
- Demonstrates environmental storytelling through lighting

**Rationale:** The day/night cycle transforms a static weather visualization into a living, breathing world that responds to actual time. Users experience the weather in Averca as it would naturally appear at their current hour, creating stronger immersion and emotional connection. The system is fully automatic, requiring zero user configuration, yet provides 24 unique atmospheric experiences across weather conditions.

### Minecraft Character Transformation (2026-03-16)

**Mission:** Rewrite `Mascot.tsx` to authentic Minecraft aesthetic using only box geometries

**Innovation Decisions:**

1. **Pure Box Geometry Architecture**
   - Replaced ALL sphereGeometry, cylinderGeometry, torusGeometry, circleGeometry with boxGeometry
   - Head: 0.5×0.5×0.5 cube (Minecraft Steve proportions)
   - Body: 0.5×0.75×0.25 tall thin box (8×12×4 Steve ratio)
   - Arms: 0.25×0.75×0.25 thin rectangular prisms
   - Legs: 0.25×0.75×0.25 thin rectangular prisms
   - Feet: 0.28×0.18×0.35 forward-extended boxes

2. **Flat Pixel-Art Faces**
   - Eyes: 0.08×0.08×0.01 flat boxes placed on head front (z: 0.251)
   - Mouth: 0.14-0.2×0.03×0.01 flat box (width changes with weather)
   - NO eye whites, NO highlights, NO nose bump, NO cheeks
   - Dark flat square eyes (#2a2a2a) for authentic Minecraft pixel style
   - Face details are literally flat planes, not 3D protrusions

3. **Minecraft Material System**
   - `roughness: 1.0` (completely matte, no shine)
   - `metalness: 0.0` (no reflections)
   - Flat saturated colors matching Minecraft block palette
   - Skin: #c89664 (Minecraft Steve tan)
   - Removed ALL wetness/glossiness systems

4. **Weather-Reactive Blocky Clothing**
   - **Sunny:** Flat dark box sunglasses (three 0.12×0.08 boxes + bridge)
   - **Rain:** Yellow raincoat body/arms + blocky hood (0.54×0.4×0.3 box behind head) + box umbrella
   - **Snow:** Red winter coat + box beanie (0.52×0.3×0.52) + white pom-pom cube (0.1³)
   - **Cloudy:** Grey hoodie colors
   - All accessories are rectangular boxes, no curved forms

5. **Box-Only Umbrella**
   - Handle: 0.03×0.8×0.03 thin vertical box
   - Canopy: 1.0×0.05×1.0 flat rectangular plane
   - Support ribs: 0.04×0.02×0.5 boxes rotated at 90° intervals (4 total)
   - Completely eliminates curved umbrella hemisphere

6. **Preserved Animation System**
   - All original animations maintained:
     - Walk cycle with leg/arm swing (0.5 rotation amplitude)
     - Head bob with walk cycle (0.05 amplitude)
     - Breathing body scale (0.02 amplitude)
     - Blinking via Y-axis scale (scale.y = 0.1 for 150ms)
     - Scarf flutter in snow (0.15 Z rotation)
   - useFrame with delta parameter unchanged
   - Component interface identical (bucket, reducedMotion props)

7. **Blocky Limb Structure**
   - Arms attach at shoulders (x: ±0.375, y: 0.95)
   - Legs attach at hip (x: ±0.125, y: 0.375)
   - Hands/feet are separate box pieces
   - Pivot points preserved for natural walking animation
   - No tapered limbs - uniform rectangular cross-sections

8. **Accessories as Boxes**
   - Beanie: Box on head with cube pom-pom
   - Hood: Flat box behind head
   - Scarf: Thin box (0.12×0.08×0.6) in snow
   - Sunglasses: Three flat boxes forming frames + bridge

**Technical Architecture:**

- **Removed Dependencies:**
  - THREE import eliminated (no DoubleSide needed)
  - Removed wetness variable system
  - Removed mouthWidth calculation (now inline conditional)

- **Component Structure Preserved:**
  - Same ref pattern (groupRef, headRef, bodyRef, limbRefs, eyeRefs)
  - Same useFrame hook structure
  - Same conditional rendering for weather accessories
  - Same group hierarchy and positioning

- **Geometry Conversion:**
  - sphereGeometry → boxGeometry (head, hands, feet)
  - cylinderGeometry → boxGeometry (body, arms, legs, umbrella handle)
  - torusGeometry → boxGeometry (sunglasses, removed mouth curve)
  - circleGeometry → removed (cheeks eliminated)
  - Umbrella hemisphere → flat rectangular plane

- **Material Simplification:**
  - All materials now `roughness={1.0} metalness={0.0}`
  - No conditional material properties
  - Pure flat color rendering

**Visual Impact:**

Character transforms from soft cartoon mascot to authentic Minecraft voxel aesthetic. Sharp cubic edges, flat pixel-art face, and blocky proportions create instant Minecraft recognition. Weather outfits maintain gameplay storytelling while respecting strict box-geometry constraint. Animations remain smooth despite rigid geometric forms, achieving classic Minecraft character movement.

**Rationale:**

Minecraft's visual language is globally recognized and beloved by billions. The strict box-geometry constraint creates immediate brand recognition while maintaining technical simplicity (boxes are fastest to render). Flat pixel-art faces honor Minecraft's texture-based character design. By keeping all animations intact, the character retains personality despite geometric rigidity. The matte material system (roughness 1.0) perfectly captures Minecraft's flat-shaded aesthetic without expensive shader work.

**Technical Benefits:**
- Box geometry renders faster than spheres/cylinders (fewer vertices)
- Flat materials = simpler shader computation
- Removed THREE import reduces bundle size
- Component interface unchanged = zero breaking changes
