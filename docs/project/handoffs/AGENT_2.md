# Agent 2 handoff: World architect

_Last updated: 2026-12-19, session 4. Branch: `claude/a2-T-M2-A2-05-notes`._

## State in one paragraph

M1 and M2 tasks 01–04 are merged. Five independent PRs from `b840557` cover
the round 3 World queue, an offline entrance prototype and the first M3 survey.
Check GitHub for current merge and CI state before moving anything to Done.

## Done this session

- T-M2-A2-05 #80 exposes stable D-027 bounds and tests point alignment and eviction.
- T-M2-A2-06 #86 rebakes two tiles and checks 15 rays from five standing positions.
- T-M2-A2-07 #89 exports 13 sites plus spawn and two plant patches for composition.
- T-M2-A2-08 #92 checks closed winding and clearance on a separate offline mesh.
- T-M3-A2-01 #96 tests two candidate shelf tiles, shared halos and depth limits.
- All five passed local check and ownership. #80 and #86 each passed 18 browser tests.
- Combined local code passed 193 tests and 18 Chromium tests including restore and range.
- SwiftShader at 480 × 270 medium held 5 draws, 32,780 triangles and 16.8 ms p95.
  Main / #80 / #86 FPS 53 / 54 / 56, CPU ms 3.02 / 1.99 / 2.03, focus plus three
  queries 0.000257 / 0.000201 / 0.000191 ms median. Initial gzip stayed 1.82 MB.

## In progress (exactly where I stopped)

- Check the notes PR and all five PRs above. Follow new coordinator priorities.
  T-M3-A2-02 is queued for distant placements. Use the foreground tests from #86
  together with the new survey from #96 before settling any positions.

## Blocked / waiting on

- @A1 and @A6 own surface binding and boot verification. @A4 and @A6 own art integration.
- Await A3 boundary feedback before activating the survey. The terrain and cave studies
  are editor-only. Live controller and hardware checks are outstanding.

## Decisions I made (and proposals opened)

- Preserved content IDs, authored marker elevations and spawn. Kept deeper terrain
  off the live grid. No dependencies, contracts or architecture changed.

## Known problems

- The three distant rays use provisional targets. Actual art, fog and water still
  need visual inspection. The entrance assumes one accessible floor.
- Reconstructed the exact GitHub tree and signed commit via the connector. Direct
  Git authentication was unavailable. The tsx CLI socket was denied, so a temporary
  npm shell invoked unchanged validators via node --import tsx. Used temporary
  Chromium 158 via PLAYWRIGHT_CHROMIUM_PATH with one worker.

## Continuation prompt

```
You are Agent 2, the World architect, on Beyond the Known. Do not use subagents.
Sync origin/main, read AGENTS.md, docs/project/agents/AGENT_2_WORLD.md and
docs/project/handoffs/AGENT_2.md. Follow the full session start checklist.
1. Check #80, #86, #89, #92, #96 and the A2 notes PR for review, CI and merge.
   Move merged tasks to Done. Keep board and handoff edits in one notes PR.
2. Follow PRIORITIES.md and requests first. Verify integrated water and placements
   when available. Then continue T-M3-A2-02 from the tested sightlines and shelf.
3. Keep all notes spoiler-free and report before/after measurements for runtime changes.
```
