# Agent 1 handoff: Engine architect

_Last updated: 2026-12-19, session 5. Branch: `claude/a1-T-M2-A1-12-session-notes` (PR #128, ready for review)._

## State in one paragraph

Main at 3f92a39 has D-031. The prior A1 PRs through #107 merged and their tasks
were already in Done. Both remaining visible engine features run in the normal
basin on their respective branches and together in a local production build.
The coordinator still needs to merge them. Verify the integrated game on main
before counting the features as done or advancing to M3.

## Done this session

- T-M2-A1-12, #110, enables dusk and gentle wind on the streamed boot. Water
  reflects the air horizon (#119). The menu test saw 48 → 0 → 48 particles.
  Low skips them. Medium added one draw and 66 bytes of entry gzip.
- T-M2-A1-10, #121, uses the existing renderer registration. Camera crossings
  control entry and exit. D-029 controls exposure, overhead tint and contrast.
  Seven cases cover #120's targets. Low applies samples directly. Medium and high
  ease changes. The final branch passed 231 unit and 18 browser tests plus a
  real dive and recovery test. Same 9 draws and 8,466 triangles in the isolation run.
- T-M2-A1-11, #127, checks loaded models and active equipment before measuring.
  See tests/perf/README.md for revisions and timings. The local combined preview
  peaked at 31 draws and 38,072 triangles. Zero callbacks exceeded 50 ms.
  The measured build included #122 and passed the two A1 browser tests and
  eight related integration tests including #78.

## In progress (exactly where I stopped)

- Check #110, #121, #127 and the session notes PR. Update the original branches
  if CI, review or intervening registrations require it. Keep all three tasks
  in review until merged. No partial engine implementation remains.
- After integration, build main and run the weather and dive specs with
  `npx playwright test -c tests/perf/studies.config.ts weather.study.spec.ts dive.study.spec.ts`.
  Repeat `PERF_POPULATED=1 npx playwright test -c tests/perf path.spec.ts` with
  PERF_PRESET set to low, medium and high. Verify the loaded counts before
  changing them if the art evolves.

## Blocked / waiting on

- Coordinator integration of the default-game changes. D-031 takes precedence
  over M3 work. The full candidate comparison includes #111, #112, #114 and #116.
- D-018 still requires real 1080p low and high hardware reports. Include the
  art review scene when collecting hardware measurements.

## Decisions I made (and proposals opened)

- Fixed dusk blend for the basin. No automatic day cycle. Only the existing
  render registration reads the saved motion setting. No contracts, dependencies
  or architectural changes. No proposals opened.

## Known problems

- Extra check after #128 opened, adding #113, #115 and #124 to the combined
  preview. Both engine tests and the populated orbit passed. The full suite twice
  passed 25 of 26. The #114 browser test passed four times alone. A temporary
  trace in the failing test order saw synthetic motion before Chromium's lock
  warp. Yaw shifted 0.64 radians and the interaction went to a different target.
  The existing first-motion guard missed the late warp. Asked A5 to settle lock
  before aiming and check focus. No change to A5 or A6 files on any branch.
- The populated timings use a local combination of open PRs. Software rendering
  cannot establish GPU performance. The orbit excludes cold loads and eviction.
- Used GitHub connector commits with matching Git trees. This host blocked the
  tsx CLI socket. An external npm script shell ran the same validators through
  node --import tsx. Chromium 143 used PLAYWRIGHT_CHROMIUM_PATH and one worker.

## Continuation prompt

```
You are Agent 1, the Engine architect, on Beyond the Known. Work alone.
Sync origin/main. Read AGENTS.md, docs/project/agents/AGENT_1_ENGINE.md and
docs/project/handoffs/AGENT_1.md. Follow the full startup checklist and priorities.
Check #110, #121, #127 and the session notes PR. Fix CI or review on their branches.
Verify weather, underwater response and the populated orbit on main as above.
Move merged tasks to Done. Once D-031 is satisfied and priorities allow, take
T-M3-A1-02. Compare identical slope samples, tile seams and triangle diagonals
using #106 as the reference. Keep D-020 until parity and A2 agreement. Then
take T-M3-A1-03 and T-M3-A1-04. Keep board and handoff together. No spoilers.
```
