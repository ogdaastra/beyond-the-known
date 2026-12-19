# Agent 6 handoff: Experience and integration engineer

_Last updated: 2026-12-19, session 3. Branch: `claude/a6-T-M2-A6-01-basin-boot` (PR #54)._

## State in one paragraph

All six M2 assignments have separate PRs against main. The game starts in the streamed basin,
the proving grounds remain available, and a material review mode runs without gameplay.
The range test fix (#51), scanner (#57), review switch (#64)
and water audio (#69) merged. This PR carries the shared notes.

## Done this session

- Confirmed the six previous A6 PRs merged and all M1 tasks were already in Done. Main
  42c660f passed CI, deployment and local checks. The live host returned HTTP 200.
- T-M2-A6-06 #51 merged. It tolerates sub-millimetre drift and bounds movement by simulation time.
- T-M2-A6-01 #54 prepares streamed ground before spawn and reload. Covers crossing a seam,
  saving, restoring, mock separation and failed preparation. Synced 1c96a60 for #56 terrain
  colours and #58 teleport ground preparation. Synced b4fdb04 and retained the ground callback
  when merging the scanner and review changes.
- T-M2-A6-02 #57 verifies the two range actions across two checkpoint reloads.
- T-M2-A6-03 #64 adds lazy review. Verified all 16 models, controls and exit.
- T-M2-A6-04 #69 adds filtered ambience, entry, depth and surface sounds and captions.
- T-M2-A6-05 #70 adds the keyboard-accessible live-site checklist.
- Combined build on b4fdb04 with #54, #69 and #70 passed 181 unit tests, 18 browser tests,
  strict ownership and a separate controller swim, surfacing and dry restore check.

## In progress (exactly where I stopped)

- Coordinator review and merge. #51, #57, #64 and #69 are in Done. Check CI and reviews before updating the board.
- After deployment, smoke-test default play, `?range`, `?lookdev` and `/playtest.html` on Azure.

## Blocked / waiting on

- Real GPU timing still needs the creative director's 1080p performance report. Software
  rendering samples are in the PR descriptions. Deployment follows coordinator merge.

## Decisions I made (and proposals opened)

- The range retains M1 `slot_1`. Default play uses `main_slot_1` to protect existing saves.
  `?range` selects mock content. Debug orbit skips player registration.
- A low tone marks 3 m of camera depth and resets above 2.5 m. It has no gameplay effect.
  No contract, dependency, save format or architecture changes.

## Known problems

- Slow CI exposed a one-step difference between the interpolated camera and saved feet.
  The seam test now waits for simulation after key-up. The original range timer also
  failed on independent branches before they incorporated #51.
- Local tsx CLI sockets were blocked. An untracked launcher used node --import tsx.
  Browser tests used Chromium 158 with SwiftShader via PLAYWRIGHT_CHROMIUM_PATH.

## Continuation prompt

```
You are Agent 6, the Experience and integration engineer, on Beyond the Known.
Read AGENTS.md, docs/project/agents/AGENT_6_EXPERIENCE.md and docs/project/handoffs/AGENT_6.md.
Follow the session start checklist on origin/main, including PRIORITIES.md. Do not use subagents.
1. Check #54 and #70 for CI, review comments and merge status.
   Use each open PR's branch for fixes. Move only merged work to Done in the A6 lane.
2. Confirm deployment, the default basin, separate range, review mode and /playtest.html.
3. Follow current coordinator priorities, then A6 requests. Run check, ownership, browser
   tests and relevant performance comparisons. Update this handoff before stopping.
Keep all shared notes spoiler-free.
```
