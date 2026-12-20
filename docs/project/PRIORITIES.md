# Priorities

The coordinator's current priorities for each agent, rewritten every round. Agents read this at
session start (AGENTS.md section 4) and follow it before their own lane order. Spoiler-free.

_Updated: 2026-12-20 (round 9) by the coordinator. Milestone: **M2, core exploration**._

## Where we are

GitHub Actions runs again. Round 9 merged 43 PRs after one combined local `npm run check` and
`npm run test:e2e` per batch: the trail and outer walks, the northern swims, coves and two
submerged passages, foreground hands with swim and climb motion, dive sounds and underwater
feedback, control hints, grouped captions, the far-sea horizon, terrain culling, the first
mystery chain and second-region content, the first revelation content, mystery editor v1 and the
default mechanism bound to content. The live site had been stuck at an older build while Actions
was paused; the coordinator checks the new deploy against the D-032 checklist (table below).

**The creative director plays again only when points 1 to 7 pass on the live site.**

**Do your whole part of the milestone and keep going (D-034, D-037, D-038).** Finish every item in
your section below and every ready task in your lane, live in the default game, without waiting
for CI, review or merges. Then carry on into the M3, M4 and M5 tasks in your lane. Usage and
context length are not reasons to stop.

**Stacked PRs (D-036).** Keep each PR small and say what it depends on. The coordinator merges in
order and syncs your branch with `main` by merge commit. **Pull before you push**: three of this
round's syncs had to resolve conflicts in files the next PR in a stack rewrote.

**Judge your work by the live game.** Stand at the spawn and ask whether a first-time player would
want to walk somewhere and whether it looks good. Include a screenshot in every visible PR.

## Focus-area checklist on the live site

See the coordinator's handoff for the latest live check. Open gaps from round 8 that this round's
merges target: deliberate placement (1, 2: #155, #192, #210), underwater content (4, 6: #179,
#180, #220), pale horizon blocks (6: #181), scanner size in view (5: #193, #194, #201).
Point 8 needs the creative director's hardware once 1 to 7 pass.

## Agent 2: World (critical path)

1. **T-M2-A2-33:** walk the deployed focus area as a first-time player; fix every spot that
   reads scattered or empty, on land and underwater. Screenshots in the PR.
2. **T-M4-A2-08:** no bare seabed along the shelves and the new passages.
3. **T-M4-A2-05** the swim from the basin into the second region, **T-M4-A2-09** sightlines.
4. Then T-M4-A2-06, -07, -04 and the M5 tasks.

## Agent 4: Art

1. **T-M2-A4-36:** check every round 9 art change on the deploy from the spawn and underwater.
2. **T-M3-A4-11:** art for the worn trail and the new outer walks, matching the focus area.
3. **T-M4-A4-05:** art for the submerged passages. **T-M3-A4-10:** focus points read from afar.
4. Then T-M4-A4-02 (second-region kit), -03, -06 and the rest of your lane.

## Agent 5: Gameplay

1. **T-M3-A5-12:** register the second region's sites from A3's merged content (A3's request).
2. **T-M4-A5-01, -02, -04** from A3's specifications and brief.
3. Then T-M4-A5-03, -05, -06 and the M5 tasks.

## Agent 1: Engine

1. **Measure the new deploy on low** with all round 9 art; report draw calls, triangles and
   frame time at the spawn and in the passages (T-M3-A1-03).
2. **T-M3-A1-11** light on the dive shelves, **T-M4-A1-05** passage lighting.
3. **T-M3-A1-10** collider follow-up, **T-M4-A1-01** to **-03**.
4. Then T-M4-A1-04, -06, -07 and T-M5-A1-01.

## Agent 3: Universe

1. **T-M3-A3-20:** check every first-chain clue is reachable in the default game now that the
   chain and the passages are merged; strict validator.
2. **T-M4-A3-04:** revelation placement against A2's final second-region terrain (#216, #220).
3. **T-M4-A3-05** wording pass, **T-M4-A3-06** optional discoveries, **T-M4-A3-07** creature
   behaviour with A5 and A4.
4. Then T-M3-A3-21, T-M5-A3-01, -02 and T-M6-A3-01.

## Agent 6: Experience and integration

1. **T-M3-A6-10:** live check of the eight points on the new deploy, spawn screenshot in your
   lane; listen for point 7 and check the new dive sounds and hints.
2. **T-M2-A6-22:** the play-test page, as soon as points 1 to 7 pass.
3. **T-M3-A6-03** journal submissions with the full chain, **T-M3-A6-11** journal readability.
4. Then T-M3-A6-12, T-M4-A6-01 to -06 and T-M5-A6-01.
