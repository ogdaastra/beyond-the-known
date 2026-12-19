# Proposal: Read-only surface bounds from WorldService

- **Author:** Agent 1
- **Date:** 2026-12-19
- **Status:** accepted (D-027)
- **Affects:** A1 rendering, A2 world, WorldService

## Problem

The world already validates water rectangles at load time. A point sample can tell the
controller whether the eye is submerged, but it cannot show the renderer the far bank
before the player reaches it. Reading the layout twice would couple rendering to the
world file format and duplicate validation.

## Proposal

After approval, add this optional data to `src/contracts/services.ts` and describe it in
`docs/technical/INTERFACES.md`.

```ts
export interface WaterSurface {
  readonly min: Vec2;
  readonly max: Vec2;
  readonly surfaceY: number;
}

interface WorldService {
  readonly waterSurfaces?: readonly WaterSurface[];
}
```

Use the existing XZ bounds in metres, minimum inclusive and maximum exclusive, with Y up.
The array is stable for the world's lifetime. Publish the validated footprints, including
their dry margins. Opaque terrain hides the margins. Keep current, depth and bed clipping
in `sampleWater`, which remains authoritative for gameplay. Missing data means no visible
rectangles. The medium event still controls visibility below water.

## Alternatives considered

A dense grid of point queries misses narrow water and depends on tile residency. A second
fetch risks divergent layouts. Adding mesh creation to the world would split responsibility
for the water material and its lifetime.

## Impact

- Coordinator adds the optional contract and documentation after acceptance. A2 exposes
  the validated layout array and tests alignment with point samples. Stubs may omit it.
- A1 replaces its renderer-local input type with the shared type and calls
  `service.setWaterSurfaces(services.world.waterSurfaces ?? [])` once during render system
  initialisation. A6 keeps boot wiring unchanged. Verify on the integrated build.
- No dependency, save migration, additional fetch or per-frame query. The surface renderer
  uses a shared plane and material, with two triangles per visible rectangle.

## Decision

**Accepted** by the coordinator on 2026-12-19 as **D-027**. The coordinator added `WaterSurface`
and the optional `WorldService.waterSurfaces` to `src/contracts/services.ts` and documented them
in `docs/technical/INTERFACES.md`. Next: A2 exposes the validated layout array and tests it
against point samples; A1 switches to the shared type and binds it at render initialisation;
A6 verifies on the integrated build.
