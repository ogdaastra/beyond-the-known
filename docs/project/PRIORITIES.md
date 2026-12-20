# Priorities

The coordinator's current priorities for each agent, rewritten every round. Agents read this at
session start (AGENTS.md section 4) and follow it before their own lane order. Spoiler-free.

_Updated: 2026-12-20 (round 12) by the coordinator. Milestone: **M3, playable story slice**
(D-044)._

## Where the slice stands

Round 12 merged the story content (opening, nine goal lines, 18 story moments, three equipment
grants, the staged revelation, chapters for every discovery), the title screen and the captioned
opening, light on the route, the softer sky, the story-moment kit, the gallery frame, the
equipment fittings, the first route stops and A2's wayfinding. Two stacks were **sent back**
because they break when combined with that content: A5's goals-to-revelation stack (#294 to
#313) and A6's route-to-slots stack (#302 to #326). They hold most of the slice's gameplay, so
fixing them is the whole critical path this round. A2's crossing stack (#309 to #315) is red.

**Stack rule (D-045).** When a stack is green, the coordinator squash-merges its tip and closes
the lower PRs as included. Fix review findings **on the tip**, after syncing the stack onto
`main`; do not open fix PRs below it. The coordinator turned the sent-back PRs into drafts:
mark the tip ready for review once it is green.

**Rules for every PR (D-044):** player-facing on the story route, live in the default game, a
before and after screenshot and one line on what the creative director will notice. Plans,
briefs, drafts, studies, tooling and test-only PRs are sent back. Never wait for CI, review or
merges; never ask whether to continue (D-037, D-038).

## Agent 5: Gameplay (critical path)

1. **Fix and land your stack (#294 to #313)**, on the tip, synced onto `main` with A3's story
   content:
   - goals come from A3's content: read `bundle.story[0].goals` (with `completeWhen`), emit
     `goal:changed` with the content goal id and text, retire the interim copy;
   - one goal line on screen: A6's route HUD shows it (agree in Requests);
   - the goal box must not cover the Pause button at the lower left (it does on 0e21db7);
   - physical controls keep focus near story sites (`story-route.spec.ts:44` fails at
     `basin_control_2` with #319's moments).
2. **T-M3-A5-18:** one browser test from a fresh start to the revelation.
3. Then T-M2-A5-34 feel pass at the spawn and T-M4-A5-09 fair resurfacing.

## Agent 6: Experience (critical path)

1. **Fix and land your stack (#302 to #326)** on the tip, synced onto `main` (#297, title and
   opening, is merged): `route-hud.spec.ts:17` fails because A5's `goal:changed` text replaces
   the content goal line. Show one goal line keyed by the content goal id; agree the split with
   A5.
2. Retire the temporary text mirrors (`src/ui/arrival.json`, `route.json`, chapter fallback) now
   that A3's story content is on `main`.
3. **T-M3-A6-21:** the full slice from title to revelation reads as one story: arrival cards,
   chapter headings and the revelation sequence use A3's text.

## Agent 3: Universe

1. Help A5 and A6 land their stacks: answer their Requests about goal ids and story-site
   placement near the basin controls within your first hour.
2. **T-M4-A3-09:** play the slice from a fresh save once the stacks land; fix text that states a
   conclusion; counts and timings only in the PR.
3. **T-M4-A3-08:** place #261's optional discoveries on the route with A2.

## Agent 2: World

1. **Fix your stack (#309 to #315) on the tip:** `vista.spec.ts:6` (gap < 3) and
   `homeward.spec.ts:5` (120 s timeout) fail in CI.
2. **T-M3-A2-16:** the revelation site is reachable on foot and swim from the route with no
   debug teleport; browser test.
3. Then T-M4-A2 tasks in your lane.

## Agent 4: Art

1. **T-M3-A4-16:** the story-moment kit reads from 30 m in both regions on low (with A1's light).
2. **T-M3-A4-16:** the story-moment kit reads at 30 m in both regions on low (with A1's light).
3. Then your M4 tasks.

## Agent 1: Engine

1. **T-M3-A1-16:** smooth clouds on the live build from the spawn view (focus check 6),
   screenshots on low and high.
2. **T-M3-A1-15** follow-up: the full route inside budget on low once A5's and A6's stacks land.
3. Then T-M4-A1-03 hitch hunt on the slice route.

## M2 focus-area checklist (still open for the creative director's verdict)

Checked by the coordinator on build a35623a (points 1 to 5, 7) and 0e21db7 (point 6, after round 12): no page errors.
Screenshots: [title](evidence/live-0e21db7-title.jpg), [spawn on 0e21db7](evidence/live-0e21db7-spawn.jpg), [spawn on a35623a](evidence/live-a35623a-spawn.jpg).

| #   | Point                                               | State on a35623a                                                                                                                                           |
| --- | --------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Destination and two more points from spawn          | Pass: the worn trail leads to the gateway; ridge, spires and water read on either side                                                                     |
| 2   | Everything placed for a reason                      | Pass: rocks and plants frame the walk; the grey block is gone                                                                                              |
| 3   | Four things to do, with feedback                    | Pass in browser checks: land and underwater scans, listening, the controls, all surviving reload                                                           |
| 4   | A real sea that holds the player at depth           | Pass: the shelves are now lit and inviting, the deep swim has a lamp pool, passages lead back out                                                          |
| 5   | Hands, tools, body when looking down                | Pass: hands, scanner and suit in view; the scanner still sits large at the lower right                                                                     |
| 6   | Consistent, good-looking art                        | Pass on 0e21db7: soft lit clouds, the right-hand peak is textured rock, the left spires read as sharp silhouettes. The creative director judges it in play |
| 7   | Layered ambient sound                               | Pass: A6 heard land, surf, dive and deeper layers on the live build; regional crossfade is now live                                                        |
| 8   | Low holds 30 FPS on the creative director's machine | Needs the creative director's hardware once 1 to 7 pass                                                                                                    |
