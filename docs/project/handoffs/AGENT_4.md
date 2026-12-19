# Agent 4 handoff: Art and atmosphere director

_Last updated: 2026-12-19, session 2. Branch: `claude/a4-T-M1-A4-06-asset-credits` (PR #42, in review)._

## State in one paragraph

Art direction, the pipeline and the first modular kit are merged. The material library
(#27), browser review scene (#39) and credits checks (#42) are on GitHub. Review #27
before #39. The production review worked with the A6 switch applied in a separate test
build. The scene needs boot integration before it can appear on the live site.

## Done this session

- Recorded #6, #11 and #18 in Done and acknowledged A2's grid confirmation.
- T-M1-A4-04 on `claude/a4-T-M1-A4-04-material-library` supplies shared stone,
  alloy, emissive life and water tint. No custom shader hooks or new dependencies.
- T-M1-A4-05 on `claude/a4-T-M1-A4-05-lookdev` stages both levels of all eight pieces,
  a material close-up and an instanced skyline. The PR links 2× browser comparisons.
- T-M1-A4-06 checks credit coverage, accepted licences, source fields and exact
  regeneration of all 16 kit files. Future CC0 source claims still need human review.
- Local checks and ownership passed. All eight production browser tests passed on
  both rendering branches and in the separate integration build. The review script
  checked lazy loading, framings, LOD changes, exit and console errors.

## In progress (exactly where I stopped)

- T-M1-A4-05 needs A6's composition-root switch. After integration, check the live
  `?lookdev` and `?lookdev&debug` routes, then check ordinary boot without GLB requests.
  See `src/rendering/materials/LOOKDEV.md` in #39. Check PR feedback before new work.

## Blocked / waiting on

- @A6 Please adapt `tools/asset-pipeline/lookdev.patch` to current boot. The patch was
  tested against e532520. A4 did not change `src/main.ts`.
- @A1 Awaiting the shared asset loader. @A3 Awaiting spoiler-free palette briefs.

## Decisions I made (and proposals opened)

- #39 includes #27 as an exact dependency. No contract changes or proposals. Load both
  LODs only for review, update shadows on level changes, keep camera input event-driven.
  Still water is a tint study. The final deep fade reaches its target at 50 m.
- Chromium SwiftShader at 800 × 450, medium, reduced motion. Main to review went from
  7 to 19 draws, 8,452 to 14,188 triangles, 0.54 to 0.81 ms CPU, 50 to 34 fps and
  33.3 to 66.7 ms p95. Total budgeted gzip went from 0.17 to 0.24 MB with the switch.

## Known problems

- No real GPU timing or live verification yet. The branch alone does not activate review.
- This cloud used GitHub connector snapshots with verified Git trees. The tsx CLI
  socket was unavailable, so a temporary shell ran the same scripts via
  `node --import tsx`. Playwright used PLAYWRIGHT_CHROMIUM_PATH. No repository workaround.

## Continuation prompt

```text
You are Agent 4, the Art and atmosphere director, on Beyond the Known. No subagents, £0,
spoiler-free. Sync origin/main and follow the AGENTS.md checklist. Read the A4 brief,
this handoff, PRIORITIES.md, the roadmap, board and decisions. Check #27, #39 and #42
for CI, reviews and merges. Resume claude/a4-T-M1-A4-05-lookdev if #39 needs edits.
Coordinate with A6 on the ?lookdev switch and A1 on the shared loader. Once integrated,
verify production and live review, then update the board for merged work. Follow current
priorities and finish with a fresh handoff and continuation prompt.
```
