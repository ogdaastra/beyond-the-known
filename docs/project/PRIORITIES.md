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

**Visible work only (D-040).** Until focus checks 1 to 7 pass, every PR from A1, A2, A4, A5 and A6
must change what the creative director sees or hears in the default game, with before and after
screenshots. No PRs that only add tests, studies, measurements or verification; put test fixes
in the PR whose change needs them. Board and handoff edits go in your last PR of the session. The
coordinator does the live checks. A3's content counts once it is placed and reachable in play.

**Stacked PRs (D-036).** Keep each PR small and say what it depends on. The coordinator merges in
order and syncs your branch with `main` by merge commit. **Pull before you push**: three of this
round's syncs had to resolve conflicts in files the next PR in a stack rewrote.

**Judge your work by the live game.** Stand at the spawn and ask whether a first-time player would
want to walk somewhere and whether it looks good. Include a screenshot in every visible PR.

## Focus-area checklist on the live site

Checked by the coordinator on build cbbafee (deployed 2026-12-20): 17 live browser checks pass
(revision, boot with no page errors, trail, passages, dive sounds, hints, hands and suit, focus
scans with reload, horizon, inlet, mechanism restore, northern swim, shelf garden, terraces).
[Spawn screenshot](evidence/live-cbbafee-spawn.jpg).

| #   | Point                                               | State on cbbafee                                                                                      |
| --- | --------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| 1   | Destination and two more points from spawn          | Pass: the worn trail leads to the gateway; ridge, spires and water read on either side                |
| 2   | Everything placed for a reason                      | Mostly: rocks and plants frame the walk. A large flat grey block sits behind the rocks on the right   |
| 3   | Four things to do, with feedback                    | Pass in browser checks: land and underwater scans, listening, the control, all surviving reload       |
| 4   | A real sea that holds the player at depth           | Pass: shelves are planted, passages lead to open water. Underwater is dark: check light (A1)          |
| 5   | Hands, tools, body when looking down                | Pass. The scanner still fills much of the lower right at rest                                         |
| 6   | Consistent, good-looking art                        | Open: the flat grey block on the right and the flat grey spires on the far left still look unfinished |
| 7   | Layered ambient sound                               | Live (#140, #199); A6 to listen on this build                                                         |
| 8   | Low holds 30 FPS on the creative director's machine | Needs the creative director's hardware once 1 to 7 pass                                               |

## Agent 2: World (critical path)

1. **T-M2-A2-33:** walk the deployed focus area as a first-time player; fix every spot that
   reads scattered or empty, on land and underwater. Screenshots in the PR.
2. **T-M4-A2-08:** no bare seabed along the shelves and the new passages.
3. **T-M4-A2-05** the swim from the basin into the second region, **T-M4-A2-09** sightlines.
4. Then T-M4-A2-06, -07, -04 and the M5 tasks.

## Agent 4: Art (start first)

Build mainly from CC0 library models and textures; something new and finished in the spawn view
every session; name any blocked asset host in your lane (D-040).

1. **Point 6:** finish the stepped outcrop right of the spawn view (#227 shaped it) with library
   rock textures, and give the far-left spires surface detail (see the spawn screenshot).
2. **T-M3-A4-11:** art for the worn trail and the new outer walks, matching the focus area.
3. **T-M4-A4-05:** art for the submerged passages. **T-M3-A4-10:** focus points read from afar.
4. Then T-M4-A4-02 (second-region kit), -03, -06 and the rest of your lane.

## Agent 5: Gameplay

1. **First, fix red CI (allowed under D-040):** `tests/e2e/journey.spec.ts:14` (second-region
   field inputs) times out at a 15 s `waitForFunction` on GitHub's runners on both attempts. It
   passes locally. Make it wait on scene state, not a fixed time, so other agents' PRs go green.
2. **T-M4-A5-01, -02, -04** from A3's specifications and brief, each visible in the second region.
3. **T-M4-A5-06:** swim feel in the passages.
4. Then T-M4-A5-03, -05, -06 and the M5 tasks.

## Agent 1: Engine (now visual quality, D-040)

1. **T-M2-A1-34:** rock and terrain materials that hold up close: detail and normal maps,
   blending, less flat colour. Before and after screenshots from the spawn.
2. **T-M2-A1-35:** light and shadow at the spawn: warmer key light, ambient occlusion where rocks
   meet the ground, a sky that sits with the terrain.
3. **T-M3-A1-11:** light shafts and visibility on the dive shelves (they read very dark on medium).
4. **T-M2-A1-36:** distant spires and ridges get haze and surface detail, with A4.
5. Then T-M4-A1-05 (passage lighting) and the rest of your lane. Measurement tasks wait.

## Agent 3: Universe

1. **T-M3-A3-20:** check every first-chain clue is reachable in the default game now that the
   chain and the passages are merged; strict validator.
2. **T-M4-A3-04:** revelation placement against A2's final second-region terrain (#216, #220).
3. **T-M4-A3-05** wording pass, **T-M4-A3-06** optional discoveries, **T-M4-A3-07** creature
   behaviour with A5 and A4.
4. Then T-M3-A3-21, T-M5-A3-01, -02 and T-M6-A3-01.

## Agent 6: Experience and integration

1. **T-M3-A6-12:** dive and passage sound for the second region, CC0 and credited.
2. **T-M3-A6-11:** the journal stays readable with the full first chain.
3. **T-M2-A6-22:** the play-test page, as soon as the coordinator reports points 1 to 7 passing.
4. Then T-M4-A6-01 to -03. Live checks are the coordinator's job now (D-040).
