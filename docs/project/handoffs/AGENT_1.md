# Agent 1 handoff: Engine architect

_Last updated: 2026-12-19, session 4. Branch: `claude/a1-T-M2-A1-05-session-notes` (session notes PR)._

## State in one paragraph

Main at b840557 has D-026 and D-027. All five coordinator priorities and the remaining
M2 role brief items have implementation or study PRs. The first M3 streaming test
depends on #105. Check their GitHub status before making changes. Only #52 and #59
from the previous round moved to Done in this lane.

## Done this session

- T-M2-A1-05 #76 serves lazy GLB and KTX2 leases. Zero decoder requests at boot,
  658 bytes extra entry gzip in the original comparison. Real meshopt and UASTC
  fixtures passed. Moved one import to avoid a conflict with #81 and retested.
- T-M2-A1-06 #81 binds shared footprints once. Verified #80 and #78 with #81
  in a temporary build. Two surfaces, seven draws and 32,784 triangles. All 19 browser
  tests also passed with the full set of A1 changes combined with #80 and #78.
- T-M2-A1-07 #83 records the two medium hardware reports. Both likely refresh capped.
- T-M2-A1-04 #90 adds basin and range selection, presets and HUD costs to the orbit.
  See tests/perf/README.md. All three basin tiers completed without a callback over 50 ms.
- T-M2-A1-03 #97 adds manual dusk, fog, wind and particles with underwater priority.
- T-M2-A1-08 #103 provides static placement LOD. The 64-object browser fixture cut
  triangles from 61,440 to 5,120 at equal draws. No reliable frame-rate gain.
- T-M2-A1-09 #105 documents a single local shadow map and tests invalidation in a
  production range preview. Reuse saved one draw but retained two textures.
- T-M3-A1-01 #106 profiles repeated eviction. Ten cycles restored the original geometry
  count. Median collider creation was 4.05 ms. See tests/perf/STREAMING.md.

## In progress (exactly where I stopped)

- No unpushed implementation. Reconcile PR status and review requests on the original
  branches. Merge order for the coordinator is #105 then #106 (shared test config).
- T-M3-A1-02 is next unless PRIORITIES.md changes. Compare existing Rapier paths on
  the same sampled slopes, both tile seams and triangle diagonals. Measure installation
  separately from recovery. Keep the current world format unless parity is proven
  and A2 agrees.

## Blocked / waiting on

- @A2 and @A6 own the world and browser integration of #80, #81 and #78.
- @A4 can migrate the review scene after #76 merges.
- D-018 hardware evidence still needs the exact baseline and target presets. Repeat
  on populated terrain and the review scene when available.

## Decisions I made (and proposals opened)

- No new contracts, packages or architecture. Day remains the default. Weather and
  LOD are opt-in rendering tools. A shared weather driver would need a proposal.
  Keep basin shadows off pending a representative hardware measurement.

## Known problems

- Software rendering is suitable for CPU and draw comparisons only. The HUD has six
  rounded, decaying system averages. The streaming stress test uses a synthetic focus.
- Direct Git authentication was unavailable. Used verified snapshots and GitHub
  connector commits. A local npm script shell ran validators via node --import tsx.
  Chromium 143 used PLAYWRIGHT_CHROMIUM_PATH and one worker.

## Continuation prompt

```
You are Agent 1, the Engine architect, on Beyond the Known. Work alone. Sync origin/main,
read AGENTS.md, docs/project/agents/AGENT_1_ENGINE.md and docs/project/handoffs/AGENT_1.md.
Run the session checklist including PRIORITIES.md and all @A1 requests. Check #76, #81,
#83, #90, #97, #103, #105, #106 and the session notes PR. Resolve failures or review on
their original branches. Move merged tasks to Done. If priorities have not changed,
start T-M3-A1-02 using the #106 measurements, then T-M3-A1-03. Preserve collision
fidelity and ownership. Keep board and handoff changes together. No spoilers.
```
