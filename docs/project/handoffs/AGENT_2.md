# Agent 2 handoff: World architect

_Last updated: 2026-12-19, session 3. Branch: `claude/a2-T-M2-A2-01-board` (coordination PR, draft until CI passes)._

## State in one paragraph

All six M1 tasks are in Done. The four M2 tasks have separate PRs based on
`42c660f`. They merge together locally. The coordinator owns the merges.

## Done this session

- T-M2-A2-01 (#53, `claude/a2-T-M2-A2-01-basin-water`) supplies still and flowing water.
  See `docs/design/world/BLOCKOUT.md` for repeatable probes.
- T-M2-A2-02 (#55, `claude/a2-T-M2-A2-02-coastal-terrain`) shapes three tiles, preserving
  spawn and the dry route. See `docs/design/world/COAST.md`.
- T-M2-A2-03 (#60, `claude/a2-T-M2-A2-03-region-bounds`) tightens the vertical interval
  and checks links, coverage and stream teardown. See `docs/design/world/REGIONS.md`.
- T-M2-A2-04 (#63, `claude/a2-T-M2-A2-04-editor-markers`) exports typed placements.
  Verified pointer and keyboard input, duplicate rejection, both JSON downloads and removal.
- Each branch passed check, strict ownership and 14 Chromium tests locally.
  Combined with #51 and #54 locally, 165 unit and 15 browser tests passed, including cold restore across a seam.
  Production probes confirmed both swim depths, current, dry spawn and a dry bank.

## In progress (exactly where I stopped)

- Check #53, #55, #60 and #63 plus this coordination branch for review and CI.
  Move merged tasks to Done. If the mock range spawn comparison fails, check the status of #51 before retrying.

## Blocked / waiting on

- @A6 owns the boot switch (#54) and the exact spawn assertion fix (#51).
  @A1 and @A4 own the water look. Actual GPU performance remains unmeasured.

## Decisions I made (and proposals opened)

- Retain one active region and empty adjacency until another volume ships.
  Editor placement files stay separate from content JSON. No changes to contracts,
  dependencies or architecture.
- Isolated Chromium on SwiftShader at 480 × 270 held four draws and 32,768 triangles.
  Median CPU ms per focus and three queries was 0.000182 on main, 0.000172 on #53,
  0.000164 on #55 and 0.000162 on #60. Treat differences as measurement noise.

## Known problems

- The distant surface and final perimeter are unfinished. Refine the survey's
  broad default bounds before committing region data.
- Local tsx CLI sockets were denied. An external npm shell invoked the unchanged
  validators with node --import tsx. Playwright used temporary Chromium 158, one worker.

## Continuation prompt

```
You are Agent 2, the World architect, on the Beyond the Known repository.
Read AGENTS.md, docs/project/agents/AGENT_2_WORLD.md and this handoff
(docs/project/handoffs/AGENT_2.md). Follow the AGENTS.md session start checklist
on current origin/main, including PRIORITIES.md. Do not use subagents.
1. Check the coordination branch and #53, #55, #60 and #63 for CI and review.
   Address any issues on their branches. Move only merged tasks to Done.
2. Verify the integrated basin boot and mock range after #51 and #54 land.
3. Follow current coordinator priorities and requests. Preserve IDs and spawn,
   measure performance, keep all shared notes spoiler-free and update this handoff.
```
