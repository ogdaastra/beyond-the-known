# Solo handoff for all six lanes

_Last updated 2026-12-21 on `solo/T-M4-A1-08-water-light`, draft #347. No auto-merge._

## State in one paragraph

Main reached 0afb716. The field changes and title are live as of the verified
5852f4b build. #344 and #345 changed documentation afterwards. The public
opening passed the one-minute functional check. M3 still needs live checks
2–8. The next order is #346, then #347 once finished, out of draft and green.
Keep #315 and #336. I stopped under the 5% context rule when the context
window filled. A separate usage percentage was unavailable.

## Done this session

- Confirmed the earlier squash trees. Green #341 (8664359 → c8af425) and
  #342 (2c41bdb → 5852f4b) landed in order after 12 jobs and Vercel on each
  head. #341 preserved its tree and #342 matched the predicted combined tree.
  The field pass covers 18 motifs. The title uses an in-game view.
- Verified the live version in fresh Chromium at 640 × 360. The title image
  decoded at 1920 px. Keyboard advancement reached the opening at 23.2 s
  and a single goal at 24.0 s. No page errors. Understanding is unmeasured.
- On 5852f4b and the compact layout change at c4b4f00, npm run check passed
  with 461 tests and one skip. Reader and route-hud passed separately on
  the latter. At 640 × 360 with 150% type, 102 px of overlap became 35 px
  of horizontal clearance. The focused evidence uses a debug starting view.
- The unchanged local journey reached 12 displays across both regions,
  audio and light checks, one connection, two upgrades and a physical
  crossing before timeout. No assertion failed before that limit.

## In progress (exactly where I stopped)

- First fetch main and solo refs and inspect #346 at 8d01d72 including
  all retries and Vercel. T-M3-A6-22 is in review. Run 50824341808 on
  c4b4f00 failed formatting on the integrated tree. 8d01d72 includes
  0afb716 with only the D-049 table whitespace corrected upstream.
  Prettier passed on that file. Verify the replacement CI before merging.
- T-M4-A1-08 on draft #347, feature commit 153224a, is stacked on #346.
  The default `src/rendering/site-light.ts` reuses three distant motes
  at each of ten deep sites. It keeps depth tests, near fade and the low
  layer count. Four matched views had zero page errors. One additional
  attribute, no new passes. The production
  build, typecheck and focused lint passed. Run the updated story-art case
  and npm run check. Finish the individual reference review, low visibility,
  near and surface views and colour work before marking ready.
- After #346 lands, verify its squash tree and reconcile ancestry before
  retargeting #347 to main. Confirm that only the lighting feature and
  its evidence, test and handoff remain. Check the deployed revision again.

## Blocked / waiting on

- Leave pending checks open. No draft merge. No full live journey or
  up-to-date end-to-end local pass yet. Independent 30–45 minute timing,
  comprehension and performance on the director's laptop remain open.

## Decisions I made (and proposals opened)

- D-048, with explicit director approval for green squash merges and
  deployments. No contract or stable ID changes. No new decision.
- Used the original 95-image bundle for study. Main added a separate
  per-assignment review during this work. It remains incomplete.

## Known problems

- Main's stale-tab browser case failed on c8af425 including one retry.
  On 5852f4b run 50816641162 passed all twelve after one retry. An early
  terrain unit timeout under load passed on repeat. Do not run builds
  alongside long software-rendered journeys.
- On 5852f4b the local route ran into its own 20-minute timeout in travel
  at line 241. Live reached one goal, then hit a 15-second wait for the
  first recording during CPU contention. Check for a real regression on
  an isolated rerun. A higher config timeout alone cannot override the
  spec's explicit timer. No gameplay or spec changes. Story-route and
  dive-sounds remain to run separately.
- Only 54 of 126 underwater terrain samples had clear sight at 30 m to
  a point three metres up. This measures terrain clearance only.
  Check actual views from multiple directions. Confirm all three gear
  changes really extend reach with normal controls.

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

Main reached 0afb716 after #341 (c8af425), #342 (5852f4b)
and documentation #344 and #345. The first two landed separately
after twelve jobs and Vercel passed on each exact PR head.
Preserve #315 and #336. On public 5852f4b, a fresh keyboard run
at 640 × 360 reached the opening in 23.2 s and one goal in 24.0 s
with no page errors. This checks M3 #1 functionally. M3 #2–8
remain unverified end to end on live. On local 5852f4b the unchanged
route reached 12/15 displays in both regions, a connection, two
upgrades and a physical crossing before its 20-minute timeout.
Live timed out waiting for the first recording. The full local pass
on 73e7b72 predates the extra audio, light and text checks.

Next in order is #346 solo/T-M3-A6-22-reading-space (8d01d72),
then draft #347 solo/T-M4-A1-08-water-light (this handoff).
#346 includes main through 0afb716 and the D-049 table whitespace
fix after an inherited formatting failure. Recheck CI and Vercel.
#347 is unfinished. Never merge it as a draft. No auto-merge.
The creative director approved these green squash merges and
deployments under D-048 only after all checks and Vercel pass.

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

After fetching, read the latest relevant SOLO.md first, currently
git show origin/solo/T-M4-A1-08-water-light:docs/project/handoffs/SOLO.md
if available. Check #346 first, then #347. Verify head, base, all twelve
jobs, retry history and Vercel on GitHub. Skip merged work. If #346
lands, confirm the expected tree before reconciling its squash into
#347 and targeting main. Preserve newer upstream edits.

Follow the current per-assignment review in AGENTS.md and
docs/design/REFERENCES.md too. Open each assigned image in
docs/design/references/GAME_DESIGN_LIBRARY.md individually and record
one short game-design observation per image. The original bundle
review above is still requested. Complete the individual review
before further visual work. For #347, run npm run check and the
targeted story-art case. Check the low preset in both regions from
blocked and clear approaches, near fade, surface clipping and colour.
Finish the feature and evidence before taking it out of draft.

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
