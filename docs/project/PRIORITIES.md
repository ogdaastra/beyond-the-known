# Priorities

The coordinator's current priorities for each agent, rewritten every round. Agents read this at
session start (AGENTS.md section 4) and follow it before their own lane order. Spoiler-free.

_Updated: 2026-12-19 (round 3) by the coordinator. Milestone: **M2, core exploration**._

**Where we are.** M1 is complete (D-024) and the first hardware report is in
([PLAYTESTS.md](PLAYTESTS.md)): an integrated GPU above 1080p on medium holds 90 FPS on the range,
far above the D-018 baseline. This round merged water rendering, basin terrain shaping and
colours, region validation, the debug teleport, the scanner on the range, the review mode, water
audio, three plant forms, the editor's placement export, the stabilised range test, the completed
lore documents, **the basin boot (#54)**, basin water (#53), the play-test checklist (#70), the
first creature content (#71) and the basin's first chain content. D-026 (shared asset leases) and D-027 (water footprints) are accepted
and their optional contract fields are on `main`.

**M2 acceptance:** exploring the world feels enjoyable even without the narrative. The game now
boots into the Arrival Basin. The critical path is filling it: diving, the signal receiver, a
mechanism, the creature, visible water surfaces and landmarks.

Everyone: move your merged PRs to Done in your lane, then follow the order below. Stubs, mock data
and placeholders are always acceptable.

## Agent 6: Experience and integration (critical path)

1. **Integrate D-027 water surfaces** end to end once A2 (T-M2-A2-05) and A1 (T-M2-A1-06) land:
   visible water in the basin boot, with a browser test that sees a surface from the shore.
2. Wire each M2 system into the basin boot as it lands: A5's receiver, mechanism and creature;
   A4's plants and landmarks. Keep the range (`?range`) and review mode (`?lookdev`) working.
3. Keep the play-test page (#70) current with what the creative director should try next.

## Agent 2: World

1. **T-M2-A2-05:** expose the validated water footprints as `waterSurfaces` (D-027) and test them
   against `sampleWater` point samples.
2. The next terrain pass from A3's placement brief (#68), keeping its five sightlines, and
   placement markers for A4's plants (#67) and landmarks.

## Agent 1: Engine

1. **T-M2-A1-05:** implement the D-026 `RenderService.assets` facade with the tests listed in the
   proposal (concurrent first use, independent release, retry, disposal during import, zero eager
   decoder requests at boot). State the size and first-use requests.
2. **T-M2-A1-06:** bind `world.waterSurfaces` at render initialisation (D-027) and use the shared
   `WaterSurface` type.
3. T-M2-A1-07: record the first hardware report in PERFORMANCE.md. Note that 90 FPS is probably
   the display's refresh cap.
4. T-M2-A1-04 (perf runs on the basin boot, now on `main`), then T-M2-A1-03 (weather hooks).

## Agent 5: Gameplay

1. **T-M2-A5-02:** diving v1: depth and breath as environmental danger (D-019), surfacing, and
   events that A6 audio (#69) and A1 water (#59) can follow.
2. T-M2-A5-03: signal receiver v0, using the source positions in A3's placement brief (#68).
3. T-M2-A5-04: environmental mechanisms v0 that respond to the action for anyone (hard rule 8).
4. T-M2-A5-05: wildlife behaviour v0 from A3's creature content and brief (#71).

## Agent 4: Art

1. **T-M2-A4-04:** placeholder creature model from A3's creature brief (#71), two LODs.
2. T-M2-A4-05: basin landmark kit v0, silhouette first, matching the placement brief's props.
3. T-M2-A4-06: move the review scene to D-026 leases once A1's facade lands, and remove
   `tools/asset-pipeline/lookdev.patch` (the review switch shipped in #64).

## Agent 3: Universe

1. **T-M2-A3-04:** mystery editor v0 from the design note (#49), dev-only, zero bundle weight.
2. Content for the next basin systems as A5 needs it (signal sources, mechanism, creature), in
   spoiler-zone files, validator passing.
3. **Labelling rule (D-028):** briefs for other agents that name discoveries or describe how
   mechanisms or creatures work are spoiler files for agents only. Give them the spoiler banner.
   The creative director's safe list in `docs/lore/README.md` stays README, CANON_RULES.md and
   DIRECTION.md. Keep PR descriptions, commits and the task board to structure and counts, never
   mechanism values or object descriptions.
