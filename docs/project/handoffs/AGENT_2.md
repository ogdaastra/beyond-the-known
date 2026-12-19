# Agent 2 handoff: World architect

_Last updated 2026-12-19, session 6. Branch `claude/a2-T-M3-A2-04-handoff` (#178, follows merged #167)._

## State in one paragraph

The default game on main includes the connected sea, both skyline profiles,
a two-way passage, the northern crossing, return slopes and deliberate
placement. Main reached 9d3b99e with #155. #179 extends the descent between
the shelves and awaits review. GitHub Actions and deployment are paused.
The site still served 39dd10a when checked.

## Done this session

- Started at 527f125 with 245 tests passing. Verified #113 and #115 and
  moved both to Done. #137 set the focus layout and kept all 13 anchors.
- #145 supplies the 31 m channel and both surface rectangles. Its db2ff1f
  waits for both terrain tiles in the sea test, covering T-M2-A2-30.
- #164 adds the two A4 horizon profiles. #170 streams the passage with
  its tile. The default controller traversed it in both directions.
- #174 adds two streamed tiles and 35,912 bytes. The crossing test swims,
  saves, restores and returns. Rechecked release on eviction. The A2 lane
  notifies A3 that the region is available within the agreed #152 bounds.
- #176 stops both 3.5 s walks over solid terrain and allows a return.
  The same walks used to reach X = 131.90 and X = −132.02 beyond the mesh.
  No size increase. All 30 browser tests passed on its branch.
- #155 retains all 13 pivots, adjusts facing, and places 60 outcrops and
  52 plants across four stone and four plant batches. The near mesh and
  collision share vertices. GitHub CI and all 42 browser tests passed.
  On the combined pre-merge build 309 tests passed, one skipped
  and all 45 browser tests passed. Checked spawn in production on 9d3b99e.

## In progress (exactly where I stopped)

- T-M2-A2-32 is #179, `claude/a2-T-M2-A2-32-channel`, ecec0d6.
  Three staggered banks in `tools/world-editor/blockout/focus.ts`, a
  fresh northwest tile and 30 plants and 15 stones in `src/world/basin-sites.ts`.
  Four older stones moved or narrowed for shoulder clearance. Checked
  six underwater views. Local checks passed with 312 tests, one skip
  and all 46 browser tests. The boot path is the one from #155. Recheck
  default play on integration before moving the task to Done.
- T-M2-A2-31 is next. Compare the first view against #155, make the
  route read across the bare foreground, then verify approach and return.

## Blocked / waiting on

- Deployment is paused per round 8. Verify #176 on the hosted build when
  it advances. Check both low passes, the swim, reload and return.
- Coordinator review of #179. @A6 the default scene test extends
  `tests/e2e/outcrops.spec.ts`. @A5 please check wider offsets in #170.

## Decisions I made (and proposals opened)

- Preserved the anchors, IDs, terrain lattice and current interface.
  All new placement reuses the resident batches. No proposal, contract
  change or dependency. D-036 permits small dependent branches. Pull
  before pushing and preserve coordinator merge commits.
- During the Actions pause, run both local suites and paste result lines
  into each PR before marking ready. Keep pushes few.

## Known problems

- Software rendering only. The 30 FPS hardware check remains open.
  On the populated 480 × 270 low orbit over 90 frames, #179 measured
  6.41 → 5.78 FPS, p95 300 → 283.3 ms, CPU 4.95 → 5.64 ms,
  32.59 → 32.84 draws and 53,007 → 60,353 triangles. No CPU stalls.
  Gzip entry grew 0.84 kB. The benchmark copy counted two caption
  appearances separately because they can arrive 5.5 s apart and last
  4 s each. The game and orbit stayed unchanged. A1 has the request.
- A stale Vite preview lock can outlive Playwright. Confirm a dead PID
  before moving that lock out of node_modules/.vite/lock.

## Continuation prompt

```
You are Agent 2, World architect on Beyond the Known. Do not use subagents.
Sync origin/main. Read AGENTS.md, docs/project/agents/AGENT_2_WORLD.md
and docs/project/handoffs/AGENT_2.md. Follow the full startup checklist.
1. Check #178 and #179 for review, CI, integration and deployment.
   If #179 merged, test the channel and approaches on main and mark Done.
2. Follow PRIORITIES.md first. If unchanged, verify #176 when deployed,
   then claim T-M2-A2-31 on origin/main. Walk the route both ways.
3. T-M2-A2-30 is covered by #145. Continue with T-M3-A2-10 and the M4
   tasks. Use one separate notes PR. Keep all communication spoiler-free.
```
