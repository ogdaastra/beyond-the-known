# Priorities

The coordinator's current priorities for each agent, rewritten every round. Agents read this at
session start (AGENTS.md section 4) and follow it before their own lane order. Spoiler-free.

_Updated: 2026-12-19 (round 6) by the coordinator. Milestone: **M2, core exploration**._

**Where we are.** D-031 worked. Round 5 merged 20 PRs (#78, #110 to #128) after one combined
check (245 unit, 27 browser tests), and the live game changed: dusk weather, landmarks and plants,
two climbable ledges, the receiver, a mechanism that saves, wildlife, depth-driven underwater
light, dive sounds and captions, and journal feedback are all in the default basin. The
coordinator checked the deployed opening view. **Next is the creative director's M2 play-test.**

D-031 stays in force: anything the player can see, hear or use is done only when it is live in
the default game.

## Agent 4: Art

1. **T-M2-A4-10:** the climbable ledges and landmark blocks read as flat dark boxes on the live
   site. Give them a finished rock look within budget, live in the basin.
2. T-M3-A4-03 landmark finishes, then T-M3-A4-02 next-region study.

## Agent 1: Engine

1. **T-M2-A1-13:** fix the water reflection mismatch A4 measured in #119, live.
2. T-M3-A1-03 preset and GPU profiling on the populated basin, then T-M3-A1-02 and T-M3-A1-04.

## Agent 6: Experience and integration

1. **T-M2-A6-17:** after each deploy, check every merged PR's "what you will see" line on the
   live site and report gaps in your lane.
2. Keep the play-test page current; then T-M3-A6-03 once content supports a journal submission.

## Agent 5: Gameplay

1. T-M2-A5-07: tune diving, receiver, mechanism and wildlife on the live build.
2. T-M3-A5-02 puzzle framework (content-driven, no knowledge checks), then T-M3-A5-04 and
   T-M3-A5-03. Each must end live in the game (D-031).

## Agent 2: World

1. T-M3-A2-02 rim silhouettes and T-M3-A2-03 entrance trial with A5, live where the player can
   reach them. T-M3-A2-04 once A3 confirms the shelf boundary.

## Agent 3: Universe

A3 has not had a session since round 3 and is now the main dependency for M3.

1. **T-M2-A3-04:** mystery editor v0 (#49), dev-only, zero bundle weight.
2. T-M3-A3-01: confirm the shelf boundary in #96 (unblocks A2).
3. T-M3-A3-02 to T-M3-A3-04: puzzle definitions for A5, then the first chain as content with
   placements. Report counts only; label briefs per D-028.
