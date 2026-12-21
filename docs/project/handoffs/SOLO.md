# Solo handoff for all six lanes

_Last updated 2026-12-21 on `solo/T-M4-A4-11-title-vista`. Verify head and deployment on GitHub._

## State in one paragraph

Main reached 73e7b72. #338 (2f3bc77), #339 (b49ca57) and #340 (73e7b72)
were squash-merged in order after green checks. Keep #315 and #336.
The live fresh game at 73e7b72 reached one goal in 29.3 s with a 19 px gap
to Pause at 800 × 450 and no page errors. The uninterrupted local run on
that tree passed with 15 displays in two regions, two connections, three
upgrades, a physical crossing, a staged change and Continue after reload.
The eight minutes on software WebGL are scripted time only.

At handoff the next order is #341 solo/T-M3-A4-16-field-motifs (8664359),
then #342 solo/T-M4-A4-11-title-vista (this handoff). Both changes are
ready for review from 73e7b72. Recheck the current heads and CI on GitHub.
Skip anything already merged. No draft, auto-merge or local run is pending.

## Done this session

- D-048. Compared each pre-squash and landed tree. Reconciled #340 after #339 without changing the tree of 31bd306. All twelve jobs and Vercel passed on each merged PR head.
- Ran npm ci and npm run check on the starting main. Checks on the journey and dive heads passed with 458 and 460 tests respectively, one skipped each. Separate route-hud, story-route and dive-sounds specs passed.
- A2 and A5. Continuous local low run on 31bd306, identical tree to 8a3bf0b and 73e7b72, used normal controls. Peak samples at the displays were 83 draws and 164,361 triangles. No page errors. Separately checked forced ascent and the fresh dive press in both regions using focused start positions.
- A1 and A3. Verified the low and high sky in production on 9d4b9cc. Six optional records from #261 have active placements. The focused site checks use debug positioning and do not prove blind navigation.
- T-M3-A4-16. Eighteen separate three-note phrases, corresponding field lights and reader marks. No extra draw calls at the matched views. Compared land and underwater views at 30 m on low. npm run check passed with 461 tests and one skip. Targeted reader, story-art and score tests passed. Recording and replay matched the actual pitches on the audio clock to the light data.
- T-M4-A4-11 with A6. The title view is a HUD-free 1920 × 1080 WebP from our deployed renderer at 73e7b72. The composition stays independent of saves. Buttons and heading were inside 640 × 360, 1024 × 768 and 1920 × 1080. The title and opening specs passed, including image decode, save protection, slot changes, replay and Continue. The image weighs 314,320 bytes and adds no WebGL draws.

## In progress (exactly where I stopped)

The context window filled during the last two features. I finished those steps under the 5% stopping rule without a numeric quota reading. The two PRs have separate evidence. CI was pending at the checkpoint. No half-applied changes or other WIP. The status edits for A1, A3, A4 and A5 are in #341. The title status and this handoff are in #342. A2 and A6 already reflect the merged work. Check for newer results before starting.

## Blocked / waiting on

The independent blind playthrough and the creative director's laptop are external checks. The cloud uses software WebGL.

## Decisions I made (and proposals opened)

- D-048 covers all six lanes. I preserved #315 and #336. No new dependency, save key, puzzle condition or paid service.
- The continuous route only uses player controls. The separate short cases may position the camera for focused checks.
- All 95 references were inspected outside the repository. Masked evidence is in tests/evidence.

## Known problems

One underwater approach is almost entirely occluded by terrain even though two other 30 m views are clear. No claim of all-angle visibility. No full production route yet. One fresh opening cannot establish blind understanding, pacing, upgrade access, every goal transition or sustained performance.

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

Main reached 73e7b72. #338 (2f3bc77), #339 (b49ca57) and #340 (73e7b72)
were squash-merged in order after green checks. Keep #315 and #336.
The live fresh game at 73e7b72 reached one goal in 29.3 s with a 19 px gap
to Pause at 800 × 450 and no page errors. The uninterrupted local run on
that tree passed with 15 displays in two regions, two connections, three
upgrades, a physical crossing, a staged change and Continue after reload.
The eight minutes on software WebGL are scripted time only.

At handoff the next order is #341 solo/T-M3-A4-16-field-motifs (8664359),
then #342 solo/T-M4-A4-11-title-vista (this handoff). Both changes are
ready for review from 73e7b72. Recheck the current heads and CI on GitHub.
Skip anything already merged. No draft, auto-merge or local run is pending.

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

Fetch and read the latest SOLO.md. At this checkpoint use
git show origin/solo/T-M4-A4-11-title-vista:docs/project/handoffs/SOLO.md
if available. Check #341 then #342, including retry history for any failures.
Check main run 50810753660 and #341 run 50811985574 or their successors.
Squash in that order after verifying the exact non-draft heads, all twelve
jobs and Vercel. Keep the two PRs separate. Confirm deployed version and
fresh start in headless Chromium on the public URL. Never assume local
scratch files survive.

Repeat npm run check on the integrated tree. The existing 15-stop route
now checks Web Audio pitches, light data and the reader at every stop.
These extra checks passed in focused recording and replay only. Run the
whole route locally and on the matching live build. For live, use a
temporary Playwright config with the same Chromium options, testDir set
to tests/route, the live baseURL, no webServer, one worker and sufficient
timeout for software WebGL. Verify the version before starting. Do not
change gameplay to help the test.

Finish the M3 gaps. Check whether all three upgrades open new places, the
staged light and sound, uninterrupted goal legibility and saves along the
way. Verify distinct art and sound on the route. Check low visibility
from obstructed underwater approaches. Independent blind timing, clarity
and laptop budgets remain unverified. Keep improving the default game and
continue M4 without waiting for those external checks.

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
