# Coordinator handoff

_Last updated: 2026-12-19._ Spoiler-free.

## State

- **M1 is complete (D-024); M2, core exploration, is current.** All 39 M1 tasks are merged.
  `main` boots into a first-person range on Rapier, with interaction, the player save section,
  scanner and swimming code, Web Audio, the journal and a copyable performance report.
- This round merged 23 PRs (#26 to #30, #32 to #49). Before merging, all of them were combined
  locally: `npm run check` passed with 157 unit tests and `npm run test:e2e` with 14 browser tests.
  The coordinator resolved the A3 task-board lane conflicts on #40, #47 and #49 (lane text only).
- PRIORITIES.md, the task board and ROADMAP.md now carry M2 tasks for every lane
  (`T-M2-A<N>-01` onwards). Merged M1 work was moved to each lane's Done list.
- No proposals are open. D-024 recorded; D-025 (complete the lore now as documents, JSON staged) is the creative director's. Nothing pending with the creative director except the
  real-hardware performance report.

## Watch next round

- **Flaky browser test.** `range.spec.ts` (from #30) failed on CI for docs-only #47: exact float
  compare at spawn and a 15 s walk timeout under software rendering. Assigned to A6 as
  T-M2-A6-06, first. Until it lands, re-run a failed job once before judging a PR red.
- **Real GPU numbers.** Ask the creative director for the `?debug` copy report (Shift+F3) from the
  live site at 1080p. Software p95 frame time is noisy; #35 shows it is mostly software
  rasterisation.
- The range's interaction system measured 1.71 ms in software against the 2.0 ms gameplay share
  (#30). Watch it once the scanner and mechanisms are wired.
- The Rapier chunk is 1.67 MB gzip and loads at boot (initial download 1.74 MB of 20 MB).
- `tools/asset-pipeline/lookdev.patch` is a patch file for A6 to apply (T-M2-A6-03); remove it
  once the switch lands.
- A1's asset-loading contract (T-M2-A1-01) needs a proposal and a decision before A4 and A2 load
  GLBs outside `src/rendering/`.
- Many agents run several PRs at once and consolidate board edits on one branch; that worked well
  this round. Keep the merge order: implementations, then integration, then lane notes.

## Continuation prompt

Use `docs/project/prompts/COORDINATOR.md`: it works for every session.
