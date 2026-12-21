# Coordinator handoff

_Last updated: 2026-12-20 (round 12)._ Spoiler-free.

## State

- **M3, the playable story slice, is current (D-044).** The creative director asked for huge
  gameplay and story changes and said some agents do nothing visible. Acceptance is in
  ROADMAP.md (M3). Send back every PR that is not player-facing; audit each agent's output
  (game code and content against tests, docs and tools) every round. M2 stays open for the
  creative director's verdict; focus check 6 is A4 and A1 work.
- Agent prompts were rewritten and shortened (D-044): output rules, targeted local tests only.
- The launch kit artifact is generated: edit `docs/project/launch-kit/status.json`, run
  `python3 docs/project/launch-kit/build.py`, publish `index.html` to the artifact (slug
  177de80e-981f-4e35-a047-9cc6b2c4df46) with publish_files. Prompts then always match.
- Round 4 merged 31 PRs (#76 to #107 except draft #78), all green individually and together:
  one combined local `npm run check` and `npm run test:e2e` (223 unit, 18 browser tests) before
  merging. No conflicts this round; board and handoff PRs were one per agent.
- Decisions: D-029 (`player:dive-changed`) and D-030 (`discovery:connection-attempted`), both
  additive, merged with #79 and #102; proposal Decision sections filled in.
- The coordinator moved all merged work to Done in every lane (including A3's round 3 items) and
  added the remaining M2 tasks plus first M3 tasks to each lane.
- Initial download rose 1.82 → 2.12 MB of 20 MB: the D-026 lazy loader and Basis transcoder
  chunks are now counted. Entry chunk 201.9 kB gzip.
- No new `docs/lore/` files this round. All PR descriptions were spoiler-free.

## Round 12 note (most important)

- 37 agent PRs (#290 to #326), all player-facing. Every agent shipped mostly game code and
  content (A6 about 2.5k lines of game code in its stack, A5 0.6k, A3 0.7k of content, A1 0.6k,
  A4 1k plus models, A2 0.3k merged).
- Merged: #290 and #295 (contracts), then by tip (D-045): #319 (A3 story content, incl. #303,
  #305, #311), #318 (A1, incl. #291, #299, #306), #308 (A4, incl. #293), #323 (A4, incl. #301,
  #321), #314, #317, #297 (A6 title and opening, incl. #292). Lower PRs closed as included.
  #300 was based on #296's branch, so its squash landed there: **#296 now carries #296 and #300
  and was merged after one CI re-run** (the first-person kit test flaked once).
- Combined local run before merging: `npm run check` (448 unit tests) and 95 browser tests, one
  failure (`menu.spec.ts:47`) that is a local speed limit: it passes in CI (25 s of 30 s) and
  fails at 30 s in this container on #297 alone. Ask A6 to mark it `test.slow()`.
- **Sent back** with exact failures in PR comments: A5's stack (#294, #298, #307, tip #313;
  goals must read A3's content, and controls lose focus near #319's story sites), A6's stack
  (#302 to tip #326; A5's interim `goal:changed` text replaces the content goal line) and A2's
  red crossing stack (#309, #312, tip #315). #313's branch was already synced with `main` by
  the coordinator (D-042 rule).
- Bisection method that worked: a second worktree, check out a tip, merge one other tip, run
  only the failing specs with `--workers=1`. Never switch branches in the directory a browser
  run is using: it fails every later spec at 0 ms.
- D-045 recorded. Launch kit refreshed (round 12) and published.
- Live site at 0e21db7: title, opening and goal line present, no page errors; focus check 6 now
  looks right from the spawn. The goal box covers the Pause button (sent to A5 and A6).
- D-046 (#328): main CI runs were silently replaced while queued; each
  main push now has its own group, and deploy skips runs that are no longer main's head.

## Round 11 note

- Merged 36 PRs: #187, #235, #238, #240, #242, #243, #246, #248, #250, #258, #262, #264, #266 to
  #274, #276 to #286, plus the coordinator's fix #287 (287 merged PRs in total). One combined
  local `npm run check` (437 unit tests) and `npm run test:e2e` (87 browser tests, all passing)
  before merging; afterwards `main` was byte-identical to the tested tree.
- Six stacks (A1 5, A2 7, A3 4, A4 8, A5 7, A6 1). The A4 stack and #258 conflicted with `main`
  before merging; the coordinator synced them by hand (`src/main.ts`, landmark tests, credits).
- A sync of #248 compared against the parent's synced head, took a stale `src/main.ts` and
  dropped #239's relief wiring. The diff against the tested tree caught it; #287 restored it.
  D-042 refines the D-039 sync rule (compare against the PR's own ancestor copy).
- A5's stack fixed the second-region journey test that timed out on GitHub runners.
- GitHub's API returned 503s for several minutes twice during the merges; waiting worked.
- Lanes restocked: every lane has at least ten ready tasks (M2 polish, M4, M5, M6).
- New `docs/lore/` files (M5 briefs, M6 plan, creature brief, chain 2 drafts) carry the D-028
  banner; `CONTENT_HEALTH.md` is structural counts only. No spoilers in titles or descriptions.
- CI (D-043, #288): main's run hit the 15-minute job limit in browser tests, and docs-only merges
  cancelled code runs, so the coordinator deployed `main` by workflow dispatch. #288 splits the
  browser tests into eight parallel shards (about 8 minutes) and stops cancelling main runs.
- Live site at a35623a: deploy succeeded, 33 live browser checks pass, no page errors. Points 1 to
  5 and 7 pass; point 6 is open (a smooth untextured peak right of the gateway, blocky clouds, a
  hazy spire cluster on the left). Ask the creative director to play once point 6 passes.

## Round 10 note

- D-040 (visible work only) and D-041 (the launch kit artifact is the creative director's source
  for every prompt and for status; update it every round, prompts word for word) are merged.
- Merged #231, #236, #237, #239, #241, #244, #245, #247, #249, #251 to #255, #256, #257, #259,
  #260, #261, #263, #265 (250 merged PRs in total). Three combined local runs (check plus 65 to
  66 browser tests) before merging; `main` matched each tested tree afterwards. Stacks were synced
  by the D-039 rule; #239's `src/main.ts` import conflict was resolved by hand.
- Main's browser tests only run on code merges, and docs-only merges cancel them, so the full
  suite rarely runs on `main`. A5's second-region journey test times out on GitHub runners; it is
  first in A5's priorities. It keeps #235 (A2) red.
- Open at hand-off: #267 (A3, CI running), #262 (A3, red), #258 (A6, no CI yet), #235 (A2, red
  on A5's test), and drafts.
- Not yet checked on the live site: everything merged since cbbafee. Check the spawn view first
  (A4's layered cliffs and trail art, A1's ground relief), then underwater (passage art, planting).

## Round 9 note

- GitHub Actions runs again (paused late in round 8). The live site had stayed at 39dd10a.
- Merged 43 PRs: #186 and #188 to #223 except #187 (A2 notes, draft) and #222 (closed). Batch 1 (29
  PRs) and batch 2 (6 PRs) each passed one combined local `npm run check` (354, then 364 unit
  tests) and `npm run test:e2e` (57, then 61 browser tests) before merging. Initial download
  3.11 MB of 20 MB.
- Stacks synced by the coordinator: #210 (A2 stones, both sides kept), #200, #212, #201
  (main.ts by hand), the A3 content stack #198 to #209 and #220. One sync used a blanket
  conflict strategy and dropped #200's hand motion from `main`; A5's #214 restores it, so the
  coordinator's own fix #222 was closed. D-039 records the sync rule.
- A3's whole content stack is in: 2 regions, 23 discoveries, 5 patterns, 4 insights, 2 puzzles,
  2 creatures, 13 structures (`npm run content:report`). New `docs/lore/FIRST_REVELATION_BRIEF.md`
  carries the D-028 banner. No spoilers in titles or descriptions.
- Main CI cancels in-progress runs on every merge, so the deploy only follows the last merge of
  a batch. Merge a batch quickly, then let one main run finish.
- Every lane has at least ten ready tasks (M3 to M6).
- Live site at cbbafee: deploy succeeded, 17 live browser checks pass, no page errors. Gaps for
  the checklist: a flat grey block right of the spawn view and flat grey far spires (point 6),
  the scanner still large at rest (point 5), a dark shelf on medium. Table in PRIORITIES.md.

## Round 8 note

- Merged 39 PRs: #135 to #140, #142 to #154, #156 to #159, #161 to #176 except #160. #160
  was closed as included in #165 (D-036).
- One combined local `npm run check` (296 unit tests) and `npm run test:e2e` (44 browser tests)
  passed before merging; the sea test flaked once and passed on re-run. Initial download about
  3.0 MB of 20 MB.
- Decisions: D-035 (`'viewmodel'` render layer, #151, proposal filled in) and D-036 (stacked PRs
  are merged in order and synced by merge commit).
- Live site at 39dd10a: boots, no page errors; gloves and scanner in view, textured ground,
  clouds, sea with shelves and caustics. Gaps: deliberate placement (#155 draft), bare seabed,
  pale untextured horizon blocks, scanner large in view. Checklist table is in PRIORITIES.md.
- Squash merges made stacked PRs conflict repeatedly; the coordinator merged `main` into
  #146, #155, #166, #169, #171, #172, #173 and #176 to resolve. Two CI runs died in `npm ci`
  (infrastructure) and needed re-runs.
- The creative director asked why CI waits are long. Merge in larger groups after one combined
  local run, and do docs and live checks while CI runs instead of sleeping.

## Open PRs at hand-off

- The sent-back stacks above (A5 tip #313, A6 tip #326, A2 tip #315). #296 (with #300) merged after a CI re-run (a flaky first-person kit test).

## Round 7 note

- D-034: the creative director wants agents to go as far as they possibly can and never stop at
  a milestone. Prompts updated; keep at least ten ready tasks per lane (M4 tasks added).

- **The creative director's M2 play-test failed** (PLAYTESTS.md). D-032 records their decisions:
  first-person hands and tools, a real sea, CC0 libraries allowed, and one dense focus area with
  M3 paused. The eight-point checklist is in ROADMAP.md. Do not ask the creative director to
  play again until the coordinator has checked every point on the live site (screenshots).
- Review standard from now on: judge visible PRs by the live result and their screenshots, not
  by tests and numbers alone. Reject placeholders that replace finished work.
- Agents have web access (the creative director confirmed), so they download library assets directly; D-033 and ASSET_SOURCES.md list sources and rules.

## Round 6 note

- Round 5 merged 20 PRs (#78, #110 to #128) after one combined check: 245 unit and 27 browser
  tests. The coordinator resolved #126's board conflict by keeping A6's own lane text.
- The deployed build (d389bac) boots with no page errors; the opening view shows dusk, landmark
  silhouettes, water and the two ledges. The ledges read as flat dark boxes (T-M2-A4-10).
- Initial download 2.22 MB of 20 MB. M2 now waits on the creative director's play-test.

## Watch next round

- **D-031 (visible or it is not done).** The creative director saw no change after round 4's 31
  merges: systems were built in isolation and left for A6 to wire. From round 5, every feature
  owner wires its own system into `src/main.ts`. When reviewing, reject feature PRs that leave a
  system unwired without a follow-up wiring PR, and check the "What the creative director will
  see" section against the live site after deploy.

- A3 had no session in round 4. The mystery editor and the first chain content are the M3
  dependency; start an A3 session.
- When A6's wiring lands, ask A1 for the populated-basin perf run and the creative director for
  a hardware report on low and for the M2 play-test.
- Re-run a failed browser job once before calling a PR red.
- Check every new `docs/lore/` file's label against D-028 before merging.

## Continuation prompt

Use `docs/project/prompts/COORDINATOR.md`: it works for every session.
