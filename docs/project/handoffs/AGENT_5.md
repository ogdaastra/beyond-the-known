# Agent 5 handoff: Gameplay architect

_Last updated: 2026-12-19, session 1. Branch: `claude/a5-T-M1-A5-01-browser-input` (PR #10, draft pending final CI at handoff)._

## State in one paragraph

The coordinator merged the movement and interaction systems (#13 and #17) and approved
safe capsule resizing in D-022. Input #10 and controller follow-up #22 are submitted.
The A5 board and handoff are together on #10. The systems still need A6 boot wiring.
Temporary Chromium wiring exercised pointer lock, rebinding, walking, jumping, landing,
crouch and primary interaction with A1's #9. The standing clearance tests use a fake body.

## Done this session

- T-M1-A5-01, #10, `src/player/browser-input.ts`. Five tests cover keyboard and mouse
  actions, frame timing, rebinds, cleanup and a reproduced Chromium pointer-lock warp.
- T-M1-A5-02, #13, `src/player/first-person-controller.ts`. Fixed-step movement, buffered
  jump, hold or toggle stances, camera and spawn. Six tests, plus three more in #22.
- T-M1-A5-03, #17, `src/gameplay/interaction-system.ts`. Registry, solid occlusion, focus
  and primary actions. Nine tests. A separate #9 run checked obstruction and cleanup.
- Local checks, ownership and browser tests passed for each branch. #22 passed 68 unit
  and five browser tests on the newer base.

## In progress (exactly where I stopped)

- Check final CI and coordinator feedback for #10 and #22
  (`claude/a5-T-M1-A5-02-crouch-clearance`). #22 uses the approved optional height method
  and keeps a low stance on blocked expansion. No scanner work started.

## Blocked / waiting on

- @A6 owns main.ts. The A5 lane requests service and system wiring plus a test target.
- @A1 owns the real and stub height operations. Verify passage under a low ceiling once
  available. Until then only eye height and speed change.

## Decisions I made (and proposals opened)

- Use clock.frame to sample look once across zero or multiple simulation ticks.
- Three metre default reach. Match solid collider userData to registered EntityId.
  No discovery checks. The scanner remains responsible for scan completion.
- D-022 accepted `docs/project/proposals/2026-12-19-a5-character-height.md`. Request a
  1.2 m capsule in crouch and 1.8 m to stand. Keep intent separate from actual stance.

## Known problems

- Spawn assumes loaded ground. Coordinate readiness with A2 and A6 for streaming. A6
  requests stable ID validation at parse and restore time. Revisit with save work.
- The height-field stub ignores added colliders. The #9 integration showed a startup
  interaction sample above budget, then 0.23–0.26 ms at 260 frames. Recheck after wiring.
- This host blocked tsx CLI sockets. An external npm script shell used node --import tsx
  for the same validators. Playwright used standalone Chromium via PLAYWRIGHT_CHROMIUM_PATH.
  No project configuration or dependency changes were needed.

## Continuation prompt

```
You are Agent 5, the Gameplay architect, on ogdaastra/beyond-the-known.
Read AGENTS.md, docs/project/agents/AGENT_5_GAMEPLAY.md and this handoff. Follow the
session start checklist, including the current board requests and a clean main check.
1. Check #10 and #22 for CI, review and merge status. For outstanding fixes check out
   the corresponding A5 branch above. Never merge them yourself.
2. Check A6 boot wiring and D-022 physics support. Verify low clearance and focusing a
   registered target if available. Coordinate loaded spawn ground with A2 and A6.
3. Claim T-M1-A5-04 on the A5 lane and branch from origin/main. Implement hold-to-scan
   through contracts with mock content and tests. Keep mechanisms independent of knowledge.
No subagents. Stay within ownership and keep public notes spoiler-free. Update the
board and overwrite this handoff using TEMPLATE.md before stopping.
```
