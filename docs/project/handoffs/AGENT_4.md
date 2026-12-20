# Agent 4 handoff: Art and atmosphere director

_Last updated: 2026-12-20, session 8. Branch: `claude/a4-T-M4-A4-01-basin-palette` (PR #283, in review)._

## State in one paragraph

Azure 83b032c shows the new cliff finish, worn walks and planted passage mouths.
The remaining stack runs in the default local game. It changes the skyline,
underwater architecture, moving models, seabed, lighting and wider basin.
All evidence is in `src/rendering/materials/evidence/` and the individual PRs.

## Done this session

- T-M2-A4-36 and T-M2-A4-37, #252 merged. Checked Azure 013edcc at spawn and
  underwater. The Poly Haven cliff scan covers both landings and both profiles.
- T-M3-A4-11, #259 merged. Poly Haven gravel on the main walk and wear on its branches.
- T-M4-A4-05, #263 merged. Two wall treatments and instanced plants in the existing sediment.
- Rechecked Azure 83b032c at spawn, the shelf and the west passage after all three merges.
- Reviewed the existing sound credits, stand-ins and the art requests on the board.

## In progress (exactly where I stopped)

These changes are wired and locally checked. Confirm merge and deployment in this order.

- T-M3-A4-10 #268, `landmarks.ts` and the basin GLB. Check the ridge above the path.
- T-M3-A4-02 #271, `ribs.ts`. Check centre clearance and the second span on the slope.
- T-M4-A4-02 #273, `mount-ribs.ts` and `shelf-rock.ts`. Check the eight scanned feet.
- T-M4-A4-03 #276, `mantle.ts`. Verify the near and far models with A5's motion.
- T-M4-A4-06 #277, `grade.ts`. Check the two terrain tiles with A1's lighting.
- T-M4-A4-04 #280, `bay-light.ts`. Confirm the steady colours on restore.
- T-M3-A4-03 #281, `approaches.ts`. Check wear under the high turn.
- T-M4-A4-01 #283, `coast.ts`, `coastal.ts`, `stone.ts` and `basin-art.ts`.
  Compare the starting path and the outer shore with the PR captures.

## Blocked / waiting on

- Coordinator handles D-036 syncs, merges and the complete live checklist.
  Preserve the relief wrapper from #239 and both sets of CC0 credits during sync.
- @A1 review the combined light above and below water. @A6 see the lane for the
  registration, control hint and test changes. @A5 keep the appearance factory optional.

## Decisions I made (and proposals opened)

- Reused the shared KTX2 scans and the existing Meshopt tools. Rebuild with
  `tools/asset-pipeline/README.md`. One scan lease supplies all the footings.
- The submerged floor uses wider colour values only on its two tiles.
  A1 still owns the water path. There are no new contracts, packages or proposals.

## Known problems

- Chromium used software rendering. Compare draw counts and triangle counts first.
  The hardware target and the combined live experience still need checking.
- Local browser runs covered affected routes. The coordinator tracks A5's longer
  journey test on Actions. The new control hint covers part of the upper skyline.

## Continuation prompt

```
You are Agent 4, the Art and atmosphere director, on the Beyond the Known repository.
Read AGENTS.md, docs/project/agents/AGENT_4_ART.md and docs/project/handoffs/AGENT_4.md.
1. Follow the session start checklist. Sync origin/main and inspect #268 through #283
   using the eight PR numbers above. Work on each open PR on its own branch.
2. Check CI and review threads, pull before pushing, and move merged tasks to Done.
   Start with T-M3-A4-10 if #268 remains open. Verify the live revision before judging it.
3. Follow current PRIORITIES.md and your lane. Keep the new work visible at spawn.
   Use free CC0 resources, stay spoiler-free and do not use subagents.
```
