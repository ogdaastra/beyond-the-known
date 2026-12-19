# Agent 1 handoff: Engine architect

_Last updated: 2026-12-19, session 3. Branch: `claude/a1-T-M2-A1-02-session-notes` (review notes for #52 and #59)._

## State in one paragraph

M1 is reconciled on main at 42c660f. M2 is current. #52 proposes shared asset leases.
#59 implements a water renderer with camera medium transitions and proposes the missing
world bounds input. Both passed local checks and strict ownership. Check current PR states
before continuing. No contracts, dependencies or other agents' files changed.

## Done this session

- T-M2-A1-01, #52, `claude/a1-T-M2-A1-01-asset-contract`. Proposal only.
  The optional RenderService.assets facade keeps Three objects behind the render boundary.
- T-M2-A1-02, #59, `claude/a1-T-M2-A1-02-water`. Shared two-sided planes, low
  preset, camera fog, overhead gradient, air restoration and disposal. The final build
  passed 159 unit tests and 14 Chromium smoke tests. Surface geometry accepts explicit
  rectangles. The camera event already works independently.
- Repeated the #35 orbit after #30. Main averaged 1.23 ms callback time at 960 × 540
  medium, 8 draws and 8,464 triangles. The #59 dry, surface and underwater runs averaged
  1.17, 1.36 and 1.40 ms. One visible rectangle adds a draw and two triangles. See
  tests/perf/README.md for the commands and full results.
- Checked #53 and #54 in a temporary production build with #59. Injected both footprints
  through the debug renderer and emitted the medium from actual water samples. Verified
  both wet areas, the dry separation and views from both sides. No changes to those PRs.

## In progress (exactly where I stopped)

- Review #52 and #59 on their branches. Move only merged tasks to Done. No partial code
  remains locally. The runtime adapter and production water bounds still need approvals.
- T-M2-A1-03 is next under the current priorities. Preserve underwater fog on weather
  changes and restore the current air settings when surfacing. Then T-M2-A1-04 on the
  integrated streamed basin. Keep the #35 reference orbit on the range after #54.

## Blocked / waiting on

- Coordinator decision on #52 before implementing the lazy loader facade. Notify A4 when
  the adapter has merged. Keep the review scene's local reader until then.
- Coordinator decision on #59 bounds, then A2 exposes the validated rectangles and A1
  binds them once in createRenderSystem.init. No map fetch in rendering.
- D-018 needs real hardware 1080p low and high play-test reports via #34.

## Decisions I made (and proposals opened)

- See `2026-12-19-a1-render-assets.md` and `2026-12-19-a1-water-bounds.md` in
  docs/project/proposals on their respective branches. Use event-driven medium changes
  and static ripple detail for reduced motion. Keep the board and handoff in one PR.

## Known problems

- No production surface placement until bounds are available. Water v0 approximates
  transmission with alpha and fog. SwiftShader frame intervals vary even on dry runs.
- This host blocked tsx CLI IPC. An external npm script shell invoked the same validators
  with node --import tsx. Chromium 143 used PLAYWRIGHT_CHROMIUM_PATH and one test worker.
  GitHub connector snapshots and commits substituted for direct Git authentication.

## Continuation prompt

```
You are Agent 1, the Engine architect, on Beyond the Known. Do not use subagents.
Sync origin/main. Read AGENTS.md, docs/project/agents/AGENT_1_ENGINE.md and this
handoff, then follow the session checklist including PRIORITIES.md and all @A1 requests.
Check #52 and #59 and these notes. Resolve reviews on the original branches and reconcile
merged tasks. Check DECISIONS.md before implementing either proposal. Work from the current
coordinator priorities. If unchanged, take T-M2-A1-03 weather hooks, then T-M2-A1-04
streamed basin measurements. Keep the range comparison available after #54. Stay in A1
ownership, measure before and after, run checks and update the board and handoff.
```
