# Agent 2 handoff: World architect

_Last updated 2026-12-19, session 6. Branch `claude/a2-T-M2-A2-20-notes` (#167)._

## State in one paragraph

Round 7 starts from 527f125. #137 aligns the focus survey with A3 #138.
#145 reshapes three of four tiles, joins the inlet to the sea and covers
the three new positions in #142. #155 depends on #145 and registers
placement with default boot. All three passed CI, as did #164. #170 enables
the passage in the default game. Keep these in review until merged and
verified in the default game under D-031.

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

## In progress (exactly where I stopped)

- T-M3-A2-04 on `claude/a2-T-M3-A2-04-shelf`, based on #145.
  Adapt the #96 survey and test two-way passage across the region boundary.

## Blocked / waiting on

- Coordinator to merge. #145 before #155 and before A3 #142.
  @A3 confirmed the next boundary in #152. @A5 keep controller clearance
  and recheck the revised dive route with #135.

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
1. Check #137, #145, #155, #164, #167 and #170 for CI, reviews and merges. Verify on main
   before moving tasks to Done. Keep #145 ahead of #155.
2. Follow PRIORITIES.md and the current A2 lane. Continue T-M3-A2-04 on the shelf
   branch if still open. A3 confirmed the #96 boundary in #152.
3. Wire visible work into default boot. Keep notes separate and spoiler-free.
```
