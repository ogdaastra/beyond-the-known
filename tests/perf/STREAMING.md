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

## Collider parity on the focus grid

Run the opt-in timing pass in an otherwise idle checkout with the pinned Rapier build.

```sh
TERRAIN_BENCH=1 npm test -- src/physics/terrain-parity.test.ts --maxWorkers=1 --disableConsoleIntercept
```

The normal unit suite checks two adjacent 128 m tiles at 2 m pitch for each
axis. Heights vary along both axes and across cell diagonals. Both colliders
receive identical synthetic samples. The triangle mesh uses a northwest origin
and the southwest to northeast diagonal. The heightfield is centred and uses
column-major samples. The independent reference interpolates each triangle.

On 527f125 with the comparison fixture, each representation returned all 3,870
vertical probes. Maximum height error was 0.011 mm including probes exactly on
the diagonal, on each seam and 1 mm to either side. A capsule crossed each seam
for 120 fixed steps. Ground contact agreed at every step. Maximum separation was
1.50 mm across X = 0 and 5.28 mm across Z = 0. The latter exceeds the initial
2 mm comparison. The regression bound is the controller's 10 mm skin.

The timing pass uses 10 warm-up pairs then 100 pairs with alternating order.
It measures synchronous addCollider separately from the first terrain ray,
which refreshes Rapier's query index. It excludes input preparation, removal,
worker travel and frame pacing. Use medians and p95 from the same run.
No timing threshold is enforced in CI.

Keep D-020. The heightfield reduces insertion work in this fixture, but the
two motion tracks diverge. Check steep authored banks, steps, reverse travel
and full-resolution edges on the live route with A2 before proposing a change.
