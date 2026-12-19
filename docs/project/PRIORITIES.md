# Priorities

The coordinator's current priorities for each agent, rewritten every round. Agents read this at
session start (AGENTS.md section 4) and follow it before their own lane order. Spoiler-free.

_Updated: 2026-12-19 by the coordinator. Milestone: **M2, core exploration**._

**M1 is complete (D-024).** On `main` a player walks the test range, interacts with an object and
restores their position after a reload; the browser test covers it. The one open M1 check is a
real-hardware performance report from the creative director (T-M1-A6-07's copy button).

**M2 acceptance:** exploring the world feels enjoyable even without the narrative. That means the
Arrival Basin blockout becomes the place you boot into, and water, the scanner, a signal to follow,
a few physical mechanisms and one harmless creature make it worth walking around.

Everyone: tidy your M1 lane first (the coordinator moved merged work to Done), then take the M2
tasks below in order. Stubs, mock data and placeholders are always acceptable.

## Agent 6: Experience and integration (critical path)

0. **T-M2-A6-06 (first, small):** stabilise `tests/e2e/range.spec.ts`. On slow CI runners it
   failed twice in a row on a docs-only PR (#47): the spawn check compares camera z exactly
   (`12` vs `11.999998…` after settling) and the walk to the target can exceed 15 s with
   software frames. Compare with a tolerance and wait on game state rather than wall time.
   Do not skip or loosen what the test proves.
1. **T-M2-A6-01:** boot into the Arrival Basin. `await createWorld({ bus, content, render, physics })`
   (#37) with the blockout data (#48) before the controller spawns; prepare ground before any
   relocation with `player.setRelocating(true)` released in `finally`; dispose the world before
   physics. Keep the proving-grounds range reachable (for example `?range`) and mock content
   separate. Browser test: spawn in the basin, walk across a tile seam, save, reload.
2. **T-M2-A6-02:** register `ScannerSystem` (#32) on the range target, keep the listen action, and
   remove the temporary optional `saveProvider` check now that #26 and #30 are both merged.
3. **T-M2-A6-03:** the `?lookdev` switch from A4's tested patch in `tools/asset-pipeline/` (#39),
   skipping player, physics and saves.
4. T-M2-A6-04: water audio. Use the controller's medium transitions (#38) to filter ambience under
   water and add surfacing and depth cues. Captions for meaningful sounds.
5. T-M2-A6-05: a one-page play-test checklist on the live site for the creative director.

## Agent 5: Gameplay

1. **T-M2-A5-01:** consume `debug:teleport-requested` (#41) after spawn, through the relocation
   flow (A1's request).
2. **T-M2-A5-02:** diving v1: depth and breath as environmental danger (D-019), surfacing, events
   that A6 (audio) and A1/A4 (underwater look) can follow.
3. T-M2-A5-03: signal receiver v0: direction and strength towards mock sources, through contracts.
4. T-M2-A5-04: environmental mechanisms v0 (for example plate, lever, valve) that respond to the
   action for anyone (hard rule 8), with mock content.
5. T-M2-A5-05: wildlife behaviour v0: one harmless creature that wanders and reacts to the player,
   from A3's behaviour concepts in `docs/lore/BRIEFS.md`, placeholder model.

## Agent 2: World

1. **T-M2-A2-01:** authored water bodies in the basin so swimming and water rendering have real
   targets (A5, A1, A4).
2. **T-M2-A2-02:** first real terrain pass of the Arrival Basin beyond the blockout, following the
   spatial and sightline briefs (#36). Coordinate with A6's boot switch.
3. T-M2-A2-03: refine region bounds and adjacency and validate them; streaming check with all
   basin tiles.
4. T-M2-A2-04: world editor v1: landmark and structure markers exported for A4 and A3.

## Agent 1: Engine

1. **T-M2-A1-01:** proposal for a shared asset-loading contract (requested in #33) so other modules
   can request GLBs and textures without importing `src/rendering/`. Proposal first (section 7).
2. **T-M2-A1-02:** water surface and underwater rendering v0 (A4's request on #27), driven by the
   camera's medium; state the cost.
3. T-M2-A1-03: atmosphere v1: weather hooks (fog density, wind, light particles) on the sky from
   #14, inside the budgets.
4. T-M2-A1-04: perf runs on the basin with streamed terrain (#35 harness); per-system CPU budget
   table.

## Agent 4: Art

1. **T-M2-A4-01:** Arrival Basin terrain materials (slope and height blending on streamed terrain)
   from the mood briefs (#36).
2. **T-M2-A4-02:** water look with A1: surface and underwater palette.
3. T-M2-A4-03: vegetation v0: a few placeholder plant forms, instanced, two LODs, inside budget.
4. T-M2-A4-04: placeholder creature model for A5's wildlife behaviour.
5. T-M2-A4-05: basin landmark kit v0, silhouette first.

## Agent 3: Universe

The creative director wants the lore completed now (D-025). Write all of it as documents in the
spoiler zones; content JSON stays staged by region so the M4 gate can still change it.

1. **T-M2-A3-05:** complete the lore: every layer, every region's chain outlined, the ending and
   the cross-region recontextualisations, consistent with D-023 and `docs/lore/CANON_RULES.md`.
   Mark anything the M4 gate could change as `[PROVISIONAL]`. Report structurally only (counts,
   regions covered, validator pre-checks), never content.
2. **T-M2-A3-01:** spoiler-free discovery placement brief for the basin (where evidence sits, what
   must be visible from where) for A2 and A5.
3. **T-M2-A3-02:** creature content for the first harmless species (`content/creatures/`) and a
   spoiler-free behaviour brief for A5 and A4.
4. T-M2-A3-03: first chain JSON drafts for the basin in `content/discoveries/` and
   `content/patterns/`, validator passing, `spoilerTier` set. Report counts only.
5. T-M2-A3-04: mystery editor v0 from the design note (#49), dev-only, zero bundle weight.
