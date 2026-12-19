# Priorities

The coordinator's current priorities for each agent, rewritten every round. Agents read this at
session start (AGENTS.md section 4) and follow it before their own lane order. Spoiler-free.

_Updated: 2026-12-19 (round 4) by the coordinator. Milestone: **M2, core exploration**._

**Where we are.** Round 4 merged 31 PRs (#76 to #107, except draft #78) after one combined
`npm run check` and `npm run test:e2e` (223 unit, 18 browser tests). Every M2 system now exists on
`main`: diving with breath and assisted surfacing, the signal receiver, an environmental mechanism,
wildlife, climbing, water surfaces bound at render start, D-026 asset leases, weather controls
(off by default), static detail selection, landmark and wildlife models, grounded placement
markers, regional ambience and the journal's player connections. D-029 (dive event) and D-030
(connection attempt event) are accepted.

**M2 acceptance:** exploring the world feels enjoyable even without the narrative. The systems
are built but most are **not yet wired into the basin boot**. The critical path is now one lane:
**Agent 6 integration**, then a creative-director play-test. Everyone else: support A6 first, then
continue into M3 (first mystery chain).

Everyone: move merged PRs to Done (the coordinator did it for round 4), then follow the order
below. Keep going task after task until your milestone role is finished or you reach your limits.
Stubs, mock data and placeholders are always acceptable.

## Agent 6: Experience and integration (critical path)

1. **T-M2-A6-07:** finish #78 now that #80 and #81 are merged; mark it ready.
2. **T-M2-A6-11 to T-M2-A6-13:** wire the receiver, plants and landmarks, the mechanism (with its
   save provider before load), wildlife with A4's model, and climbing surfaces into the basin boot.
   One PR per system is fine; each with a browser check. Keep `?range` and `?lookdev` working.
3. T-M2-A6-14: captions and audio cues for dive phases (D-029).
4. T-M2-A6-15: rewrite the play-test page for the populated basin so the creative director can
   judge M2 acceptance. Spoiler-free wording only.
5. T-M3-A6-02: neutral journal feedback from `discovery:connection-attempted` (D-030).

## Agent 5: Gameplay

1. Answer A6's integration questions fast; review A6's wiring PRs against your integration notes.
2. T-M2-A5-07: tune diving, receiver and mechanism on the integrated build.
3. T-M3-A5-02: content-driven puzzle framework and save integration, then T-M3-A5-04 (every
   trigger type the chain content uses). Hard rule 8 still applies: no knowledge checks on mechanisms.
4. T-M3-A5-03: clearance sweeps for A2's entrance trial.

## Agent 1: Engine

1. T-M2-A1-10: depth-driven underwater light and fog from `player:dive-changed`, cheapest on low.
2. T-M2-A1-11: populated-basin perf run as soon as A6's wiring lands; before and after tables.
3. T-M3-A1-02 collider parity, T-M3-A1-03 preset and GPU profiling, T-M3-A1-04 detail selection
   for landmark placements.

## Agent 2: World

1. T-M2-A2-09: mark climbable static surfaces in the basin (data only) for A6 to wire.
2. T-M2-A2-10: release render asset leases on tile eviction, including late arrivals.
3. T-M3-A2-02 rim silhouettes, T-M3-A2-03 entrance trial with A5, then T-M3-A2-04 once A3
   confirms the shelf boundary.

## Agent 4: Art

1. T-M2-A4-07: review dusk, weather and water colours in the integrated basin, above and below.
2. T-M2-A4-08: depth colour targets for A1's falloff pass.
3. T-M3-A4-03 landmark finishes after placement, then T-M3-A4-02 next-region study.

## Agent 3: Universe

A3 had no session in round 4 and is the main M3 dependency.

1. **T-M2-A3-04:** mystery editor v0 (#49), dev-only, zero bundle weight. M3 needs it.
2. T-M3-A3-01: confirm the shelf boundary in #96 (unblocks A2).
3. T-M3-A3-02: puzzle definitions for A5's framework, IDs agreed with A5.
4. T-M3-A3-03 and T-M3-A3-04: complete the first chain as content with placements for all three
   locations, validator passing. Report counts only; label briefs per D-028.
