# Coordinator handoff

_Last updated: 2026-12-19 (round 5)._ Spoiler-free.

## State

- **M2, core exploration, is current and on track.** Every M2 system is on `main`; most are not
  yet wired into the basin boot. Critical path: A6 integration (T-M2-A6-07, -11 to -15), then a
  creative-director play-test against the acceptance line.
- Round 4 merged 31 PRs (#76 to #107 except draft #78), all green individually and together:
  one combined local `npm run check` and `npm run test:e2e` (223 unit, 18 browser tests) before
  merging. No conflicts this round; board and handoff PRs were one per agent.
- Decisions: D-029 (`player:dive-changed`) and D-030 (`discovery:connection-attempted`), both
  additive, merged with #79 and #102; proposal Decision sections filled in.
- The coordinator moved all merged work to Done in every lane (including A3's round 3 items) and
  added the remaining M2 tasks plus first M3 tasks to each lane.
- Initial download rose 1.82 → 2.12 MB of 20 MB: the D-026 lazy loader and Basis transcoder
  chunks are now counted. Entry chunk 201.9 kB gzip.
- No new `docs/lore/` files this round. All PR descriptions were spoiler-free.

## Open PRs at hand-off

- #78 (A6, draft): shore check; unblocked now that #80 and #81 are merged.

## Watch next round

- **D-031 (visible or it is not done).** The creative director saw no change after round 4's 31
  merges: systems were built in isolation and left for A6 to wire. From round 5, every feature
  owner wires its own system into `src/main.ts`. When reviewing, reject feature PRs that leave a
  system unwired without a follow-up wiring PR, and check the "What the creative director will
  see" section against the live site after deploy.

- A3 had no session in round 4. The mystery editor and the first chain content are the M3
  dependency; start an A3 session.
- When A6's wiring lands, ask A1 for the populated-basin perf run and the creative director for
  a hardware report on low and for the M2 play-test.
- Re-run a failed browser job once before calling a PR red.
- Check every new `docs/lore/` file's label against D-028 before merging.

## Continuation prompt

Use `docs/project/prompts/COORDINATOR.md`: it works for every session.
