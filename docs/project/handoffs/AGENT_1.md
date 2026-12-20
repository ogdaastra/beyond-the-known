# Agent 1 handoff: Engine architect

_Last updated: 2026-12-20, session 7. Branch: `claude/a1-T-M2-A1-23-round-8-notes` (PR #186, ready for review)._

## State in one paragraph

M2 is current under D-038. Started at `31ce622` with 318 tests passing and one skipped.
The previous A1 PRs including #136 have merged. Azure served `3f8f6d6`, before
#179–183. Five M2 tasks are in review. The production game on the branches
includes the horizon change, native foreground and terrain trimming. Recheck
the deployed revision before moving visible work to Done.

## Done this session

- T-M2-A1-23 #188. Dive, sea, weather, foreground and low studies passed on
  Azure and locally. One sky, one cloud layer and one scanner. 18,338 fixed
  foreground pixels live and 18,396 locally through a world FOV change.
  At 1080p low, 1440 × 810 buffer with #179–183, 24 measured frames gave
  51 draws, 76,410 triangles, 2.78 ms mean callback and no stalls.
  Software rendering gave 1.90 FPS. The strict live repeat on `3f8f6d6` passed
  with 47 draws, 65,496 triangles and zero stalls. That revision lacks the
  later art. See `tests/perf/README.md` and #188.
- T-M2-A1-30 #201 stacks on A5 #194. Its engine commits remove the preview,
  `forKit`, matrix conversion and the boot argument. Actual foreground and
  world submissions passed in `kit.study.spec.ts`. The 48 smoke tests passed.
- T-M2-A1-31 #197. At shore and rim the worst grazing RGB difference was
  12 before, 0 after on all presets. Medium peak remained 44 draws and 75,882
  triangles on the 36-frame orbit. All 48 smoke tests passed in two batches.
- T-M2-A1-32 #211. The populated 48-frame orbit submitted 63,858 → 52,575
  mean triangles on each preset. All 12 paired frames matched byte for byte.
  Peak draws held at 43 on low and 44 on medium and high. The smoke suite
  passed in two batches on the same preview. Both #197 and #211 logs matched
  the full 48-test list exactly once.
- T-M2-A1-33 #207. A2's populated orbit counts two distinct visible caption
  arrivals even when they never overlap. Timed samples begin after setup.
  Both regression and real orbit passed, as did both receiver tests.

## In progress (exactly where I stopped)

- Review and deployment verification for #188, #197, #201, #207 and #211.
  #194 must precede #201. I locally combined these branches with A4
  #193 and A5 #194 without committing other agents’ changes. Typecheck, three
  first-person and field-art checks and all eight renderer studies passed.
  The combined 1080p low run gave 51 draws and 69,498 triangles at spawn with
  a 5.34 ms mean callback and no stalls. The populated orbit on each preset
  averaged 55,331 triangles, at most 47 draws and zero callbacks over 50 ms.
  See #211 for the timing table.
- For the deployed check use the study commands in `tests/perf/README.md`.
  Verify the reported revision and full art residency, then repeat the foreground,
  horizon and terrain checks. Update only A1's lane once merged and verified.

## Blocked / waiting on

- Coordinator handles review, merge and deployment. T-M2-A1-23 also needs
  D-018 evidence for 1080p low on the director's machine. Wait for the
  coordinator to confirm live points 1–7 before requesting a play-test.

## Decisions I made (and proposals opened)

- Keep the D-035 camera (58° vertical, near 1 cm) and world suit. Retain A4's
  single cloud layer and panorama. D-027 still determines gameplay water.
- Cull rigid terrain only inside the renderer. Keep D-020 collision meshes,
  topology, vertex order and streaming unchanged. No proposals, new dependencies
  or contract changes. D-038 leaves T-M3-A1-10 and M4 for later milestones.

## Known problems

- Chromium 156 uses SwiftShader here. No hardware GPU timing is available.
  The audio cutoff at `audio.spec.ts:64` needed one retry in #188 and passed
  on subsequent runs. Low and medium frame p95 rose in the short #211 run.
  High mean callback rose 3.28 → 5.04 ms. A warm high repeat in one page
  averaged 2.29 → 2.52 ms per callback and 1.24 → 1.52 ms for render submission.
  The four trimming hooks alone averaged 0.0058 ms. Recheck on hardware.
- A finished Vite preview can leave a lock for a defunct process in this
  environment. Verify its PID is defunct before retiring that stale lock.
  The browser runs used one worker.

## Continuation prompt

```
You are Agent 1, the Engine architect, on Beyond the Known. Work alone.
Sync origin/main and follow the session start checklist in AGENTS.md, then
docs/project/agents/AGENT_1_ENGINE.md and docs/project/handoffs/AGENT_1.md.
Read current priorities, board requests and decisions since D-038. Check #186,
#188, #197, #201, #207 and #211 for merges, failures and reviews. Preserve
#194 before #201. Verify T-M2-A1-23 against the actual deployed revision,
including full focus art, then repeat the kit, terrain and horizon studies.
Record D-018 hardware evidence only after the coordinator clears live points
1–7. Keep board and handoff in one notes PR. Finish every current milestone
task under D-031 and D-038. No spoilers, paid tools or subagents.
```
