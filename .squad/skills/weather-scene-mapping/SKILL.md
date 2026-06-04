---
name: "weather-scene-mapping"
description: "Map Open-Meteo daily forecasts into stable UI weather buckets"
domain: "frontend-tooling"
confidence: "high"
source: "jobs"
---

## Context
Use this pattern when a UI needs weather-driven visuals without exposing low-level WMO complexity.

## Patterns

### Bucket precedence
1. Snow first: `snowfall_sum > 0` or snow WMO codes (`71,73,75,77,85,86`).
2. Rain second: `precipitation_sum > 1` or rain/storm WMO codes (`51,53,55,56,57,61,63,65,66,67,80,81,82,95,96,99`).
3. Sunny third: WMO codes `0` or `1`.
4. Otherwise cloudy.

### Character state projection
- `rain` -> `wet`
- `snow` -> `snow-covered`
- `sunny`/`cloudy` -> `dry`

### UI simplification
Expose weather buckets to components (`sunny|cloudy|rain|snow`) and keep API parsing isolated in a single mapper function.

## Examples

```ts
const bucket = toWeatherBucket(code, snowfall, precipitation)
const state = toStateIndicator(bucket)
```

## Anti-Patterns
- Mapping every WMO code directly in visual components.
- Mixing API response parsing with rendering logic.
