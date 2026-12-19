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
