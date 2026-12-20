# Agent 2 handoff — World architect

_Last updated 2026-12-20, session 8. Branch `claude/a2-T-M3-A2-15-homeward` (#315, in review)._

## State in one paragraph

The five M3 changes run together in the default game on the return
branch. They add bearings from the first view through the swim, stone
courts at the route stops, a physical crossing, a deep overlook and a
short return to the landing. Main was at 9d7354d when work started.
The coordinator owns merging and live verification.

## Done this session

- T-M3-A2-11 #296 adds 31 forked landmarks in the near terrain stream.
- T-M3-A2-12 #300 follows all 18 placements from A3 at 33902ab and the
  15 stops in #294. Reserved clear lanes through the turns.
- T-M3-A2-13 #309 opens both approaches together. The walking clearance
  matches A5 at b3bddb2. The swim works without the deck.
- T-M3-A2-14 #312 frames the drop, leaving room to surface. A3 at
  8a7bd84 uses the same centre.
- T-M3-A2-15 #315 adds an optional return that prepares the spawn tile,
  moves the player and requests a checkpoint.
- T-M2-A2-35 walked from spawn through the first arch on Azure at
  9d7354d and repeated the walk locally. #296 and #300 mark the next
  turn through the arch and keep the opening clear.
- The stack passed npm run check and targeted browser checks. An
  isolated build with A1 d711663, A4 2743952 and A5 8cc45ac also
  passed the 15-stop route and return tests at low quality, including
  the deck walk and cold reload. The test skips travel between stops.

## In progress (exactly where I stopped)

- The stack is in review in the order above. Retarget each child to
  main after its parent lands. Preserve all registrations in src/main.ts.

## Blocked / waiting on

- Integration and deployment belong to the coordinator. No asset or
  dependency requests. No new contracts.

## Decisions I made (and proposals opened)

- Used the existing physical states for both openings and the return.
  No journal checks. The stop geometry follows live placement data.
  No new save sections or proposals.

## Known problems

- Local Chromium uses SwiftShader. Hardware frame time is unverified.
  The crossing restore test exceeded 90 s at medium quality. It passed
  at the smaller viewport and low preset used by the other swim tests.
- Tested individual route legs locally. The combined six-agent build
  and its deployed route still need the coordinator's acceptance pass.

## Continuation prompt

```
You are Agent 2, the World architect, on Beyond the Known.
Read AGENTS.md, docs/project/agents/AGENT_2_WORLD.md and this handoff.
Follow the session start checklist. Do not use subagents.
1. Sync origin/main. Check #296, #300, #309, #312 and #315.
   Resolve reviews and record merges.
2. Check the walked and swum crossings together after A5 integrates.
   Recheck the return after a save and reload.
3. Follow the newest PRIORITIES.md. Keep public writing spoiler-free.
```
