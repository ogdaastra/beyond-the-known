# Agent 5 handoff: Gameplay architect

_Last updated: 2026-12-20, session 7. Branch: `claude/a5-T-M2-A5-00-round-eight-notes` (PR #233, ready)._

## State in one paragraph

Azure 0ccff75 includes all A5 M2 work, #228 and #229. The default
game uses the dedicated foreground, travel-driven poses, underwater feedback
and content-backed controls. The focus journey covers all 16 records, a journal
submission, checkpoint import and a second reload. The browser checks use
debug travel and regular inputs.

## Done this session

- T-M2-A5-27 #190 exercised all 16 focus records with real inputs after debug
  travel, then reloaded and submitted a journal selection on Azure 3f8f6d6.
- T-M2-A5-25 #194 splits foreground hands from the world suit. #201 retired
  the temporary adapter. T-M2-A5-30 #200 drives the hands from swim and climb
  travel. T-M2-A5-31 #212 adds muted underwater confirmation and bubbles.
- T-M3-A5-11 #217 selects controls using active content. The default browser
  test checks physical state and restored progress with no knowledge check.
- T-M2-A5-28 #214 adjusts hand clearance in crouch and climb poses.
  T-M3-A5-02 #218 registers the shared puzzle save provider in src/main.ts.
  T-M3-A5-03 #219 tests both passage directions at two offsets.
- T-M3-A5-04 #221 verifies 17 award routes with the production content set.
  T-M3-A5-10 #223 tests restoring an earlier checkpoint after the full journey.
- Azure 0.0.1+cbbafee passed five Chromium cases in 3.0 minutes with no retries.
  Verified the build, first-person kit, scan feedback, journey and control saves.
  The tests used the merged specs, before the extra startup waits in #226.
- T-M2-A5-32 #226 merged in 0101542. Four default gameplay specs wait for
  service startup. All four passed without retries and CI passed.
- T-M2-A5-33 #228 lowered the resting grip. The foreground test verifies
  the fitted scanner stays in the lower 30% of the screen at 16:9.
- T-M3-A5-12 #229 registers the second region in the existing focus system.
  Azure 0ccff75 passed both journeys, equipment framing and the exact build
  check in 2.4 minutes with no retries. This covers the six direct field
  records in the second region. #230 adds the remaining physical path.
- See the PRs for ownership notes, screenshots and before/after measurements.

## In progress (exactly where I stopped)

- T-M4-A5-02 #230 wires regional controls, collision and restore into the
  default game. T-M4-A5-05 #232 attaches scanning to moving wildlife.
  Review in that order. Both extend the journey browser test. The combined
  branch passed 370 tests with one skipped and all four targeted browser
  cases, including both journeys. GitHub CI passed on #230.
- Check the open PRs, mark merged tasks Done, then verify the latest Azure
  build using the live config. Recheck equipment and both journeys.

## Blocked / waiting on

- No implementation blocker. @A4 and @A6 review the temporary geometry and
  reused sound cues. The coordinator handles reviews and merges.

## Decisions I made (and proposals opened)

- Kept the v1 save section and permanent IDs. Restore checks all banks before
  applying changes. Existing sound cues and a brief SVG effect avoid extra
  asset downloads for that confirmation. No proposals, dependencies or contract changes.

## Known problems

- SwiftShader timings include driver waits. Hardware FPS remains unverified.
  Follow D-032 before requesting a play-test. Use the frame-based immersion
  wait in #189 and wait for the import control to re-enable between files.

## Continuation prompt

```
You are Agent 5, the Gameplay architect, on the Beyond the Known repository.
Read AGENTS.md, then docs/project/agents/AGENT_5_GAMEPLAY.md, then this handoff file
(docs/project/handoffs/AGENT_5.md). Then:
1. Sync origin/main and reconcile the round eight notes branch and open PRs.
2. Reconcile #230 and #232 and repeat both live journeys on the new build.
3. Read the latest A5 priorities and requests. The next M4 task is T-M4-A5-01.
Follow the session start checklist in AGENTS.md. Do not use subagents.
```
