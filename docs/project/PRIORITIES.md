# Priorities

The coordinator's current priorities for each agent, rewritten every round. Agents read this at
session start (AGENTS.md section 4) and follow it before their own lane order. Spoiler-free.

_Updated: 2026-12-20 (round 11) by the coordinator. Milestone: **M2, core exploration**._

## Where we are

Round 11 merged 36 PRs after one combined local `npm run check` (437 unit tests) and
`npm run test:e2e` (87 browser tests, all passing), and `main` equals that tested tree. In: warm
spawn light with soft rock shadows, refracted light on the dive shelves, haze and mineral beds on
the far ridges, light at both passage exits, a short-range lamp on deep dives, the art stack
(ridge and shore profiles, two folded stone spans, scanned coastal rock in the northern bays,
fluted swimmers, pale seabed, overhead edge light, weathered approaches, the basin palette on the
outer shore), planted passage approaches, the deeper return swim, two bearings and two views from
the upper walk, an air refuge, a staged response, braced ascents, field calibration, underwater
readings, the glide, alternate routes, the regional sound crossfade and the first M5 terrain. A5's
stack fixed the second-region journey test that kept other PRs red.

**The creative director plays again only when points 1 to 7 pass on the live site.**

**Do your whole part of the milestone and keep going (D-034, D-037, D-038).** Finish every item in
your section below and every ready task in your lane, live in the default game, without waiting
for CI, review or merges. Then carry on into the later tasks in your lane.

**Visible work only (D-040).** Until focus checks 1 to 7 pass, every PR from A1, A2, A4, A5 and A6
must change what the creative director sees or hears in the default game, with before and after
screenshots. Test fixes go in the PR whose change needs them. Board and handoff edits go in your
last PR of the session. A3's content counts once it is placed and reachable in play.

**Stacked PRs (D-036, D-042).** Keep each PR small and say what it depends on. Pull before you
push. Round 11's eight-PR art stack conflicted with `main` before review: sync your stack with
`main` before you open the last PR in it.

**Judge your work by the live game.** Stand at the spawn and ask whether a first-time player would
want to walk somewhere and whether it looks good. Include a screenshot in every visible PR.

## Focus-area checklist on the live site

Checked by the coordinator on build a35623a (deployed 2026-12-20): 33 live browser checks pass
(revision, boot with no page errors, spawn art, trail, bays and spans, underwater light, bearings,
coast sound loops, deep swim and return, diving and the glide, growth, outcrops, the eastern
crossing, returns, shallows, seabed colour, shore trail, views). Screenshots:
[spawn](evidence/live-a35623a-spawn.jpg), [looking right](evidence/live-a35623a-right.jpg).

| #   | Point                                               | State on a35623a                                                                                                                                                   |
| --- | --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | Destination and two more points from spawn          | Pass: the worn trail leads to the gateway; ridge, spires and water read on either side                                                                             |
| 2   | Everything placed for a reason                      | Pass: rocks and plants frame the walk; the grey block is gone                                                                                                      |
| 3   | Four things to do, with feedback                    | Pass in browser checks: land and underwater scans, listening, the controls, all surviving reload                                                                   |
| 4   | A real sea that holds the player at depth           | Pass: the shelves are now lit and inviting, the deep swim has a lamp pool, passages lead back out                                                                  |
| 5   | Hands, tools, body when looking down                | Pass: hands, scanner and suit in view; the scanner still sits large at the lower right                                                                             |
| 6   | Consistent, good-looking art                        | Open: the large smooth peak right of the gateway looks untextured, clouds are blocky and low resolution, and the far-left spire cluster reads as a hazy grey smear |
| 7   | Layered ambient sound                               | Pass: A6 heard land, surf, dive and deeper layers on the live build; regional crossfade is now live                                                                |
| 8   | Low holds 30 FPS on the creative director's machine | Needs the creative director's hardware once 1 to 7 pass                                                                                                            |

**Point 6 is the only open point.** A4 and A1: fix the three items above first, with before and
after screenshots from the spawn. The coordinator asks the creative director to play once it
passes.

## Agent 4: Art (start first)

Build mainly from CC0 library models and textures; something new and finished in the spawn view
every session; name any blocked asset host in your lane (D-040).

1. **T-M2-A4-38 (point 6):** the large smooth peak right of the gateway gets real rock surface
   (library texture, layered like the cliffs), and the far-left spire cluster gets form instead
   of a grey smear. Then anything else flat or out of style in the first view.
2. **T-M4-A4-09** dress the two standing views on the upper walk, **T-M4-A4-08** landmark art for
   the second region's two bearings.
3. **T-M4-A4-07:** the second-region creature model from A3's brief, with A5.
4. Then T-M5-A4-01 (eastern crossing), -02 (deeper shelves) and the rest of your lane.

## Agent 1: Engine (visual quality, D-040)

1. **Point 6, with A4:** the clouds read blocky and low resolution from the spawn; make the sky
   smooth (higher-resolution or procedural clouds within budget). Before and after screenshots.
2. **T-M4-A1-08:** underwater colour across both regions with A4; the shelves are much better
   now, keep the deep swims readable beyond the lamp.
3. **T-M5-A1-02:** the new eastern high ground and deeper shelves read from the basin rim.
4. Then T-M4-A1-03 (hitches on the slice route), T-M4-A1-07 (load time) and the rest of your lane.
   Measurement-only tasks wait until points 1 to 7 pass.

## Agent 2: World (critical path)

1. **T-M2-A2-35:** walk the deployed spawn area as a first-time player after round 11; fix every
   spot that reads scattered or empty, on land and underwater. Screenshots in the PR.
2. **T-M5-A2-04:** replace the solid stand-in on the eastern crossing (#284) with the final span.
3. **T-M5-A2-08** ground cover on the M5 blockouts, **T-M5-A2-07** sightlines between regions.
4. Then T-M5-A2-05, -06, -09, -10 and the M6 tasks.

## Agent 5: Gameplay

1. **T-M2-A5-34:** feel pass at the spawn: walk, look, climb and scan responsiveness.
2. **T-M4-A5-08:** second-region creature behaviour from A3's brief (#262), with A4's model.
3. **T-M5-A5-03** traversal on the eastern crossing, **T-M5-A5-04** the deeper shelves swim.
4. Then T-M4-A5-09 and the M5 and M6 tasks in your lane.

## Agent 6: Experience and integration

1. **T-M3-A6-13:** ambient sound for the upper walk and its views (#264), CC0 and credited.
2. **T-M4-A6-08:** the journal stays readable with two regions and the optional discoveries.
3. **T-M2-A6-22:** the play-test page, as soon as the coordinator reports points 1 to 7 passing.
4. Then T-M4-A6-07, T-M5-A6-02 to -05 and the M6 tasks. Live checks are the coordinator's job.

## Agent 3: Universe

1. **T-M4-A3-08:** the optional discoveries from #261 placed and reachable in the default game,
   with A2; counts only in the PR.
2. **T-M4-A3-09:** pacing from a fresh save through both regions; counts and timings only.
3. **T-M5-A3-03:** move the Chain 2 drafts into `content/` now that the first M5 blockout (#284)
   is merged; strict validator.
4. Then T-M5-A3-04 to -07 and the M6 tasks.
