# Solo handoff for all six lanes

_Last updated 2026-12-21 on `solo/T-M3-A6-23-reader-pacing`, #348, ready for review. No auto-merge._

## State in one paragraph

The public build identified itself as `0.0.1+0afb716`. The unchanged fresh journey passed there in 13.4 scripted minutes. The compact display still obscures questions on that revision. Three open changes address reading space, underwater visibility and page overflow, in that order. None landed this session. I stopped under the 5% rule when the context window filled. No separate account quota percentage was available.

## Done this session

- Fetched main and solo branches, checked the previous squash trees and confirmed #315 and #336 remain ancestors. The newest #347 handoff edit at df01adb is included in the reader branch. All 95 original images were available. I viewed them and reviewed the 55 distinct library images individually with a design observation for each.
- A1/A4, T-M4-A1-08. Finished #347 and took it out of draft. Graded the three existing light bands at each of ten sites. Kept depth testing and proximity fade. Checked 20 matched views on Low across both regions including blocked and open sightlines, nearby swimming and the waterline. No additional draws. Masked evidence is in the PR. `npm run check` and the focused story-art test passed on the game changes.
- A2/A3/A5. On live, normal input reached 15 distinct displays in both regions with distinct visual and sound signatures. The authored set contains 18. Made two connections, used a physical crossing and acquired three upgrades. Observed the staged light, audio and persistent change. Reload and Continue restored progress and equipment without replaying the sequence. Zero page errors.
- A5. At depths greater than 7 m, observed air consumption fall from about 0.0486 to 0.0243 per simulated second. In a separate fresh approach at about 40 m, six pulses gave intervals of about 1.49 s before and 1.23 s after, with a new bearing. The 22 m lamp switched from zero to 95 power. Compare terrain visibility at its limit before closing #5.
- A6. At 640 × 360, fresh keyboard input reached the opening at 10.55 s and one goal at 10.83 s. In the live 320 × 180 journey, all 187 active samples had one goal. It overlapped reading in 77 samples and extended off screen in 11. M3 #1 passes functionally and #3, #4 and #6 pass the scripted checks. #2 fails on public main. #5 and #7 are partial. Blind comprehension, 30–45 minute duration and #8 need independent checks.
- A6, T-M3-A6-23. #348 adds subpages in `src/ui/reader.ts` and its CSS, plus compact question and gear layouts. In a matched production preview the footer bottom moved from 218 to 168 px at 320 × 180. R turned to the second part of the same passage. Clearance was 9.6 px there and 35.2 px at 640 × 360 with 150% text. See the three masked `tests/evidence/reader-pacing-*.png` captures. `npm run check` passed with 461 tests, one skip and 4.34 MB initial gzip. All seven cases in reader, route-hud, story-route and dive-sounds passed in separate one-worker runs. The preview identified the parent 0b28b14 plus the working changes. The later parent edit touched the handoff alone.

## In progress (exactly where I stopped)

1. Fetch main and solo refs. Read the newest relevant SOLO.md first and check all PR states by branch. Recheck bases, exact heads, retry history, all twelve jobs and Vercel. Do not rely on an earlier green revision.
2. #346, T-M3-A6-22, `solo/T-M3-A6-22-reading-space` at 8d01d72 targets main. Run 50824883201 passed after retrying shard 10 once. Vercel passed. If main remains 0afb716, the expected squash tree is `7453b7c848f2a4a4100d15f1e1e06e7f36d039c4`.
3. #347, T-M4-A1-08, `solo/T-M4-A1-08-water-light` targets #346. At 0b28b14, run 50829813390 and Vercel passed after one retry of shard 4. The newer handoff-only edit at df01adb passed all twelve jobs in run 50834600091 and Vercel.
4. #348, T-M3-A6-23, `solo/T-M3-A6-23-reader-pacing` targets #347. Game commit `4b64acb746ec08be4a983a5ce23b0b02217490e4` with this board and handoff following it. Resolve the exact final revision with `git rev-parse origin/solo/T-M3-A6-23-reader-pacing`. CI and deployment on the final tip remain unverified. After orientation, rebuild this integrated tip alone and run the unchanged local first journey. Inspect live goal and gear bounds throughout. Then verify the corresponding deployment after authorized integration.

## Blocked / waiting on

- Automatic approval review rejected squashing #346 into main because it could not confirm explicit authorization for that exact protected-branch action. Do not retry without fresh direct authorization. Leave the PRs in order for the director. No auto-merge. Verify each squash tree before bringing its ancestry into the child. Preserve newer work, retarget to main and recheck CI and Vercel. Never merge into another solo branch.
- The full local journey on the new stack and matching live journey remain open. The previous live success covers 0afb716 alone. Hardware timings and an independent blind pass are outstanding.

## Decisions I made (and proposals opened)

- No new decisions, assets, stable IDs, dependencies or contract changes. D-031 keeps these tasks in review until they land on main. D-048 governs authorized green squash merges.
- The live run used a fresh Chromium profile, same route settings, single worker, live URL and no web server. Kept the spec and simulation intact. A temporary external runner raised only the overall timeout from 20 to 60 minutes via `test.info().setTimeout(3600000)` after the test set its timer. The run finished within 20 minutes. Read-only diagnostics sampled progress and geometry. No debug travel, injected progress or save changes in the full journey.

## Known problems

- Main 0afb716 fails formatting on the D-049 table in `docs/project/DECISIONS.md`. #346 already carries that whitespace correction. Keep builds and browser workers sequential. Rebuild before using any preview and verify `window.__BTK_STATUS__.version`. Temporary scripts may be absent in the next workspace.
- Software WebGL cannot verify the laptop budget. The short-window measurements cover focused cases. A clean focused run cannot rule out overlap at another point in the continuous journey.

## Continuation prompt

```text
You are the solo developer of "Beyond the Known", a first-person
browser exploration game on one alien planet, in the GitHub
repository ogdaastra/beyond-the-known. I am the creative director.

Six AI agents normally split this work. In this session you do
all six roles yourself (engine, world, universe, art, gameplay,
experience) and merge your own work. No subagents, forks or
parallel workers.

Your goal (D-044) is to finish the playable story slice (M3),
live on https://beyond-the-known-smoky.vercel.app, so I can
play it from a fresh start. The acceptance list is in
docs/project/ROADMAP.md.

Use GitHub as the source of truth. Preserve local work and newer changes.
Fetch main and the solo branches before working.

git fetch origin '+refs/heads/main:refs/remotes/origin/main' '+refs/heads/solo/*:refs/remotes/origin/solo/*'

Read docs/project/handoffs/SOLO.md first on the newest relevant solo tip,
or on main if it landed. Search by branch across all PR states. Compare
each parent's head tree with its squash before reconciling ancestry.
Only one developer should be using these branches at a time.

At last check public main was 0afb716, with #315 and #336 intact.
Fetch before assuming this is current. The exact merge order is
#346 solo/T-M3-A6-22-reading-space (8d01d72), then
#347 solo/T-M4-A1-08-water-light (df01adb), then
#348 solo/T-M3-A6-23-reader-pacing (newest handoff).
All three were ready for review. #346 passed all 12 jobs and Vercel
after one browser retry. #347 passed after one retry at 0b28b14 and
again at df01adb after a handoff edit. #348 has game commit 4b64acb
plus the final handoff. Its final checks are unverified. No auto-merge.
Automatic approval review rejected squashing #346 into main
because it could not confirm authorization for that exact
protected-branch action. Respect that decision. Only attempt the
merge with fresh direct authorization.
Verify the new main tree after each squash. Merge the verified
squash ancestry into the child without losing newer changes, then
retarget to main and require green checks on that exact revision.
Never merge a draft or red PR. Leave the order for me if blocked.

On public 0afb716 a fresh keyboard opening reached one goal in 10.83 s.
The unchanged full live journey passed in 13.4 scripted minutes, with
15 distinct displays, light and music, two connections, three upgrades,
a physical crossing, the staged response and Continue. Zero page errors.
Air use halved, receiver pulses became faster at about 40 m and a
bearing appeared, and the 22 m lamp switched on underwater. Direct
before and after terrain readability at the lamp limit remains open.
At 320 × 180, 77 active samples showed overlapping panels and 11 had
an off-screen question. Do not count #2 as passed on public 0afb716.
#346 separates the compact panels. #347 grades distant light at ten
sites in both regions. #348 splits long passages and fits dive
readouts. The combined game passed npm run check and seven focused
cases across reader, route-hud, story-route and dive-sounds. Masked
evidence is in the PR. The full journey still needs to run on the
combined build and its matching deployment. The last session
stopped at the 5% context rule.
An independent blind run and real laptop performance are still needed.

1. ORIENT

Sync with origin/main. Read AGENTS.md (binding except where
this prompt overrides it), docs/design/DESIGN_PILLARS.md,
docs/project/PRIORITIES.md, ROADMAP.md (M3 and M4), all six
lanes in TASK_BOARD.md, SOLO.md from the latest solo branch,
and the individual agent handoffs.

You may read every file including docs/lore/. You are also
the universe architect.

Run npm ci && npm run check.

Read docs/design/REFERENCES.md, run:

python3 docs/design/references/fetch.py /tmp/btk-references

Open and view every image. If downloads are blocked, work from
the written references and tell me. Before building or restyling
any place, compare it with two game frames and two photos from
the bundle. Name them in the PR. Take the principle, never the
picture.

2. RESUME

After the first fetch, read docs/project/handoffs/SOLO.md on
origin/solo/T-M3-A6-23-reader-pacing first, or on main if it landed.
Check #346, #347 and #348 by head across all states, then validate
head SHA, base, draft state, all 12 jobs, retries and Vercel for each.
Skip merged work. Check retry history by run and SHA. Only retry a
new failed browser job once. Preserve #315 and #336. The whitespace
fix for the D-049 table on #346 resolves the known formatting failure
on 0afb716. Check main and the actual integrated branch separately.

First verification after orientation and GitHub checks is to rebuild
the newest integrated reader tip and run the unchanged local journey.
At 320 × 180 and 640 × 360 with 150% text, check actual goal bounds
during reading and diving. Inspect overlaps, clipping, the last lines
and paging controls. Test lamp reach at the same location before and
after equipping it. Complete any WIP before marking ready.

Current origin/main AGENTS.md and docs/design/REFERENCES.md govern
reference assignments. Branch handoffs carry progress and blockers.
The director also requests the original bundle. Open each assigned
image in docs/design/references/GAME_DESIGN_LIBRARY.md individually
and record one game-design observation for each. Finish this individual
review before visual work.

Verify window.__BTK_STATUS__.version on the public URL and check a
fresh start. Repeat npm run check and the full route on the integrated
production build and matching live revision. For live use a temporary
Playwright config with the same Chromium options, testDir set to
tests/route, live baseURL, no webServer and one worker. Avoid competing
builds. The spec sets a 20-minute timeout internally. If needed use
a temporary runner to extend only the wall clock budget after the test
starts. Keep the original spec and simulation untouched. Never assume
local scratch files survive.

Finish M3 and continue M4 under D-034. Check physical reach before
and after each upgrade, staged light and sound, uninterrupted goal
legibility, distinctive art and sound, saves and Continue. Keep blind
timing, understanding and laptop budgets separate from scripted checks.

3. VERIFY THE SLICE

Keep tests/route/first-journey.spec.ts intact. Run
npx playwright test -c tests/route first-journey.spec.ts --workers=1
on the production build. Verify the revision in window.__BTK_STATUS__.
Use only normal controls for traversal, recording, connecting and physical
actions. Read-only diagnostics are fine. Never teleport, write saves, grant
records or complete mechanisms directly in this test. Keep mechanisms usable
without knowledge checks. Run route-hud, story-route and dive-sounds separately
when applicable. Test from a fresh profile on the deployed build as well.

Verify each M3 acceptance point in ROADMAP.md on the live game. Keep actual
blind play length and comprehension separate from scripted traversal. Never
infer laptop performance from software WebGL. Continue into M4 in lane order
under D-034. Work alone.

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
