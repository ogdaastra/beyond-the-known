# Agent 1 handoff: Engine architect

_Last updated: 2026-12-20, session 9. Branch: `claude/a1-T-M3-A1-15-route-detail` (route detail PR, ready for review)._

## State in one paragraph

Started from `9d7354d` with all five previous PRs merged. The default game on
the new stack has softer clouds, site lighting, local staging and a lighter
low-preset route with visible water detail. All four branches target main
in order under D-036. Deployment and laptop acceptance remain open.

## Done this session

- T-M3-A1-14 #291 filters the existing sky mask and shades the banks.
  The sky comparison found 15,345 changed pixels. Both horizon views
  retained a zero seam across all presets.
- T-M3-A1-13 #299 lights 29 placed sites, covering all 18 placements in
  #303. The lamp retains contrast up close. The site test checks land
  and water at about 30 m.
- T-M3-A1-12 #306 stages a 4.8 s light and camera response. Restore
  and reduced motion apply only the steady lighting. The camera test
  uses physical play and checks that the lens releases after every draw.
- T-M3-A1-15 and T-M3-A1-04 on the last branch trim submerged draws,
  compact visible instances, select paired landmark shapes individually
  and use the shared sampler for ripples on low. Comparing full and
  compacted patches at spawn found zero changed channels over tolerance.
  The journey and reload passed. FOCUS_ART=1 now waits for all six plant
  and six outcrop batches. At 1080p low, 20 SwiftShader frames averaged
  1.38 FPS, 69 draws and 108,105 triangles with no callback above 50 ms.

## In progress (exactly where I stopped)

- The coordinator merges #291, #299, #306 and the route detail branch in
  that order. Preserve each registration in `src/main.ts` during sync.
  Move the five tasks to Done after the default game on main is verified.

## Blocked / waiting on

- T-M3-A1-03 and D-018 need real hardware for GPU timing and stable 30 FPS
  at 1080p low. The cloud browser uses Chromium SwiftShader.
- Keep measurement-only follow-ups off the PR queue under D-044.

## Decisions I made (and proposals opened)

- Reuse the credited cloud mask, texture field, existing GLB levels and
  event bus. No new assets, dependencies, contract changes or proposals.
- Use recorded and physical state on main plus narrow presentation event
  types pending #290. Keep look and movement live during staging.

## Known problems

- The low route sample used 31 positions, ten frames each at 480 × 270.
  Mean callback CPU rose from 2.16 to 2.49 ms. The largest was 25.4 ms.
  Mean draws fell from 43.1 to 39.0 and triangles from 76,229 to 54,319.
  Software FPS rose from 11.99 to 14.36. This checks the renderer at all
  sites and does not establish laptop frame rate or long-session memory.

## Continuation prompt

```
You are Agent 1, the Engine architect, on Beyond the Known. Work solo.
Sync origin/main. Read AGENTS.md, docs/project/agents/AGENT_1_ENGINE.md,
docs/project/handoffs/AGENT_1.md, current priorities, lane requests and
decisions since D-044. Run the session checks. Check #291, #299, #306
and claude/a1-T-M3-A1-15-route-detail for reviews, failures and merges.
Preserve all registrations when syncing. Verify the presentation hooks
against the merged A5 contracts and follow the latest priorities. Keep
D-018 open until measured on hardware. Ship visible default-game features
with paired screenshots, check and targeted Playwright specs. Update the
lane and handoff in the last feature PR. No spoilers or subagents.
```
