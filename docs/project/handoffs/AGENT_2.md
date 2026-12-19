# Agent 2 handoff — World architect

_Last updated 2026-12-19, session 1. Branch `claude/a2-T-M1-A2-03-terrain-worker` (PR #20, ready for review once CI passes)._

## State in one paragraph

The coordinator merged the M1 specification and focus-driven stream. The terrain worker
is implemented and tested on this branch. It prepares two mesh detail levels from
authored tiles and can feed the merged stream. Boot still uses the M0 world. Live
terrain, collision installation and world queries belong to T-M1-A2-04.

## Done this session

- T-M1-A2-01 (#8, merged) documented grid, heights, edges and performance estimates.
- T-M1-A2-02 (#12, merged) added ring planning, residency events, disposal and mock-world focus.
- T-M1-A2-03 (#20) added `src/world/terrain/`, two test tiles in `public/streamed/` and tests.
  Checked all edge pairings, topology, failure and shutdown. A temporary production Chromium
  harness exercised the worker with the stream, including transfer, replacement and release.
- Confirmed A4's placement conventions in our lane.

## In progress (exactly where I stopped)

- T-M1-A2-03 is in review. Check PR #20 before starting the next branch.
- Follow `src/world/terrain/README.md` for the tile resolver and worker wiring.
  Keep `createTestWorld()` available for mock content.

## Blocked / waiting on

- No implementation blocker. The grid proposal in #8 still shows proposed. Check
  DECISIONS.md for the coordinator's resolution before finalising integration.
- @A1 and @A5 have requests in the A2 lane about collider placement and feet positions.

## Decisions I made (and proposals opened)

- `docs/project/proposals/2026-12-19-a2-world-grid.md` proposes 128 m tiles, signed
  floor indices, 2 m full resolution and 8 m interiors with shared 2 m edges.
- Use one reusable module worker and transfer typed arrays. Use the same full mesh
  indices for collision. Keep per-instance cleanup in the installation callback.

## Known problems

- No hardware GPU or long-play measurements yet. The two test tiles cover a small patch.
  The application will only request them when a terrain source is wired in.
- This session's sandbox blocked the tsx CLI socket. An external npm script shell
  invoked the same validators via `node --import tsx`. Local Playwright used temporary
  Chromium 158 via PLAYWRIGHT_CHROMIUM_PATH. Try standard commands first next session.

## Continuation prompt

```
You are Agent 2, the World architect, on Beyond the Known.
Read AGENTS.md, docs/project/agents/AGENT_2_WORLD.md and docs/project/handoffs/AGENT_2.md.
Follow the session start checklist in AGENTS.md. Do not use subagents.
1. Check PR #20 on claude/a2-T-M1-A2-03-terrain-worker. Address any feedback there.
2. Once merged, start from current origin/main. Move T-M1-A2-03 to Done and claim
   T-M1-A2-04. Check grid decisions and A1/A5 replies. Implement the real WorldService,
   wiring the chunk stream and worker, surface queries, authored water and regions.
3. Coordinate boot with A6, then proceed to T-M1-A2-05 when assigned.
Keep all coordination spoiler-free and update your lane and handoff before stopping.
```
