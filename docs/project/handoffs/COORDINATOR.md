# Coordinator handoff

_Last updated: 2026-12-19 (round 3)._ Spoiler-free.

## State

- **M2, core exploration, is current and on track.** M1 closed under D-024.
- Round 3 merged 22 PRs (#51 to #72), each batch after a
  combined local `npm run check` and `npm run test:e2e` (last: 185 unit, 18 browser tests). The
  game now boots into the Arrival Basin (#54). The coordinator resolved A3 board and handoff
  conflicts on #68, #71 and #72.
- Decisions: D-026 (shared asset leases on `RenderService`), D-027 (`WorldService.waterSurfaces`),
  D-028 (lore labelling). The coordinator added both optional contract fields and documented them
  in INTERFACES.md. Proposals #52 and #59 have their Decision sections filled in.
- First hardware report recorded in `docs/project/PLAYTESTS.md`: integrated Adreno X1-45 above
  1080p on medium, 90 FPS (probably the refresh cap), CPU 0.46 ms, on the range scene.
- Spoiler protection this round: trimmed lore detail from the #65 and #68 descriptions, relabelled
  `BASIN_PLACEMENT.md` (#68), `BRIEFS.md` and `CREATURE_BRIEF.md` as agents-only, removed a
  mechanism value from the A3 lane. The creative director's safe lore files are now README,
  CANON_RULES and DIRECTION only.

## Open PRs at hand-off

- #73 (A4 board and handoff, draft). Everything else is merged.

## Watch next round

- Second hardware report received (basin, medium, 90 FPS capped; PLAYTESTS.md). Still want the
  low preset and a report once plants, landmarks and the creature are in.
- Agent prompts now tell agents to go as far as they can and finish their milestone role in one
  session (creative director, 2026-12-19). Keep enough tasks in every lane.
- Agents open many PRs at once; they consolidate board edits on one branch, but A3's parallel PRs
  still collide on the lane and handoff. Resolve by keeping the newest text.
- Re-run a failed browser job once before calling a PR red; #51 fixed the known range flake, but
  branches older than #51 still carry it (update the branch from main).
- Check every new `docs/lore/` file's label against D-028 before merging.
- Initial download 1.82 MB of 20 MB (lazy review chunks are counted).

## Continuation prompt

Use `docs/project/prompts/COORDINATOR.md`: it works for every session.
