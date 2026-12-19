# src/rendering (Agent 1; `materials/` is Agent 4's)

Renderer, camera, sky, water and terrain shading, shadows, post-processing, quality scaling.
Implements `RenderService`.

| File                      | Status                                               |
| ------------------------- | ---------------------------------------------------- |
| `three-render-service.ts` | WebGL 2, ACES, sRGB, DPR and quality switching       |
| `atmosphere.ts`           | Day sky and height fog on standard meshes            |
| `test-environment.ts`     | Placeholder scene (replace with the proving grounds) |
| `debug-orbit-camera.ts`   | Orbit camera until `player:spawned`                  |
| `materials/`              | Agent 4: material library (to be created)            |

The day study uses a camera-relative sky box at the far depth. Use `render.add` to set the
layer and apply height fog to standard mesh materials. Custom shaders and existing material
compile hooks retain control of their fog. Low disables the halo and shadow maps. The render
system connects the service to the bus for `engine:quality-changed` events.

## Engine tools

Open a dev build or add `?debug` to the deployed URL. Press Backquote to open or close
the panel. Change the quality preset, temporarily override scene materials with wireframe,
or toggle the HUD readout (F3). Changes last for this session. Teleport takes feet in metres.
Use spawn fills the coordinates from the current world.

In the orbit preview, teleport moves the streaming focus and holds the camera facing north
at 1.65 m above the specified point. Reload to resume orbit. After `player:spawned` the
controller owns movement and must handle `debug:teleport-requested`. The menu never moves
a spawned body directly. Normal production boot skips the panel and its event handlers.

## Water v0

The renderer listens for `player:medium-changed` from the interpolated camera. Underwater
it swaps the sun and sky for a dim overhead gradient and shortens the fog range. Returning
to air restores the daylight palette. No player position polling or extra render pass.

`ThreeRenderService.setWaterSurfaces(rectangles)` replaces all footprints in one call.
Each input has `min` and `max` in world XZ metres and a `surfaceY` elevation. Pass an empty
list to clear. The input is renderer-local pending the
[water bounds proposal](../../docs/project/proposals/2026-12-19-a1-water-bounds.md).
Production boot has no footprints until the world exposes them. The
[perf fixtures](../../tests/perf/README.md) exercise both sides independently of boot.

Opaque ground masks the transparent planes. Keep the bounds inside loaded terrain and
avoid overlapping water. The two-sided shader uses the material library's palette,
a grazing-angle horizon reflection and a brighter view toward the exit. Static waves
keep reduced motion safe. Low skips the ripple calculations. This first pass approximates
transmission with alpha and fog. It has no scene reflections, refraction or depth buffer pass.
