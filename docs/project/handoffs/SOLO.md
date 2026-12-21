# Solo handoff for all six lanes

_Last updated 2026-12-21 on `solo/T-M3-A6-24-compact-goals`._

## State in one paragraph

#349 is live, including the work from closed #346–#348. Public 0cd6467 matched the final #349 file tree. The unchanged journey and five separate HUD, story-route and dive-audio tests passed there. #351 subsequently landed and a fresh game on public 7c218b6 reached one goal in 12.2 seconds with no page errors. #352 passed twelve jobs and Vercel on 89e1508. Its squash on main 870b79e has the same tree. The fresh public 870b79e journey passed in 5.5 minutes on Low, 15 distinct displays, 82 draws and 167,791 triangles at peak, zero page errors, two audio layers, staged light and saved resume.

## Done this session

- Audited #346–#349 by head and attempt. #346 recovered one failed browser job. #348’s final documentation revision failed one job. The integrated #349 head passed all twelve on its first attempt plus Vercel. Kept #315 and #336.
- Installed cleanly and passed `npm run check` on 0cd6467. A fresh start reached one goal within 17 seconds. The unchanged live route took 5.9 minutes on Low and reached 15 displays, two connections, three upgrades and a saved resume. Peak samples were 81 draws and 163,395 triangles with zero page errors. These are scripted results.
- Reviewed all 55 individual publisher images and 95 catalogue images, for study only. No outside assets added.
- T-M2-A5-34 in #351 gives the scanner a ready pose and a steady working grip. Both public and local walks reached both landings through normal controls. CI and Vercel passed on eac2933. Verified the 7c218b6 squash tree.
- T-M2-A2-35 in #352 groups 22 plants by the starting track and uphill turn. Matched views held at 55 draws. The production journey on 9108254 passed in 5.8 minutes with 15 displays, 82 draws and 167,791 triangles at peak, and no page errors. The tree after integrating the #351 squash was identical at 89e1508.
- T-M4-A1-03 in #353 trims long stonework, filters streamed seabed instances and skips tiny distant Low decorations. Submission counts fell at four sampled views. Near the dive the median dropped from 83 to 67 ms and triangles fell from 64,854 to 49,632. Two land p95 samples rose. The profiling walk used the established waypoints after an attempted shortcut stalled. No changes to the acceptance route.
- T-M3-A6-24 in #354 fixes the previous short-window overflow. At 320 × 180 with 150% selected, 22 of 24 questions clipped. All now fit both while moving and beside the open page. Both reader tests passed. The most recent `npm run check` passed with 468 tests and one skip, at 4.34 MB initial gzip.

## In progress (exactly where I stopped)

The director explicitly requested an immediate stop and a whole-game continuation prompt. Development stopped at that request. All four features are pushed. There is no unfinished local feature or draft. Two ready-for-review PRs remain open in order. Neither should be merged until its own checks pass.

1. #353 `solo/T-M4-A1-03-route-pacing` at `cf2b77c` targets main. It matches the tree of `cb48e68` after the verified #352 squash. Run 50894504921 was still active with browser shard 8/12 failed on attempt 1, job 157099117389. No manual retry issued.
2. #354 `solo/T-M3-A6-24-compact-goals` targets #353. The game commit is `d8614ce` plus this handoff. Check its new exact head after the push. The run on d8614ce cannot certify the handoff head. After #353 lands, verify its squash, integrate the ancestry, retarget and require fresh checks.

First fetch main and solo branches. Check #353 by head and attempt, then retry the failed browser job once if still eligible. Follow the continuation through M8. No further merges or new browser runs were started after the stop request.

## Blocked / waiting on

- M3 point 7 needs an independent blind run for duration and understanding. A script verified saving and resuming. Point 8 requires the creative director's laptop. Software WebGL cannot sign off D-018.

## Decisions I made (and proposals opened)

- Preserved the existing focus, scan time, movement, collision and save behaviour. Checked off-grid roots against the baked triangles and the shipped tile. Applied draw reductions only to scenery. No contracts, stable IDs or content changed. No proposals opened.

## Known problems

- The HUD clamps long frame intervals to 250 ms. The route comparison also sampled wall-clock frame intervals. Do not treat these as hardware measurements.
- Prior compact-layout evidence covers 320 × 180 at 100% and 640 × 360 at 150%. In the smallest view the goal font is capped at about 15 px. The reading panel keeps the full user scale.

## Continuation prompt

```text
You are the solo developer of "Beyond the Known", a first-person
browser exploration game on one alien planet, in the GitHub
repository ogdaastra/beyond-the-known. I am the creative director.

Six AI agents normally split this work. In this session you do
all six roles yourself (engine, world, universe, art, gameplay,
experience) and merge your own work. No subagents, forks or
parallel workers.

Use GitHub as the source of truth. Preserve local work and newer changes.
Fetch main and the solo branches before working.

git fetch origin '+refs/heads/main:refs/remotes/origin/main' '+refs/heads/solo/*:refs/remotes/origin/solo/*'

YOUR MANDATE FROM THE CREATIVE DIRECTOR

Finish the whole of Beyond the Known through M8 and a verified public release. Implement every approved part of the game. The playable slice is an intermediate milestone. You own implementation, integration, testing, review, merges, deployment checks, and the next handoff. Work as one developer across all six roles. No delegation, agents, forks, parallel workers, paid services or external messages. One local browser worker at a time. Work on the existing repository and Vercel site. Keep the director blind. Never ask the director whether to continue.

The director asked for the previous session to stop and produce this prompt. That was a stop for that session, not a cancellation of the game. Resume autonomously now. Treat the repository as the living specification. Existing creative decisions, human approval gates, and spoiler rules still apply. Do not mark anything finished on the strength of a plan, an isolated module, a screenshot, a passing unit test, or an unverified deployment. Finish every independent task you can while a real dependency is blocked.

FIRST ACTIONS AND EXACT RESUME STATE

Use the fetch command above. Inspect git status, remotes, worktrees and branches. Do not overwrite someone else's work, start another checkout for parallel work or run two developer sessions on these branches. Read docs/project/handoffs/SOLO.md first at the newest relevant tip of solo/T-M3-A6-24-compact-goals or main if landed. Then check GitHub by exact head across all PR states. Live evidence and branch state below are a snapshot, not permission to ignore newer commits.

Start from verified history, not a stale checkout. Main 0cd6467
included #349 and matched its final tree. On that live build a
fresh game reached one goal in 16.9 seconds with no page errors.
The unchanged live journey passed in 5.9 minutes with 15 distinct
moments, 81 draws and 163395 triangles at peak on Low, two
connections, three upgrades and a saved resume. Five targeted
live tests passed separately. No claim on blind timing or laptop FPS.

#351 solo/T-M2-A5-34-spawn-response at eac2933 passed 12/12 and
Vercel and was squashed into 7c218b6. Trees match. Live fresh start
confirmed 7c218b6. #352 solo/T-M2-A2-35-spawn-banks at 89e1508
includes that squash and has the same tree as 9108254. The local
unchanged journey passed on 9108254 in 5.8 minutes with 15 distinct
moments, peak 82 draws and 167791 triangles, no page errors.
#352 passed all 12 jobs and Vercel on the retargeted head and landed
in 870b79e. Trees match. Public 870b79e was confirmed in Chromium.
#353 solo/T-M4-A1-03-route-pacing started at cb48e68 and incorporated
the verified #352 squash at cf2b77c, preserving the full file tree.
Four Low samples submitted fewer triangles. At the dive 64854 fell
to 49632. Two land p95 samples rose. Laptop budgets remain open.
#354 solo/T-M3-A6-24-compact-goals started at d8614ce on top of
#353. At 320 x 180 with 150% text 22 of 24 goal variants clipped.
All 24 now fit during travel and reading. The compact goal font
is capped at about 15 px there. Both focused reader tests passed.
All four features passed npm run check locally. The most recent local check
had 468 passing tests and one skipped. No local feature work was left unfinished.
On 870b79e the unchanged public journey passed in 5.5 minutes,
15 distinct moments, peak 82 draws and 167791 triangles on Low,
zero page errors, two scheduled audio layers and staged light
observed, with Continue verified. This is not blind evidence.
#353 is open against main at cf2b77c. #354 follows #353 and
includes the final handoff commit after d8614ce. Check the exact
current heads before acting. Neither is a draft. No auto-merge.
Verify fresh checks on #354 after integrating the #353 squash.

Start with #353 before #354. On cf2b77c, run 50894504921 attempt 1 had a failure in the browser step of shard 8/12, job 157099117389. No manual retry was issued in the prior session. Inspect the current run, all prior attempts and logs on GitHub. If the same browser job is still failed, the run is complete and there has been no manual retry, rerun that failed browser job once. Never rerun blindly or retry it twice. If it remains red, isolate the failing spec with one worker, distinguish a regression from infrastructure, fix the actual cause without weakening the test, push and require fresh green CI. Do not merge red. A past green child or Vercel alone never clears its parent.

For each open PR check its exact full head, base, diff, draft flag, requested changes, mergeability, status, all 12 jobs and Vercel. Require checks on that revision. Squash your own ready green work only, pinning the expected head. Fetch main and compare the squash tree to the full reviewed head. Verify both old preserved ancestors. For a child, confirm it descends from that exact parent and the main tree has been reconciled. Merge verified squash ancestry into the child without losing newer work, retarget to main, and push the reconciliation so CI runs against the right base. Compare the new child tree to the child before reconciliation. Investigate unexpected differences. Never use a blanket conflict override on divergent work. Preserve any newer main changes. If an approval review prevents a protected action, do not circumvent it. State which PR, exact action and reason remain. Never set auto-merge.

1. BUILD A COMPLETE PICTURE, THEN SHIP

Read AGENTS.md and follow its session checklist. Read docs/design/DESIGN_PILLARS.md, GAME_DESIGN.md, ART_DIRECTION.md and REFERENCES.md. Read docs/project/PRIORITIES.md, ROADMAP.md in full, DECISIONS.md including D-018, D-019, D-031 through D-034, D-044, D-045 and D-048, all six lanes and requests in TASK_BOARD.md, all role briefs in docs/project/agents, each individual handoff, relevant proposals and launch instructions. Read docs/technical/ARCHITECTURE.md, INTERFACES.md and PERFORMANCE.md, the applicable world surveys, tools, content schemas and credits. You are authorized to read the private lore and approved spoiler zones. Keep their contents inside those zones. When an older brief disagrees with a landed feature or later decision, verify the discrepancy in code, tests and Git history. Preserve all completed work.

Run npm ci && npm run check. Read the scripts in package.json before invoking them. Check the deployed status version in a fresh headless Chromium context. Verify the active branch before every build and rebuild before using any preview. A previous preview may leave a stale Vite lock. Check its PID, process state and port before moving only a confirmed stale lock from your own test. Preserve user processes.

Build a private working checklist from every roadmap item M0–M8, every open board item and request in each lane, acceptance checklists, accepted decisions and unresolved in-game placeholders. For each item identify the live entry point, player action, remaining gap, dependencies and proof of completion. Audit entries marked done against the actual release. Track real gaps on the board without spoilers. Do not make a planning PR. Start the highest-priority unblocked player-facing change in the same session. Complete each item all the way through the default game, CI and deployment. Recheck for missed items at every milestone. Do not make an endless backlog of unrelated features.

For visual work study each relevant image in docs/design/references/GAME_DESIGN_LIBRARY.md individually. Record a short observation per image. Use publisher pages if a direct link is blocked. Compare every place being built or restyled with two game frames and two photographs in the credited catalogue. Name the four in that PR, with a sentence on what informed the work. Apply principles only, never copy or trace. Keep reference files out of Git and the build. This project uses original authored art and audio or verified CC0 with provenance and credit in assets/CREDITS.md. No generated media from AI tools.

2. COMPLETE ALL MILESTONES IN DEPENDENCY ORDER

M0–M2. Preserve the technical foundation and close remaining gaps.
- Confirm clean install, strict type safety, module boundaries, content validation, asset checks, bundle limits, working title and loading states, WebGL 2 startup, supported browsers, settings and safe recovery from a failed load. Check that the default game is the real world, with no debug flag required.
- Walk every accessible route in both directions. Check grounded movement, running, crouching and standing clearance, jumping, slopes, ledge approaches, climbing, collisions, swim entry, diving, safe ascent, currents, depth cues and recovery. Test both fast and slow input, pointer lock loss and recovery, pause, resume and reduced motion. Fix softlocks, gaps, invisible walls, unintended clipping, stranded saves and confusing exits. Revisit all focus checks and unresolved creative-director feedback.
- Check interactions, scanner, receiver, journal and equipment in real play. Use occlusion and actual range. No action may require a particular theory or journal flag to make a physical mechanism work. A player who already knows the solution can use it. Retain alternative discovery orders and meaningful use of upgrades. Keep stable IDs and earlier saves.

M3. Reverify all eight numbered acceptance points on the matching live release.
- Within a minute a fresh player can start, see the opening and understand why to explore. Keep exactly one current direction legible as the player moves, reads, dives, pauses and resumes. Update it without supplying conclusions. Test 320 × 180 and 640 × 360 at 100% and 150%, plus normal desktop and resized windows. Check long follow-ups, controls, captions, gear, and air readouts together.
- Deliver at least 15 distinct world moments across the first two regions, each with its own art and meaningful sound. Verify the complete first chain of 15–25 meaningful discoveries across three locations. Verify the discovery engine, evidence graph and editor, manual journal connections, insight annotations, physical consequences and alternate order. Test meaningful equipment reach, the staged light, sound and world change, its single firing, persistence and return route.
- Verify automatic and manual saving, Continue, reload, imports and exports. Obtain independent evidence for the 30–45 minute blind first journey, comprehension and the creative director's laptop budgets. A familiar developer or a script cannot provide that human evidence. Keep the distinction visible in every status. Do not invent a playtest or verdict.

M4. Prove the vertical slice before extending the world.
- Cover all pending M4 and earlier tasks in all six lanes, including the two-region streaming seams and colliders, authored slopes and reverse crossings, low/medium/high costs, loading, memory, 20-minute resource soak, and the approved creature behaviour and art. Check T-M4-A1-02, A1-04, A1-06, A1-07, T-M3-A1-03, T-M3-A1-10 and T-M4-A5-08 against the current board. Ensure the new frame work actually helps on hardware. Revisit the two slower land p95 measurements with repeat samples, independent of concurrent builds. Keep the startup, frame, memory and download budgets in PERFORMANCE.md.
- Finish both starting environments as lived-in places. Review paths from the player's eye, near detail, readable landmarks, silhouettes at range, water visibility, useful light, contact with terrain, plants, moving wildlife, ambience, music, meaningful captions, return paths, safe resurfacing and all accessible controls. Remove rough seams and gameplay blockers. Verify a polished 30–60-minute experience. Honour the M4 gate. If the slice is not compelling, revise it before expanding. Do all authorized work that is independent of outstanding blind feedback. Existing prototypes are not a verdict.

M5. After the gate, connect every planned region on this one planet.
- Follow the exact working names, geography and constraints in the private design and world briefs. Complete all four expansion regions, preserving existing blockouts, surveys, permanent identifiers and original two regions. No disconnected scenes. Make the hand-authored landscape stream continuously with correct heights, far views, sightlines to neighbouring places, collision, underwater passages, alternate entrances, shortcuts, hazards, recovery and viable return trips.
- For each region, implement the traversal from an existing reachable point, then distinctive architecture, vegetation, wildlife, atmosphere and environmental audio. Place approved evidence using measured walkable or swimmable positions. Validate at eye height, verify visibility and focus from legitimate approaches, and test exits after reload. Integrate physical and narrative connections between regions. Complete every approved chain, cross-region pattern, mechanism, equipment and alternate path in the board, briefs and graph. Move private drafts to live content only when their world support exists. Keep mechanics operable without knowledge gates. Update both editors and survey exports as needed within the actual player-facing deliveries.

M6. Complete the content and atmosphere pass for the whole game.
- Work through every approved region and thread to its intended resolution, including optional paths, caves, viewpoints, shelters, wildlife encounters and optional mysteries. Follow the roadmap target of 150–250 meaningful discoveries with quality over quota. Count reachable, individually useful entries, not filler. Every entry needs an intentional location, understandable action, useful feedback and correct journal/save behaviour. Validate graph reachability, inconsistent references, unused content, duplicates, impossible dependencies and orphaned clues.
- Give each region its own architecture, geology, ecology, colour and light, soundscape, weather and distant silhouette within the shared art direction. Check the board's plant variety, authored animal behaviours and LODs. Tune scanner readings, directional receiver feedback, upgrade effects, safe navigation, interaction prompts, journal filters, accessible controls and gentle help. Make player deductions their own. Finish the authored end-to-end resolution and any approved post-completion behaviour in the design. Keep all details private. Remove placeholders from default play without breaking older saves or intentional test fixtures.

M7. Alpha and blind validation.
- Walk every critical route from a new game without privileged controls. Test changed order, missed optional paths, backtracking, save and reload mid-action, loss of focus, different frame rates, quality changes, key rebinds and accessibility settings. Collect genuine first-time play evidence only through authorized channels. Track curiosity, confusion, theories, independent connections, timing and voluntary exploration without leading players. Do not contact anyone or post material externally without explicit authorization. Fix each reproducible blocker with a focused regression test and recheck the route. Prioritize genuine comprehension over giving away solutions.

M8. Release and final verification.
- Resolve progression, save corruption, crash, accessibility, loading, frame pacing, memory growth and missing-asset problems. Test refresh, return after a cold start, compatible older saves, import and export, clear error recovery, audio unlock, keyboard-only menus, sensitivity, inversion, FOV, captions, non-colour cues, reduced motion and pause anywhere. Respect all hardware tiers. Keep a safe recovery path and preserve prior deployment history. Verify production asset paths, caching, credits and licences. No paid service or new hosting.
- Publish through the existing reviewed main → Vercel pipeline. Verify the exact live revision, clean browser profile, actual public start, every region, critical path, final state, continuation after reload, console and page errors. Reconcile every checklist item with proof. Explicitly identify any remaining human acceptance work or blockers. Never call the whole game finished because a single route passed.

3. DEVELOPMENT AND VERIFICATION LOOP

Work in D-034 order across all six lanes. A1 owns engine, performance and streaming. A2 owns the connected physical world and surveys. A3 owns truth, content, graph and wording. A4 owns art, assets, materials and placement. A5 owns movement, tools, mechanisms and wildlife. A6 owns experience, accessibility, journal, save and audio. You own all six. Prioritize the biggest player-facing issue that blocks the earliest milestone. Make one coherent playable feature at a time. Add missing player-facing work to the right lane without creating a paperwork-only PR. Avoid new infrastructure when an existing system works. Never add combat, extra planets, procedural core content or speculative features beyond approved scope.

Run the exact unchanged production test with one worker from the project root.
npx playwright test -c tests/route first-journey.spec.ts --workers=1

On every integrated live milestone check window.__BTK_STATUS__.version against origin/main on https://beyond-the-known-smoky.vercel.app. Use a temporary Playwright config importing the existing route config, with the same Chromium options, absolute tests/route testDir, that live baseURL, no webServer, one worker and zero retries. Keep tests/route/first-journey.spec.ts and game simulation untouched. Use only normal keyboard and mouse controls for movement, focusing, scanning, recording, connecting and physical actions. Never teleport, grant progress, write saves, complete a mechanism directly, accelerate the clock, or weaken acceptance assertions. Read-only diagnostics are fine. Separately run route-hud.spec.ts, story-route.spec.ts and dive-sounds.spec.ts when applicable. Run only targeted browser specs locally. CI owns the full suite. Add end-to-end coverage for the later game separately. Record version, preset, viewport, counts, actual performance samples, errors and known limits. Keep debug-assisted checks separate from the accepted journey.

Check each user-visible change with before and after screenshots from the same approach, size, quality and lighting where possible. Mask spoiler-bearing content before taking screenshots, including titles, text, prompts, journal and overlays. Verify each capture manually. Provide stable image links in every PR. Report measurable changes honestly, including regressions and what still needs testing. Keep the user's budget and stopping rules below intact in the next handoff and continuation. If the runtime does not expose a usage percentage, do not fabricate one. Check all available limits and preserve a usable stopping point.

4. WHAT COUNTS

Every PR must change something the player does, reads, hears
or sees in the default game, wired through src/main.ts.

One real feature per PR. Include before and after screenshots
and one line describing what I will notice.

No plans, briefs, studies, measurements, tooling-only,
test-only or notes-only PRs.

Write only the tests that guard what you add.

5. MERGING

Under D-048 you may squash-merge your own PRs into main when
CI is green. Never merge a red PR or a draft. Never force-push
main.

Do not wait idle for CI. Start the next feature on a branch
from your open PR and merge in dependency order when each run
is green.

Rerun a failed browser job once before treating it as red.

Use solo/<task-id>-<slug> branches.

Push after every commit.

If you cannot merge, leave each PR ready for review in the
correct order and tell me which to merge.

6. LIVE VERIFICATION

Vercel deploys main automatically. Every few merges, open
https://beyond-the-known-smoky.vercel.app in headless Chromium,
start a fresh game and verify the changes and deployed version.
Check for page errors.

7. TESTING

Use npm run check plus only targeted browser tests:

npx playwright test <spec> --workers=1

CI runs the full suite. Never run the entire browser suite
locally.

Check the exact branch being served. Rebuild the game before
reusing any existing preview server. Keep only one local browser
worker running. A green unit run does not establish a full route
or production deployment.

8. RULES

- £0 budget.
- Self-made or free CC0 assets credited in assets/CREDITS.md.
- Nothing AI-generated.
- References are for study only.
- Modules couple only through src/contracts.
- Small additive contract changes require [contract] in the
  PR title. Record larger decisions in DECISIONS.md.
- Stable IDs are permanent.
- Strict TypeScript. No any or ts-ignore.
- Respect performance budgets.
- Ownership limits do not apply because you cover all lanes.

SPOILERS: I will play this game blind. Story and mystery
details may live only in the approved spoiler zones.
Never put them in PR titles, descriptions, commits, branch
names, task boards, handoffs, screenshots or anything you
say to me. Describe lore work by counts only. Mask story
text in screenshot evidence.

9. USAGE LIMIT AND STOPPING

Work autonomously. Never ask me whether to continue.

Check your remaining usage limit and context window after
each PR, and before starting any large task.

When either one falls to 5% or below, start no new work.
Stop at the nearest convenient point: finish only the step
you are in, or roll it back if it can't be finished cheaply.
Never leave a half-applied contract change, a broken build
or a failing test on a pushed branch. If work is unfinished,
commit it to its branch, push it and open or update a draft
PR marked WIP. Never merge it. Do not wait for pending CI;
leave those PRs open and record their merge order.

Apart from that, stop only when the requested work is
complete or you hit a hard limit before reaching 5%.

10. BEFORE STOPPING

Do these in order, so the most important steps happen
first if you run out:

a) Push all work.
b) Mark finished tasks done in every lane of TASK_BOARD.md.
   Mark the task in progress with how far it got.
c) Update docs/project/handoffs/SOLO.md using TEMPLATE.md.
   Note why you stopped (work complete, or the 5% limit),
   the exact state of any WIP branch or draft PR, open PRs
   and their merge order, and the first step the next
   agent should take.
d) End the handoff with an updated continuation prompt.
   It must be complete and self-contained, and it must
   copy this whole USAGE LIMIT AND STOPPING section and
   this BEFORE STOPPING section word for word, so the next
   agent follows the same rule.

Reply with a short spoiler-free list of changes I will notice,
one line per PR with its link, which M3 acceptance points
actually pass, anything blocked or left as WIP, why you
stopped, and the complete copy-paste continuation prompt
for the next agent.
```
