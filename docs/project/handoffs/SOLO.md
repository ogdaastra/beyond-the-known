# Solo handoff for all six lanes

_Last updated 2026-12-21 on `solo/T-M4-A4-10-ruins-seabed`, #349, ready for review. No auto-merge._

## State in one paragraph

Public `main` remains `0afb716` (`0.0.1+0afb716`, fresh start verified with 0 page errors). All three prior stacked PRs (`#346`, `#347`, `#348`) are 12/12 CI green and Vercel green. On the integrated `#348` build (`0.0.1+490df92`), the unchanged local `tests/route/first-journey.spec.ts` passed in 7.8 minutes (`15` distinct moments on low, `maxDraws: 81`, `maxTriangles: 164105`, zero page errors). Active-play compact bounds at `320 × 180` (100% text) and `640 × 360` (150% text) showed zero overlaps and zero clipping during both reading and diving, and the 22 m dive lamp visibly illuminated the deep rock and bench ahead (`intensity: 0 → 95`, `power: 0 → 298.5` at the exact same `-19.18 m` vantage). I then built `T-M4-A4-10` on stacked PR `#349` (`solo/T-M4-A4-10-ruins-seabed`), dressing the second-region seabed route with instanced shelf plates and pale sea-glass benthic clusters (`+2` draws in the second region, `0` at spawn). Merging `#346`–`#349` into `main` remains held pending fresh direct authorization for protected-branch squashes.

## Done this session

- Verified `#346` (`8d01d72`), `#347` (`df01adb`), and `#348` (`490df92`): all three are ready for review, `CLEAN`/`MERGEABLE`, 12/12 CI green, and Vercel green. Preserved the protected-branch authorization hold (did not squash into `main`).
- Ran `npm run check` on integrated `#348` (`490df92`): 116 test files, 461 passed, 1 skipped, `4.34 MB` initial gzip.
- Ran the unchanged `tests/route/first-journey.spec.ts` (`--workers=1`) against the `#348` production build: passed in 7.8 minutes (`15` distinct moments displayed on low, `maxDraws: 81`, `maxTriangles: 164105`, zero page errors).
- Verified active-play HUD bounds on `#348` (`0.0.1+490df92`):
  - Reading: `320 × 180` (100% text, gap `9.6 px`) and `640 × 360` (150% text, gap `35.2 px`) — zero overlaps, zero clipping, zero offscreen panels.
  - Diving (pointer lock): `320 × 180` (100% text) and `640 × 360` (150% text) — zero goal/gear overlaps, zero offscreen panels.
  - Note: `320 × 180` combined with `150%` text overflows `.route-goal` upward (`top: -51.2 px`) due to extreme text height in a 180 px window.
- Verified direct before/after 22 m dive lamp terrain readability at `[0, -19.18, -214]`: `survey-lamp` switched from `visible: false, intensity: 0` to `visible: true, intensity: 95, power: 298.5, distance: 22`, visibly lighting the right wall, arch, and seabed bench ahead.
- Verified public Vercel deployment (`https://beyond-the-known-smoky.vercel.app`): `window.__BTK_STATUS__.version` is `0.0.1+0afb716`, fresh start reached opening and 1 visible goal with 0 page errors.
- Completed individual visual reference review for Submerged Ruins (`GAME_DESIGN_LIBRARY.md`: Deep Twisty Bridges, Jellyshroom Caves, Adaptive Measures, NMS The Abyss) plus two bundle game frames (`games/abzu-03.jpg`, `games/abzu-05.jpg`) and two bundle photos (`photos/kelp-forest-02.jpg`, `photos/basalt-columns-03.jpg`).
- Built `T-M4-A4-10` in PR `#349` (`solo/T-M4-A4-10-ruins-seabed` based on `#348`): added `src/rendering/materials/ruins-seabed.ts` (`attachRuinsSeabed`), wired into `src/main.ts`, with unit test `src/rendering/materials/ruins-seabed.test.ts`, browser test `tests/e2e/ruins-seabed.spec.ts`, and spoiler-free before/after screenshots (`tests/evidence/ruins-seabed-before.png`, `tests/evidence/ruins-seabed-after.png`). `npm run check` (117 files, 463 passed, `4.34 MB` gzip) and `tests/e2e/ruins-seabed.spec.ts` passed (`draws: 50 → 52`, `triangles: 62,310 → 74,046` in second region; `0` added draws at spawn).

## In progress (exactly where I stopped)

1. Fetch `main` and `solo/*` refs. Read `docs/project/handoffs/SOLO.md` on `origin/solo/T-M4-A4-10-ruins-seabed` (or `main` if landed).
2. Exact open PR merge order (all ready for review; no auto-merge):
   - `#346` `solo/T-M3-A6-22-reading-space` (`8d01d72`) → `main` (12/12 CI + Vercel green)
   - `#347` `solo/T-M4-A1-08-water-light` (`df01adb`) → `#346` (12/12 CI + Vercel green)
   - `#348` `solo/T-M3-A6-23-reader-pacing` (`490df92`) → `#347` (12/12 CI + Vercel green)
   - `#349` `solo/T-M4-A4-10-ruins-seabed` → `#348` (game commit `4d0a84b` + this handoff commit; verify 12/12 CI + Vercel on final tip)
3. Once the creative director grants fresh direct authorization to squash-merge into `main` (or merges `#346`–`#349`), verify the new live Vercel deployment (`window.__BTK_STATUS__.version`) and run the unchanged live `tests/route/first-journey.spec.ts` against the matching deployed revision.
4. Continue M4 in lane order under D-034 (next ready player-facing tasks: `T-M2-A5-34` feel pass at spawn, `T-M2-A2-35` spawn area polish, `T-M4-A1-03` hitch hunt on slice route).

## Blocked / waiting on

- Protected-branch squash merges into `main` (`#346` → `#347` → `#348` → `#349`) are held pending fresh direct authorization from the creative director. Leave the PRs ready in order and do not force-push `main`.
- Matching live Vercel journey on the `#346`–`#349` stack waits for those PRs to land on `main`.
- Independent blind playtest (M3 #7 duration/comprehension) and real laptop hardware frame-rate verification (M3 #8 / D-018) require the creative director's hardware.

## Decisions I made (and proposals opened)

- No new decisions, assets, stable IDs, dependencies or contract changes. D-031 keeps `#346`–`#349` in review until they land on `main`.

## Known problems

- `main` (`0afb716`) fails `format:check` on the D-049 table in `docs/project/DECISIONS.md`; `#346` already fixes it.
- At the extreme corner case of `320 × 180` with `150%` text scale simultaneously, `.route-goal` overflows the top of the 180 px viewport (`320 × 180` at `100%` and `640 × 360` at `150%` are both clean).
- Software WebGL cannot verify the laptop 30 FPS hardware budget (M3 #8).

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
Fetch before assuming this is current. The exact merge order is:
1. #346 solo/T-M3-A6-22-reading-space (8d01d72) -> main (12/12 CI + Vercel green)
2. #347 solo/T-M4-A1-08-water-light (df01adb) -> #346 (12/12 CI + Vercel green)
3. #348 solo/T-M3-A6-23-reader-pacing (490df92) -> #347 (12/12 CI + Vercel green)
4. #349 solo/T-M4-A4-10-ruins-seabed (4d0a84b + final handoff) -> #348 (verify 12/12 CI + Vercel)
All four are ready for review. No auto-merge.
Automatic approval review previously rejected squashing #346 into main
without explicit authorization for that exact protected-branch action.
Respect that decision: only attempt the merge with fresh direct
authorization. Verify the new main tree after each squash. Merge the
verified squash ancestry into the child without losing newer changes,
then retarget to main and require green checks on that exact revision.
Never merge a draft or red PR. Leave the order for me if blocked.

On the integrated #348 build (0.0.1+490df92), the unchanged local
tests/route/first-journey.spec.ts passed in 7.8 minutes (15 distinct
moments on low, maxDraws 81, maxTriangles 164105, zero page errors).
Active-play compact bounds at 320 x 180 (100% text) and 640 x 360
(150% text) had zero overlaps and zero clipping during both reading
and diving. Direct before/after verification of the 22 m dive lamp at
the same -19.18 m vantage confirmed intensity 0 -> 95 (power 298.5)
and visible illumination of the wall, arch and seabed bench ahead.
Public https://beyond-the-known-smoky.vercel.app served 0.0.1+0afb716
with a clean fresh start and 0 page errors.
#349 adds instanced stepped seabed shelf plates and pale sea-glass
benthic clusters along the second-region story route (+2 draws in the
second region, 0 at spawn; before/after screenshots in PR #349).
Once #346-#349 land on main, verify the matching live Vercel revision
with the unchanged full journey. An independent blind run and real
laptop performance are still needed.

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
origin/solo/T-M4-A4-10-ruins-seabed first, or on main if it landed.
Check #346, #347, #348 and #349 by head across all states, then validate
head SHA, base, draft state, all 12 jobs, retries and Vercel for each.
Skip merged work. Check retry history by run and SHA. Only retry a
new failed browser job once. Preserve #315 and #336.

Verify window.__BTK_STATUS__.version on the public URL and check a
fresh start. Once #346-#349 land on main, repeat npm run check and the
unchanged full route on the matching live deployment (temporary
Playwright config with the same Chromium options, testDir tests/route,
live baseURL, no webServer, one worker). Keep the original spec and
simulation untouched.

Continue M4 in lane order under D-034 (next ready player-facing tasks:
T-M2-A5-34 feel pass at spawn, T-M2-A2-35 spawn area polish, T-M4-A1-03
frame pacing and hitch hunt on the slice route). Complete individual
GAME_DESIGN_LIBRARY.md image review before any visual work. Keep blind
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
