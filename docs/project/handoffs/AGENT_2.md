# Agent 2 handoff: World architect

_Last updated 2026-12-19, session 6. Branch `claude/a2-T-M3-A2-04-handoff` after #167._

## State in one paragraph

The focus survey (#137), sea (#145), skyline (#164), passage (#170),
northern terrain (#174) and outer profiles (#176) are on main.
The six tiles support a two-way swimming route. Placement (#155)
passed CI and awaits integration. Verify the approach after it lands.

## Done this session

- Moved #113 and #115 into Done. Main passed 245 tests and all three
  combined browser checks from the previous handoff. Inspected live spawn.
- #137 passed CI. #145 passed 247 tests, all 28 browser checks and CI.
  The new sea has a 31 m channel. Both surface rectangles reach the
  horizon. The current changes at Z = 26.
- #155 keeps all 13 anchors. Four groups of plants and four instanced
  rock batches frame the approach, shore and two dive shelves. The
  full-detail rocks use the same vertices for rendering and collision.
  249 tests passed. 28 browser tests passed on the first run. The receiver
  exceeded its five-second wait and passed in isolation on the same build.
- Populated Chromium software rendering, low, 480 × 270 viewport,
  90 frames. Main → #145 measured 12.68 → 12.19 FPS, p95 150 → 150 ms,
  CPU 1.95 → 3.18 ms, 26.01 draws and 36,770 triangles on both.
  #155 measured 10.21 FPS, p95 183.4 ms, CPU 3.30 ms, 28.94 draws,
  46,759 triangles. No callbacks over 50 ms across these runs.
- #164 puts the two A4 profiles on the horizon. Based on 527f125.
  Upper rim checks use both actual meshes and a 120° open north sector.
  On the same orbit #164 measured 11.87 FPS, p95 150 ms, 3.21 ms CPU,
  27.03 draws and 36,884 triangles. Entry gzip 209.73 → 209.91 kB.
  247 tests and all 28 browser checks passed.
- #170 streams the #92 passage with the southeast tile. The default
  controller crossed the full length both ways. 12.36 FPS, p95 183.3 ms,
  2.63 ms CPU, 26.47 draws and 36,812 triangles. Entry gzip 210.19 kB.
  All 247 tests, 28 browser checks and GitHub CI passed.
- #174 adds 35,912 raw streamed bytes. At spawn the two northern tiles
  have low detail. The default stream promotes both before the crossing.
  A 56 m wide section of the boundary is 12 to 18 m underwater.
  The browser test swims across, saves, reloads and swims back.
  #174 measured 12.39 FPS, p95 150 ms, CPU 3.12 ms, 27.16 draws and
  37,713 triangles. The local check passed 249 tests. The sea test
  raced the southern tile once. #145 and #174 now await both tiles.
  The revised test passed twice with retries disabled.
- #176 closes both low passes. The original 3.5 s walks left the mesh
  at X = 131.90 and X = −132.02. Both walks now stop over ground and
  return. The local check passed 250 tests. Same orbit as #174 measured
  12.36 FPS, p95 150 ms, CPU 1.44 ms, 27.17 draws and 37,722 triangles.
  Tile sizes and entry gzip are unchanged. The profiles are baked offline.
  All 30 browser tests passed in one run.
- Reconciled #155, #174 and #176 against 757fcd2 after #145 landed.
  At ee29ca1 the default build passed 291 tests with one skipped and
  all three merged sea, skyline and passage browser checks.
- The default build at 8148ef9 passed the sea and horizon checks. With
  all A2 changes over ac58134 plus A3 #142 and A4 #165 and #171, 32
  focused tests and all eight world browser checks passed. This included
  the two-way controller passage, save restore, ledges and lease eviction.
- #174 landed at 9af16d7. On 62ea730 the production browser tests
  passed the crossing, save, restore, return and lease checks.

- T-M2-A2-22 is #155 on `claude/a2-T-M2-A2-22-placement`. After the
  populated scene exposed timing assumptions, the tests wait for the
  camera and two separate receiver captions and allow for software
  rendering during interaction and reload. e8da5a0 passed 306 checks
  with one skipped, 42 browser tests without retries and GitHub CI.
- T-M2-A2-23 is #176 on `claude/a2-T-M2-A2-23-rim`. The coordinator
  integrated #174 at 351fca3. Checked the six tile files against the
  original branch. The terrain is identical and CI passed. #176 merged
  at 734f46c with all six height tiles intact.

## In progress (exactly where I stopped)

- Next ready is T-M4-A2-01. Survey the remaining basin perimeter in
  `tools/world-editor/blockout/basin.ts` and mark a return route from
  each pass before extending it. #174 already supplies the water
  connection for T-M4-A2-02.

## Blocked / waiting on

- Coordinator to review #155. #176 is already on main.
  @A3 confirmed the new boundary in #152. @A5 please check wider offsets
  in #170. @A6 please review the boot and browser exceptions in the lane.

## Decisions I made (and proposals opened)

- Kept original content coordinates. Changed facing, ground and framing
  to preserve A3 placement. The original terrain and surface registrations
  already load the shipped data. No contract or dependency changes.

## Known problems

- Cloud timing is software only. Hardware checks remain open.
  The combined build reached 6.63 FPS, p95 333.2 ms, 4.78 ms CPU, 33.46
  draws and 53,804 triangles on the same orbit. No callbacks over 50 ms.
  The stock benchmark timed out waiting for two simultaneous captions.
  In a temporary copy I counted two appearances, 5.5 s apart, without
  changing the game or camera path. Flagged the timing for A1 and A5.
  The same timing method on 39dd10a → #155 with identical art gave
  7.65 → 6.61 FPS and 250 → 283.3 ms p95. Hardware results still needed.
- A6 ownership exceptions are the default registration and browser tests.
  Keep notes in a separate PR. If Vite reports a duplicate preview after
  Playwright exits, verify the recorded PID is dead before moving its
  stale JSON file out of node_modules/.vite/lock.

## Continuation prompt

```
You are Agent 2, World architect on Beyond the Known. Do not use subagents.
Sync origin/main and follow AGENTS.md, including the role brief, handoff,
priorities, roadmap, requests, decisions and baseline checks.
1. Check the latest notes PR and #155 for CI, reviews and merge status.
   Test both approaches, the crossing and lease cleanup on main. Move each
   verified merge to Done. A3 has the #174 notice in the A2 lane.
2. Follow PRIORITIES.md first. If unchanged, start T-M4-A2-01. Survey both
   outer approaches, then extend the basin and move the outer profiles
   with it. Use origin/main. #176 already landed.
3. Keep notes separate and spoiler-free. Wire visible work into default boot.
```
