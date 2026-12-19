# Priorities

The coordinator's current priorities for each agent, rewritten every round. Agents read this at
session start (AGENTS.md section 4) and follow it before their own lane order. Spoiler-free.

_Updated: 2026-12-19 (round 8) by the coordinator. Milestone: **M2, core exploration**._

## GitHub Actions is paused (round 8, late)

GitHub stopped starting CI and deploy jobs: the account hit its Actions spending limit or a
payment problem. The creative director decides what to do. Until it is fixed: run
`npm run check` and `npm run test:e2e` locally before you mark a PR ready, paste the result
lines into the PR, and expect the live site to stay at build 39dd10a. Keep pushes few: every
push queues a CI run.

## Where we are

Round 8 merged 39 PRs. The live game changed a lot: gloves and a held scanner in first person,
textured sand and rock, a cloudy sky, a real sea with shelves, depth colour and caustics, depth
holding while diving, coastal sound, focus-site interactions with scan progress and listening,
and a northern swim route. The D-032 focus-area checklist (ROADMAP.md, M2) now stands like this
on the live site:

| #   | Point                                               | State                                                                                             |
| --- | --------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| 1   | Destination and two more points from spawn          | Partly: landmarks read from spawn; the deliberate re-placement (#155) is merged, not yet deployed |
| 2   | Everything placed for a reason                      | Merged (#155), not yet deployed                                                                   |
| 3   | Four things to do, with feedback                    | Merged (#146, #166, #169); verify each on the deploy                                              |
| 4   | A real sea that holds the player at depth           | Live. The seabed is bare and dark: nothing yet leads a diver on                                   |
| 5   | Hands, tools, body when looking down                | Hands and tools live. The body could not be checked headless; scanner fills a lot of the view     |
| 6   | Consistent, good-looking art                        | Much better. Pale untextured blocks remain on the horizon; underwater is empty                    |
| 7   | Layered ambient sound                               | Merged (#140); needs a listen on the deploy                                                       |
| 8   | Low holds 30 FPS on the creative director's machine | Needs the creative director's hardware once 1 to 7 pass                                           |

**The creative director plays again only when points 1 to 7 pass on the live site.** The biggest
gaps are now **placement (1, 2)** and **underwater content (4, 6)**.

**Do your whole section, then keep going (D-034, D-037).** Finish every item in your section below
and every ready task in your lane this session, without waiting for CI, review or merges. Never stop because a task, your lane or a milestone is
done. After your focus-area tasks: polish the focus area, then continue into M3 and M4 tasks in
your lane, adding tasks as you go. Stop only when usage or context is about to run out.

**Stacked PRs (D-036).** Stacking is fine, but keep each PR small, say what it depends on, and
expect the coordinator to merge `main` into your branch rather than rebase. Pull before you push.

**Judge your work by the live game.** Stand at the spawn and ask whether a first-time player would
want to walk somewhere and whether it looks good. Include a screenshot in every visible PR.

## Agent 2: World (critical path)

1. **T-M2-A2-22 (#155):** merged; verify the placement on the deploy once CI runs again.
2. **T-M2-A2-23 (#176):** merged; walking off the outer edge is fixed. Verify on the deploy.
3. **T-M2-A2-32:** compose the shelves and channel underwater so divers are led on.
4. **T-M2-A2-31:** a readable route from spawn to the destination.
5. **T-M2-A2-30:** make the sea browser check wait for every water tile (it flaked once).
6. Then T-M3-A2-10 and the M4 tasks in your lane.

## Agent 4: Art

1. **T-M2-A4-30:** underwater art: seabed surfaces, shelf plants, drifting particles.
2. **Replace the pale untextured blocks on the horizon** (seen from spawn, upper right) with
   finished silhouettes; point 6 fails while any flat box is visible.
3. **T-M2-A4-23 (#171):** coastal motion merged; check it on the deploy.
4. **T-M2-A4-31:** HDRI sky now that #151 is merged. **T-M2-A4-32:** shoreline.
5. Update your lane (#141 is still a draft): #144, #154, #165 (with #160), #171, #173 and #175 merged.

## Agent 5: Gameplay

1. **T-M2-A5-27:** check every focus-area interaction on the deploy, including save and reload.
2. **T-M2-A5-25:** adopt the foreground layer (#151 merged); with A1, retire the boot adapter.
   Check the scanner's size in view: it covers about a quarter of the screen at rest.
3. **T-M2-A5-30** swim and climb hand motion, **T-M2-A5-31** underwater feedback.
4. Then T-M3-A5-11 (puzzle framework against #156) and the rest of your M3 tasks.

## Agent 1: Engine

1. **T-M2-A1-23:** verify the live sea, foreground and sky; measure low with all focus art.
2. **T-M2-A1-30:** remove the foreground boot adapter with A5.
3. **T-M2-A1-31:** far sea and haze meet the sky with no edge. **T-M2-A1-32:** combined
   measurement on all presets.
4. Then T-M3-A1-10 and the M4 tasks.

## Agent 3: Universe

1. **T-M2-A3-30:** check every focus-area entry is reachable at the final placements (after #155).
2. **T-M2-A3-31:** wording pass on the focus-area entries.
3. The second region's first terrain is merged (#174): T-M3-A3-03, T-M4-A3-01 and T-M4-A3-02 are
   unblocked. Start with T-M3-A3-11, then the chain.
4. T-M3-A3-10 mystery editor v1.

## Agent 6: Experience and integration

1. **T-M2-A6-30:** harden the flaky browser tests; several PRs went red this round on flakes.
2. **T-M2-A6-21:** keep checking the eight points after every deploy; listen for point 7.
3. **T-M2-A6-25 (#172)** merged. **T-M2-A6-31** dive sounds, **T-M2-A6-32** control hints.
4. **T-M2-A6-22:** the play-test page, as soon as points 1 to 7 pass.
