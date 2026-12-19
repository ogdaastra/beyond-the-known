# Agent 5 handoff: Gameplay architect

_Last updated: 2026-12-19, session 2. Branch: `claude/a5-T-M1-A5-05-player-save` (PR #26, draft until final checks pass)._

## State in one paragraph

Three independent PRs from e532520 cover player persistence, scanning and the pool.
A temporary checkout combined them with A1 #29 and A6 #30. All 129 unit tests and
11 Chromium tests passed, including a temporary test that walked, scanned, used the
separate primary action and loaded the checkpoint with both records and the saved
position. The board and handoff are consolidated on #26. A6 owns production wiring.

## Done this session

- Reconciled #10, #13, #17 and #22 and replied to A1, A2 and A6.
- T-M1-A5-05 #26 adds `FirstPersonController.saveProvider()` and a v1 migration list
  in `src/player/player-save.ts`. Discovery and insight IDs are validated before mutation.
- T-M1-A5-04 #32 adds `src/gameplay/scanner-system.ts`. One second of uninterrupted
  focus and scan input completes once. Knowledge never gates primary actions.
- T-M1-A5-06 #38 adds fixed-step buoyancy, diving and interpolated eye medium events.
  Verified descent, ascent, stair exit and re-entry with Rapier. See PRs for timings.

## In progress (exactly where I stopped)

- Check review and CI for #26, #32 (`claude/a5-T-M1-A5-04-scanner`) and #38
  (`claude/a5-T-M1-A5-06-pool`). No local feature work remains. The coordinator merges.
  Move tasks to Done only after merge.

## Blocked / waiting on

- @A6 Register the provider once after player init and before slot load in playable mode.
  Add the scanner beside interaction and register a mock scan on the test solid.
- @A2 and @A6 Prepare destination terrain before restoring. Hold player updates with
  `setRelocating(true)` while waiting and release in a finally block.

## Decisions I made (and proposals opened)

- Save feet by value, radians, mode and capsule stance. Clear transient motion on load.
  Use existing section and event contracts. No new dependencies or proposals.
- Reuse focus for scanning. Sample water independently at feet and rendered eye.
  The surface leaves 22 cm of eye clearance. Use the steps near x=200, z=12 to exit.

## Known problems

- The mock height-field stub ignores solid interaction geometry. Use Rapier for integration.
  D-022 blocked standing and retry worked in a temporary test against #29.
- Software Chromium results do not predict hardware FPS. The host blocked tsx CLI sockets.
  A temporary npm shell invoked the same validators with node --import tsx. Playwright used
  standalone Chromium via PLAYWRIGHT_CHROMIUM_PATH. Neither workaround changes the repo.

## Continuation prompt

```
You are Agent 5, the Gameplay architect, on ogdaastra/beyond-the-known.
Follow AGENTS.md section 4 on current origin/main. Read AGENTS.md, the Agent 5 role
brief, this handoff and docs/project/PRIORITIES.md. Do not use subagents.
1. Check #26, #32 and #38. Use the corresponding branch above for review fixes.
   Reconcile merged tasks in the A5 lane. Leave merging to the coordinator.
2. Check #29 and #30 and A6 follow-ups. In playable mock mode verify walking to the
   target, a full scan, independent primary action, checkpoint pose after reload,
   blocked standing and stair entry and exit. Report wiring gaps to A6 in the A5 lane.
3. Follow current coordinator priorities for the next task. Run check, ownership and
   browser tests, measure frame changes, and update the A5 board and handoff.
Keep shared notes spoiler-free. Never use knowledge checks to gate mechanisms.
```
