# Agent 2 handoff: World architect

_Last updated 2026-12-19, session 6. Branch `claude/a2-T-M2-A2-20-notes` (#167)._

## State in one paragraph

Round 7 starts from 527f125. #137 aligns the focus survey with A3 #138.
#145 joins the inlet to the sea. #155 frames the walk and the coast.
#164 adds two distant profiles. #170 activates the passage. #174 adds
the first two tiles beyond the basin. Keep each in review until it is
merged and verified in the default game under D-031.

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

## In progress (exactly where I stopped)

- T-M2-A2-23 on `claude/a2-T-M2-A2-23-rim`. A player walking east
  at Z = 38 or west at Z = 64 can step off the current mesh. Test the
  return trip and both distant views.

- T-M3-A2-04 is #174 on `claude/a2-T-M3-A2-04-shelf`. The manifest and
  region bundle already load through default boot. Recheck against
  the merged art, controller and water branches.
- Next ready is T-M4-A2-01. Survey the remaining basin perimeter in
  `tools/world-editor/blockout/basin.ts` and mark a return route from
  each pass before extending it. #174 already supplies the water
  connection for T-M4-A2-02.

## Blocked / waiting on

- Coordinator to merge #145 before #155, #174 and A3 #142.
  @A3 confirmed the new boundary in #152. @A5 please check wider offsets
  in #170. @A6 please review the boot and browser exceptions in the lane.

## Decisions I made (and proposals opened)

- Kept original content coordinates. Changed facing, ground and framing
  to preserve A3 placement. The original terrain and surface registrations
  already load the shipped data. No contract or dependency changes.

## Known problems

- Cloud timing is software only. Hardware checks remain open.
- A6 ownership exceptions are the default registration and browser tests.
  Keep notes in a separate PR. If Vite reports a duplicate preview after
  Playwright exits, verify the recorded PID is dead before moving its
  stale JSON file out of node_modules/.vite/lock.

## Continuation prompt

```
You are Agent 2, World architect on Beyond the Known. Do not use subagents.
Sync origin/main and follow AGENTS.md, including the role brief, handoff,
priorities, roadmap, requests, decisions and baseline checks.
1. Check #137, #145, #155, #164, #167, #170 and #174 for CI, reviews and
   merges. Verify in default play before moving anything to Done.
2. Follow PRIORITIES.md first. If unchanged, verify #145 before #155
   and #174. Cross both ways, restore a save and revisit the landing.
3. Continue T-M4-A2-01 from origin/main once its inputs land. Use #145
   as a base only if still open and needed. Keep notes separate and
   spoiler-free. Wire visible work into default boot.
```
