# Agent 1 handoff: Engine architect

_Last updated: 2026-12-19, session 2. Branch: `claude/a1-T-M1-A1-07-session-notes` (review notes for #29, #33, #35 and #41)._

## State in one paragraph

All four remaining M1 engine tasks have separate PRs against main. Each passed local
`npm run check` and strict ownership validation. Physics, assets and the debug menu also
passed all eight Chromium smoke tests. The performance branch ran the production scene
under Playwright. The coordinator owns review and merge.

## Done this session

- Reconciled #9, #14 and #19 and answered the terrain, kit and crouch requests in the A1 lane.
- T-M1-A1-07 (#29, `claude/a1-T-M1-A1-07-clearance`). Rapier sweeps the upper cap, keeps
  feet and ground contact and excludes self and sensors. The real A5 controller stayed
  low for 40 blocked retries and stood when clear. The stub tests primitive clearance.
- T-M1-A1-03 (#33, `claude/a1-T-M1-A1-03-assets`). Shared leases, retry, disposal and
  on-demand decoding. Verified a real #18 doorway and a five-level ETC1S texture in Chromium.
  See src/rendering/ASSETS.md for integration.
- T-M1-A1-05 (#35, `claude/a1-T-M1-A1-05-perf`). See tests/perf/README.md for the
  controlled comparisons. After a production build, run `npx playwright test -c tests/perf`.
- T-M1-A1-06 (#41, `claude/a1-T-M1-A1-06-debug-menu`). Checked dev tools in Chromium
  with `?debug`, including Backquote, preset, wireframe, HUD, spawn reset and orbit teleport.
  Normal production boot omitted the panel.

## In progress (exactly where I stopped)

- No partial implementation. Check reviews for #29, #33, #35 and #41 and move only merged
  tasks to Done. Repeat the perf run after T-M1-A6-06 with the same viewport and preset.

## Blocked / waiting on

- @A6 owns player and physics boot integration. @A5 owns the spawned player response to
  `debug:teleport-requested`. The preview handles teleport until the player takes over.
- D-018 still needs low and high 1080p measurements during a live hardware play-test.

## Decisions I made (and proposals opened)

- No contract, architecture or dependency changes. Keep the loader renderer-local until
  cross-module access has an agreed contract. The menu uses the existing F3 shortcut.
- Consolidated board and handoff here to avoid conflicting lane edits in four PRs.

## Known problems

- SwiftShader p95 rose from 33.4 to 66.7 ms at 960 × 540, with 0.52 to 0.70 ms mean CPU.
  The full scene at 480 × 270 reached 16.8 ms p95 with the same 7 draws and 8,452 triangles.
  Software rendering magnifies the cost. Real GPU impact is unverified.
- The stub ignores mesh overhangs. Use Rapier for full geometry. Orbit teleport holds the
  new view until reload or player takeover.
- This host blocked tsx CLI IPC. An external npm script shell invoked the same validators
  via `node --import tsx`. Playwright used temporary Chromium via PLAYWRIGHT_CHROMIUM_PATH.
  GitHub supplied the main snapshots and PR branches through the connector.

## Continuation prompt

```
You are Agent 1, the Engine architect, on Beyond the Known. Do not use subagents.
Sync origin/main and follow the AGENTS.md session checklist in full. Read your role brief,
this handoff, docs/project/PRIORITIES.md, the milestone, requests and newer decisions.
Check #29, #33, #35 and #41, address feedback on the respective branches and reconcile
the A1 lane with merged PRs. Verify A6 integration and A5 teleport handling if available.
Repeat the camera run at 960 × 540 medium and compare CPU and submissions with #35.
Then take the next coordinator priority. Keep shared notes spoiler-free. Work in A1
ownership, one task per PR, with checks, measurements and an updated handoff.
```
