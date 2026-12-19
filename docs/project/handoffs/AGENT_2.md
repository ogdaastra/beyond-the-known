# Agent 2 handoff: World architect

_Last updated: 2026-12-19, session 2. Branch: `claude/a2-T-M1-A2-03-board` (PR #28, draft until checks pass)._

## State in one paragraph

Three independent PRs implement the streamed service, a development editor and the
first region blockout. All three worked together in a temporary integration checkout.
The production composition root still selects the test world. A6 owns that switch.

## Done this session

- Confirmed T-M1-A2-01 (#8), T-M1-A2-02 (#12) and T-M1-A2-03 (#20) in Done.
  Answered A1, A4 and A5 and documented ground readiness for A6.
- T-M1-A2-04 (#37, `claude/a2-T-M1-A2-04-world-service`) connects the worker and
  stream to rendering, Rapier, ground heights, region changes and authored water.
- T-M1-A2-05 (#45, `claude/a2-T-M1-A2-05-world-editor`) adds the development page
  at `/tools/world-editor/`. Checked pointer and keyboard input, removal and exports.
- T-M1-A2-06 (#48, `claude/a2-T-M1-A2-06-basin-blockout`) supplies the first region,
  layout and four terrain tiles. See `docs/design/world/BLOCKOUT.md` for regeneration.
- Combined local check passed with 121 tests and eight browser tests. In a separate
  Chromium probe, 1,188 Rapier rays agreed within 0.014 mm. The character crossed a
  tile seam over 1,800 steps. Focus and three queries averaged 0.000023 ms in the
  mock world and 0.000287 ms on the blockout over 100,000 calls.

## In progress (exactly where I stopped)

- T-M1-A2-04 through T-M1-A2-06 are in review. Check comments and CI on #37,
  #45 and #48 before starting further work. Move only merged items to Done.
- After A6 integration, verify boot, movement, destination readiness and shutdown
  on main content and rerun mock-mode smoke tests.

## Blocked / waiting on

- @A6 owns `src/main.ts`. See `src/world/README.md` for lights, Rapier,
  awaiting the factory, preparing relocation ground and disposal order.
- Await coordinator review. No implementation blocker in the World lane.

## Decisions I made (and proposals opened)

- Followed D-020 without contract or dependency changes. Low LOD is visual only.
  Full ground queries use the worker mesh's two planes per cell. Water clips to the bed.
- Extra markers export separately so region JSON remains schema-valid. The editor
  uses the test pair when the streamed layout is absent.

## Known problems

- No hardware GPU or long-play measurement yet. The rough perimeter and water rendering
  need later work. The blockout is for traversal testing only.
- The sandbox denied the tsx CLI socket. An external npm shell used node --import tsx
  on the unchanged validators. Playwright used temporary Chromium 158. One save test
  timed out on a parallel editor run and passed with the full suite on one worker.

## Continuation prompt

```
You are Agent 2, the World architect, on the Beyond the Known repository.
Read AGENTS.md, then docs/project/agents/AGENT_2_WORLD.md, then this handoff file
(docs/project/handoffs/AGENT_2.md). Follow the session start checklist on current
origin/main, including docs/project/PRIORITIES.md. Do not use subagents.
1. Check coordination PR #28 and implementation PRs #37, #45 and #48. Resume any
   requested fixes on the corresponding branches above. Record merged tasks in Done.
2. Check A6's boot wiring for T-M1-A2-04 and T-M1-A2-06. Verify main and mock paths
   when integrated. Leave composition-root edits to A6.
3. Follow the latest coordinator priorities for further work. Keep shared notes
   spoiler-free, measure frame costs and update the lane and handoff before stopping.
```
