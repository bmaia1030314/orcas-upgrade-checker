---
name: "visual-depth-cartoon-scenes"
description: "Create premium 3D-cartoon scene depth in React/CSS without heavy visual libs"
domain: "frontend-tooling"
confidence: "high"
source: "jobs"
---

## Context
Use when a UI needs cinematic, modern 3D-cartoon feel with predictable implementation and good performance.

## Patterns

### Layered composition model
1. **Sky layer**: gradient sky, sun glow, cloud drift.
2. **Back/mid depth layers**: stylized hills/ridges with lower contrast.
3. **Character layer**: original mascot with clear silhouette and state-driven accessories.
4. **Ground + foreground layer**: grounded path/foliage + soft bokeh for lens depth.

### Lighting and material cues
- Combine linear + radial gradients per element for volumetric feel.
- Use both inset and outset shadows to sell form.
- Add restrained specular highlights (`head-highlight`, `body-sheen`) rather than high-frequency texture.

### Motion strategy
- Favor subtle loops (idle bob, limb sway, cloud drift, sun pulse).
- Keep weather FX tasteful: moderate particle counts with staggered delays.
- Respect accessibility with `prefers-reduced-motion` override.

### Weather-driven consistency
- Keep art layer keyed off stable weather buckets (`sunny|cloudy|rain|snow`).
- Map state details to buckets (e.g., rain umbrella, wet sheen, snow cap) without touching data parsing logic.

### Reference-to-original translation
When a design reference image is provided:
1. Capture only abstract traits (shape language, mood, color temperature, expression intensity).
2. Recompose with new geometry/classes and a project-consistent palette.
3. Add per-weather accessory cues (sunny/rain/snow/cloudy) through CSS primitives tied to bucket classes.
4. Keep behavioral logic unchanged; restrict modifications to visuals/copy.
5. Validate originality by avoiding one-to-one silhouette or feature replication.

## Anti-Patterns
- Importing heavy 3D/canvas libraries for simple stylized scenes.
- Mixing API parsing and visual-state rendering responsibilities.
- Over-animating every element, especially on mobile.
- Copying literal character silhouettes/details from reference art instead of translating style intent.
