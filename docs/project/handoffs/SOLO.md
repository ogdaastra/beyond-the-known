# Solo handoff for all six lanes

_Last updated 2026-12-21. Branch `solo/T-M4-A5-09-dive-reserve`. Check GitHub for changes since this snapshot._

## State in one paragraph

Main reached 9d4b9cc with the opening, investigation, journal, field equipment, physical route, staged change and assisted ascent. The last production smoke check was on 021ca36. On a fresh profile the opening appeared within four seconds, the automatic sequence and goal within 26 seconds, one goal cleared Pause by 19 px at 800 × 450, and walking produced no page errors. Full production acceptance is still open.

## Done this session

- Squash-merged #326, #315, #334, #335 and #337 after green checks. Preserved the independent #336 workflow and verified the integrated trees. Closed #302, #304, #310, #316, #320, #322, #324, #325, #309 and #312 as included.
- Fixed notification timing and key capture coverage in #315. The failed pose job on its revised head passed on one retry. The earlier runs on #326, #315 and #335 need no further retries.
- Reconciled #338 with #337. Journey head f81fe30 incorporates #338 head 2191582, twelve adaptive investigation steps, clearer physical approaches and a separate input-driven test. The optional follow-up map is in the contracts and INTERFACES.md.
- Local Chromium on low passed the full New game to Continue journey on f81fe30. The 5.5-minute scripted run verified 15 separate reader displays with captions across two regions, two journal connections, three upgrades, a walking crossing, physical controls, a single staged change, checkpoint restore and zero page errors. The 15 samples peaked at 82 draws and 164,029 triangles.

## In progress (exactly where I stopped)

- #338 was open at 2191582 with run 50804356293 in progress. Check all twelve jobs and Vercel before squashing. Verify the parent tree against its squash, then update this branch without losing independent changes.
- T-M3-A5-18 and T-M3-A2-16 in #339. The full local route passed. PR #339 at b98cb22 includes masked evidence. The final check passed with 458 tests and one skip. Run the short story-route and route-hud tests before merging. Use [contract] in the PR title for A3, A5 and A6. The walking turn uses the open path and broken silhouettes studied in Journey 03, The Witness 01, basalt-columns 01 and tufa-towers 01.
- T-M4-A5-09 on `solo/T-M4-A5-09-dive-reserve` at 35bff1e adds depth, remaining air, an earlier warning at depth and protection against involuntary repeat dives. This branch now incorporates #339 and includes both masked screenshots. npm run check passed there with 460 unit tests and one skip. Verify surfacing in both regions and run the targeted dive-sounds cases.

## Blocked / waiting on

Blind timing and comprehension require an independent player. Laptop performance needs target hardware. The cloud computer renders WebGL in software. Never infer these results from local timings or geometry counts.

## Decisions I made (and proposals opened)

- A goal can point to what remains without requiring insights to operate mechanisms. The full test reads camera and event state and uses field controls for every action. The short browser checks may position the camera separately.
- All 95 reference images were viewed and kept outside the repository. No new assets or dependencies.

## Known problems

Recheck the production revision after merging. Confirm individual sound and visual coverage, cloud quality on low and high (T-M3-A1-16), and recognition from 30 m on low in both regions (T-M3-A4-16). Keep the long test separate from the short per-PR suite.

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

IMPORTANT — RESUME THE EXISTING WORK

Use GitHub as the source of truth. Fetch origin/main and all
solo/* branches. Check whether the following branches have
advanced, been superseded or merged. Read the handoff FIRST on
solo/T-M4-A5-09-dive-reserve, which includes #339. Use

git fetch origin '+refs/heads/main:refs/remotes/origin/main' '+refs/heads/solo/*:refs/remotes/origin/solo/*'
git show origin/solo/T-M4-A5-09-dive-reserve:docs/project/handoffs/SOLO.md

If already merged or deleted, check the newest handoff on main
or the latest solo PR. Prefer current verified results. Do not reset or overwrite
local work. Only one developer should work on these branches
at a time.

At this checkpoint #313, #326, #315, #334, #335 and #337 had
merged. Main was 9d4b9cc, including the independent twelve-job
CI change #336. Included lower PRs were already closed.
The last live New game check passed on 021ca36, with one goal
clear of Pause and no page errors. Recheck the current build.

Remaining order at this snapshot, skipping anything since merged:
1. #338, solo/T-M3-A6-21-chapter-record, head 2191582.
2. #339, solo/T-M3-A5-18-first-journey, head b98cb22.
3. solo/T-M4-A5-09-dive-reserve, fetch its latest tip.

Search by branch, including merged PRs, before creating anything.
Both feature branches include masked before and after evidence.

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

2. LAND THE EXISTING WORK

Check #338 and workflow 50804356293 or its successor. It
incorporates #337. The journey branch already includes 2191582.
The dive branch integrates b98cb22. Recheck browser tests and
npm run check on the combined branch. Merge in that order.
Preserve #336, the test fixes in #315 and all newer main changes.
When a parent is squashed, compare the pre-squash head and merged
trees before reconciling ancestry. Do not discard independent work.

The earlier reruns for #326, #315 and #335 are resolved. The
notification and key-binding tests were fixed in #315. Its
equipment pose job passed on one retry. No more action on these
old workflow runs. Check retry history on any newer failures.

3. FINISH M3

Continue from solo/T-M3-A5-18-first-journey.

The journey branch has twelve steps, progress counts, adaptive
follow-up questions, clearer directions, improved walking clearance
and tests/route/first-journey.spec.ts. Rerun npm run check and:

npx playwright test -c tests/route first-journey.spec.ts --workers=1

The full continuous run on f81fe30 PASSED in local Chromium on
low. It went from New game to the staged change, checkpoint,
reload and Continue with no page errors. Both regions, 15 separate
displays with captions, two journal connections, physical controls,
the walking crossing, three upgrades and restored world changes
were verified. Peak samples at the displays were 82 draws and
164,029 triangles. 5.5 minutes is scripted software-renderer time.
Blind play length, individual sound and art coverage, performance
on my laptop and a full live route are still unverified.

Preserve the test. Never teleport, inject discoveries, modify
saves or directly complete a puzzle in this test. Read-only
diagnostics are fine. Run targeted story-route and route-hud
tests separately.

Land T-M3-A5-18 and T-M3-A2-16. Include masked before/after
evidence and [contract] in the journey PR title for the optional
follow-up map. The approach used Journey 03, The Witness 01,
basalt-columns 01 and tufa-towers 01. Review those yourself.

Then finish T-M4-A5-09 on its own branch. It adds visible
depth and air, earlier ascent warnings and a fresh dive press
after forced surfacing. Verify both regions and the targeted
dive-sounds test, then include its own masked evidence. Check
T-M3-A1-16 and T-M3-A4-16 on the board for remaining visual work.
Do not assume scratch files will carry over to a new environment.

Verify all M3 acceptance points:

- A title and opening that give a reason to explore within
  the first minute.
- One investigation goal always visible, never giving away
  the answer or covering Pause.
- At least 15 story moments experienced on one route across
  both regions, with art and sound.
- The first chain played end to end through scanning,
  recording, journal connections and physical action.
- Three equipment upgrades earned through discoveries that
  open new places.
- A physical route into the second region.
- A staged first revelation with light, sound and a lasting
  change in the world.
- Saving, reloading and continuing throughout.
- A 30–45 minute blind first playthrough.
- Performance inside docs/technical/PERFORMANCE.md budgets.

Never gate mechanisms behind knowledge.

Do not confuse automated traversal time with genuine blind
playthrough length. Do not claim laptop performance from
software WebGL measurements.

Finish pacing, wording, navigation and polish along the route.
Keep improving the actual game wherever acceptance is missing.

After M3, continue directly into M4 tasks from the lanes.
Never stop at a milestone (D-034).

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

9. BEFORE STOPPING

Work autonomously. Never ask me whether to continue.

Stop only when the requested work is complete or you reach
a genuine usage or context limit.

Before stopping, push all work, mark finished tasks done in
every lane of TASK_BOARD.md and update docs/project/handoffs/
SOLO.md using TEMPLATE.md.

End the handoff with an updated continuation prompt.

Reply with a short spoiler-free list of changes I will notice,
one line per PR with its link, which M3 acceptance points
actually pass, anything blocked, and a complete copy-paste
prompt for the next agent.
```
