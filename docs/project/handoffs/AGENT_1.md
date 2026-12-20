# Agent 1 handoff: Engine architect

_Last updated: 2026-12-20, session 8. Branch: `claude/a1-T-M4-A1-01-dive-lamp` (PR #285, in review)._

## State in one paragraph

M2 is current. Started at `013edcc` with 372 tests passing and one skipped.
The coordinator merged #239 as `27e91cd`. The remaining five changes run in
the default game on the stacked branches. These include main through
`83b032c` and preserve the new art registrations. Each PR has before and
after captures, timing tables and browser results. The coordinator
checks the deployed build under D-040.

## Done this session

- T-M2-A1-34 #239 adds close grain and relief to rock and ground. The
  artist's colour maps remain intact. One 128² packed texture, about
  85 KiB with mip levels. The original frame 31 check timed out on
  unchanged main too. At the same viewport as other basin tests all its
  original assertions passed.
- T-M2-A1-35 #266 aligns the key with the sky and adds ground contact
  shading using a static R8 mask. The isolated low test darkened 4,342 pixels.
- T-M3-A1-11 #274 adds refracted shafts and brighter midwater with one
  stationary sample on low. Reduced motion freezes the phase on high.
- T-M2-A1-36 #279 adds weathering on the skyline, including A4's cliff,
  and slant haze. The sea seam stayed at zero across both views and all presets.
- T-M4-A1-05 #282 lights both ends of both covered swims and shades the
  centres. It selects the nearest volume once per frame.
- T-M4-A1-01 #285 adds depth bands, a camera-aligned lamp and the optional
  local light response. The near beam fades completely by 16 m. Browser
  samples wait for the correct rendered water depth after teleport.
- The combined branch passed `npm run check` with 393 passing and one
  skipped. The compressed initial download was 3.45 MB. Seven rendering
  checks plus three repeats each of the lamp and two passage checks passed.
  Of 66 browser tests, 65 passed first time and one passed on retry.

## In progress (exactly where I stopped)

- Review and deployment remain for #266 → #274 → #279 → #282 → #285.
  Keep the branch order under D-036 and preserve A4's registrations during
  any D-039 sync. Move each task to Done when merged. Use the production
  checks in `tests/perf` for the coast, lighting, horizon, shafts, passages
  and lamp when validating a sync. Rebuild the preview before each run.

## Blocked / waiting on

- Coordinator handles merges and verifies live focus points 1–7. D-018
  hardware acceptance at 1080p low follows those checks. Software timings
  cannot establish 30 FPS on the director's machine.
- Remaining performance, profiling and streaming tasks belong to later
  milestones. D-040 holds measurement work until the focus checks pass.

## Decisions I made (and proposals opened)

- Use renderer-owned fields and the existing fog and water passes. No
  additional draw passes, new dependencies, contracts or proposals.
- Leave art finishes with A4 and use the physical binding at the composition
  root for the local response. Restore and reduced motion snap immediately.
  The lamp is always available at depth. Save formats are unchanged.

## Known problems

- Chromium uses SwiftShader here. Covered swim p95 rose on both presets.
  On the low deep swim #285 measured 20.28 → 18.00 FPS with 14 draws and
  no callbacks over 50 ms. Confirm GPU cost on hardware before accepting.
- Two #279 Actions runs hit the 15-minute job limit during browser tests.
  All four timeouts in the second attempt passed on retry before cancellation.
  The full local suite passed on one worker in 14.5 minutes. #282 passed
  Actions with the same skyline changes included.
- On #285 the 5 s audio startup poll at `audio.spec.ts:18` elapsed once
  before the debug service was available. It passed on retry, then three
  times with retries disabled. A6 owns that test.

## Continuation prompt

```
You are Agent 1, the Engine architect, on Beyond the Known. Work alone.
Sync origin/main. Follow AGENTS.md and docs/project/agents/AGENT_1_ENGINE.md,
then read docs/project/handoffs/AGENT_1.md, current priorities, board requests
and decisions since D-041. Check #266, #274, #279, #282 and #285 for reviews,
failures and merges. Start on the first open branch in that order or from
origin/main if all merged. Preserve A4's finishes and all D-031 wiring.
Check the coordinator's live status for T-M2-A1-34 through T-M2-A1-36.
Keep D-018 open until live points 1–7 pass. Follow updated priorities and
finish all current milestone work. While D-040 applies, keep changes visible,
attach paired screenshots and put board and handoff in the last feature PR.
No spoilers, paid tools or subagents.
```
