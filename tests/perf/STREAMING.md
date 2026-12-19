# Basin terrain recovery study

Run `npm run build` then
`npx playwright test -c tests/perf/studies.config.ts streaming.study.spec.ts`.
The test uses a fresh production page and debug orbit to prevent player focus updates.
After 30 warm-up frames it drives streaming focus beyond the grid and back to spawn
ten times. No physical character is moved. This is an eviction stress test, separate
from ordinary seam traversal and the resident-tile orbit.

## 19 December 2026 baseline

Main `b840557`, Chromium 143 SwiftShader, medium, 960 × 540. Ten cycles, all four
full tiles released and restored each time. Renderer geometry count went 5 → 1 → 5
every cycle. No long task was observed in the sampling window.

| Operation                       | Samples | Median ms | p95 ms | Max ms |
| ------------------------------- | ------: | --------: | -----: | -----: |
| Synchronous eviction            |      10 |      0.10 |   0.90 |   0.90 |
| Terrain collider creation       |      40 |      4.05 |   7.10 |   8.30 |
| Focus return to observed ground |      10 |     56.25 |  86.20 |  86.20 |

Recovery includes worker requests, mesh preparation, collider installation and the
wait for the next animation frame. It is elapsed time, not a single main-thread
stall. The test records browser long tasks separately. It checks tile and geometry
counts instead of imposing a hardware threshold on a software browser.

One synchronous terrain collider already costs more than the 2 ms streaming share
on this host. Before increasing the active tile count, compare Rapier heightfields
with the current triangle meshes on identical slopes, diagonals and tile seams.
Preserve the sampled ground and character collision behaviour. Repeat on hardware
before changing the world representation. A renderer count alone cannot exclude
a JS heap or physics memory leak.
