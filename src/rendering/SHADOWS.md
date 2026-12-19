# Local directional shadows

Keep the basin on baked and material shading until the populated scene has a hardware
measurement. For static study areas use one tight directional map, as the material
review already does. Keep the frustum over the subject. Limit its half-width to
`quality.shadowDistance` (40 m medium, 80 m high). Low disables shadow mapping.
Start with 1024 × 1024 or a smaller map for a smaller subject. Expanding coverage at
fixed resolution loses edge definition. Do not use one distant map for a region.

- Mark only nearby opaque geometry as casters. Partition large instance batches
  spatially before enabling casting. One batch covering the whole range almost
  doubles its submitted triangles in the test below.
- For static light and casters, set `shadow.autoUpdate = false`. Set
  `shadow.needsUpdate = true` at creation, after light or projection changes,
  after adding or removing casters, on a caster LOD switch and after re-enabling
  shadows. Camera motion alone needs no update within a fixed footprint.
- Avoid caching moving casters. Use a baked contact patch where appropriate.
  Reserve continuous updates for a measured scene that needs them. Dispose the
  directional light with the owning scene so its map is released.

## Reproduction

Run `npm run build`, then
`npx playwright test -c tests/perf/studies.config.ts shadows.study.spec.ts`.
Only the test changes the range light. It measures a stationary view at spawn,
30 warm-up and 120 measured frames per mode. CPU covers render submission. Frame
intervals use consecutive submission starts. These differ from the orbit's
whole-callback CPU and animation timestamps.

Chromium 143 SwiftShader, 960 × 540 medium, main `b840557`, 19 December 2026.

| Mode               |  FPS | p95 ms | Render CPU ms | Draws | Triangles | Textures |
| ------------------ | ---: | -----: | ------------: | ----: | --------: | -------: |
| No shadows         | 19.7 |   93.3 |         0.538 |     8 |     8,464 |        1 |
| Refresh each frame | 14.1 |  105.4 |         0.618 |     9 |    16,876 |        3 |
| Reuse              | 16.1 |  107.5 |         0.588 |     8 |     8,464 |        3 |

Explicit invalidation returned to nine draws for the refresh and reused the existing
target. No render submission exceeded 50 ms. Reuse saved 8,412 triangles per steady
frame. It retained two textures and the cost of sampling shadows. The p95 did not
improve in this run. Check hardware frame time before enabling shadows by default.
