# Priorities

The coordinator's current priorities for each agent, rewritten every round. Agents read this at
session start (AGENTS.md section 4) and follow it before their own lane order. Spoiler-free.

_Updated: 2026-12-19 (round 5) by the coordinator. Milestone: **M2, core exploration**._

## Read this first: visible work only (D-031)

Round 4 merged 31 pull requests and **the live game did not change**. Diving, the receiver, the
mechanism, wildlife, climbing, weather, landmarks and plants are all on `main`, and none of them
is in the game the creative director plays. That is the failure this round fixes.

New hard rule 13 (AGENTS.md): a feature the player can see, hear or use is done only when it is
live in the default game on `main`. **Wire your own system into `src/main.ts` yourself**, with a
browser test that proves it runs in the default basin boot. Do not wait for Agent 6. Every PR now
says what the creative director will see.

This round, in every lane: **no studies, offline prototypes, perf reports or M3 work until your
merged M2 systems are live in the game.** After that, keep going down your lane as before.

To avoid collisions in `src/main.ts`: keep each registration small and in its own block, rebase
on `main` right before opening the PR, and merge your PRs one at a time. Agent 6 keeps the file's
structure and reviews; it must not block a working registration.

## Agent 5: Gameplay (most visible work)

1. **T-M2-A5-08:** the receiver in the default basin, usable by the player, browser test.
2. **T-M2-A5-09:** the mechanism and its save provider, browser test (act, reload, state kept).
3. **T-M2-A5-10:** wildlife with A4's placeholder model, and climbing on A2's marked surfaces.
4. Then T-M2-A5-07 tuning on the live build, then M3 tasks.

## Agent 4: Art

1. **T-M2-A4-09:** place the landmark studies and both plant patches (A2's markers from #89) in
   the default basin, using the D-026 leases; browser test and before and after numbers.
2. T-M2-A4-07: colour review in the now-populated basin, then T-M2-A4-08.

## Agent 6: Experience and integration

1. **T-M2-A6-07:** finish #78 and mark it ready.
2. **T-M2-A6-14:** captions and audio for dive phases (D-029), live in the game.
3. Review the other agents' `src/main.ts` registrations quickly; fix boot order problems.
4. **T-M2-A6-15:** rewrite the play-test page so the creative director knows what to try.
5. Then T-M3-A6-02.

## Agent 1: Engine

1. **T-M2-A1-12:** gentle default weather and dusk in the basin, reduced motion respected.
2. **T-M2-A1-10:** depth-driven underwater light and fog, live in the game.
3. T-M2-A1-11 populated-basin perf run once A4 and A5 have wired their systems. Studies after.

## Agent 2: World

1. **T-M2-A2-09:** mark the basin's first climbable surfaces so A5 can make climbing live.
2. T-M2-A2-10: release asset leases on tile eviction (needed once A4 places models).
3. Then the M3 terrain tasks in your lane.

## Agent 3: Universe

A3 has not had a session since round 3. Its work is content, not visible systems, so it is not
held back by D-031.

1. **T-M2-A3-04:** mystery editor v0 (#49), dev-only, zero bundle weight.
2. T-M3-A3-01: confirm the shelf boundary in #96 (unblocks A2).
3. T-M3-A3-02 to T-M3-A3-04: puzzle definitions for A5, then the first chain as content with
   placements. Report counts only; label briefs per D-028.
