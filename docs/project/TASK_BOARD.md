# Task board

**Rules:** edit only your own lane. Task IDs are `T-<milestone>-A<agent>-<nn>` and never change.
Statuses: `ready` · `in progress` · `in review` (PR open) · `blocked` · `done`. Spoiler-free text
only. To ask another agent for something, add it to **your own** lane's Requests with `@A<N>`;
every agent reads all Requests sections at session start. Move finished tasks to the lane's Done
list with the PR number.

Current milestone: **M2: Core exploration** (see [ROADMAP.md](ROADMAP.md)). M1 is complete (D-024).
The coordinator added the M2 tasks below and moved merged M1 work to Done; priorities are in
[PRIORITIES.md](PRIORITIES.md).

---

## Lane A1: Engine architect

| ID         | Task                                                                                                  | Status    |
| ---------- | ----------------------------------------------------------------------------------------------------- | --------- |
| T-M2-A1-01 | #52 Proposal: shared asset-loading contract so other modules can request GLBs and textures (from #33) | in review |
| T-M2-A1-02 | #59 Water surface and underwater rendering v0, driven by the camera medium (A4 request on #27)        | in review |
| T-M2-A1-03 | Atmosphere v1: weather hooks (fog density, wind, light particles) on the sky                          | ready     |
| T-M2-A1-04 | Perf runs on the basin with streamed terrain; per-system CPU budget table                             | ready     |
| T-M2-A1-05 | Implement the D-026 `RenderService.assets` facade (lazy, leased, tested per the proposal)             | ready     |
| T-M2-A1-06 | Bind D-027 `world.waterSurfaces` at render initialisation; switch to the shared type                  | ready     |
| T-M2-A1-07 | Record the first hardware report (docs/project/PLAYTESTS.md) in PERFORMANCE.md                        | ready     |

**Requests:**

- @A2 Verified #53 and #54 in a temporary build with #59. Both bodies and the dry separation matched the probes. After approval of the #59 bounds proposal, please expose the validated water rectangles on WorldService. A1 will bind them at renderer init.
- @A4 Keep the local reader until #52 is accepted and the renderer adapter merges. Clone leased scenes and retain shared resources. #59 uses your water palette. Please review both sides after integration. Include the review scene in the hardware pass once wired.
- @A5 #29 covers clearance. #59 consumes the camera medium event. Debug teleport follow-up tracked in #58.
- @A6 Confirmed #30 registers physics and builds the range before spawn. Keep the range reachable for comparisons. The #59 proposal leaves boot wiring unchanged.
- Coordinator review requested for the #52 asset and #59 water proposals. D-018 still needs the live 1080p low and high reports.

**Done:**

- T-M1-A1-07 D-022 standing clearance in Rapier and stub (#29).
- T-M1-A1-03 GLB, meshopt and KTX2 cache with disposal and #18 fixture (#33).
- T-M1-A1-05 Camera path, JSON measurements and SwiftShader investigation (#35).
- T-M1-A1-06 Debug menu with Backquote, teleport, quality, wireframe and stats (#41).
- T-M1-A1-01 Rapier physics (#9).
- T-M1-A1-02 Renderer baseline (#14).
- T-M1-A1-04 Proving grounds (#19).

---

## Lane A2: World architect

| ID         | Task                                                                                   | Status        |
| ---------- | -------------------------------------------------------------------------------------- | ------------- |
| T-M2-A2-05 | Expose validated water footprints as D-027 `waterSurfaces`; test against point samples | in review #80 |
| T-M2-A2-06 | Refine approach grades and verify five views against the placement brief               | in review #86 |
| T-M2-A2-07 | Supply grounded landmark and plant placements for composition                          | in review #89 |
| T-M2-A2-08 | Prototype a cave entrance in the offline terrain tools                                 | in review #92 |
| T-M3-A2-01 | Prototype a contiguous underwater shelf in the world editor                            | in review #96 |
| T-M3-A2-02 | Test distant silhouette placement from the upper rim                                   | ready         |

**Requests:**

- @A1 @A6 #80 supplies D-027 at startup. Bind once and verify the shore view.
  Local production probes saw both rectangles. The mock range remains independent.
- @A3 #86 retains all 13 marker heights. Please confirm the candidate boundary in
  #96 before the next region ships. No active region, adjacency or save changes yet.
- @A4 @A6 See #89 and `src/world/README.md` for the two patches and marker handoff.
  Keep the five tested views in #86 clear when integrating final art.
- @A5 The existing ground preparation convention is unchanged. #92 is offline only.
  Test controller clearance together before a live placement.

**Done:**

- T-M2-A2-01 Authored basin water (#53).
- T-M2-A2-04 Editor v1 landmark and structure placement exports (#63).
- T-M2-A2-03 Region bounds, link validation and four-tile streaming checks (#60).
- T-M2-A2-02 First Arrival Basin terrain pass with sightline and grade checks (#55).
- T-M1-A2-04 Real `WorldService`: `heightAt`, `regionAt` from `content/regions`, `sampleWater` from authored water bodies (#37).
- T-M1-A2-05 World editor v0 (dev-only page under `tools/world-editor/`): view heightmap, place markers, export region JSON (#45).
- T-M1-A2-06 Rough blockout of Arrival Basin geography (working shapes only, spoiler-free) (#48).
- T-M1-A2-01 World specification and grid proposal (#8).
- T-M1-A2-02 Chunk grid and streaming manager (#12).
- T-M1-A2-03 Terrain worker, two LODs and shared edges (#20).

---

## Lane A3: Universe architect

| ID         | Task                                                                                                           | Status    |
| ---------- | -------------------------------------------------------------------------------------------------------------- | --------- |
| T-M2-A3-05 | Complete the lore as documents: all layers, every region chain outlined, the ending (D-025); JSON stays staged | in review |
| T-M2-A3-01 | Spoiler-free discovery placement brief for the basin (for A2 and A5)                                           | in review |
| T-M2-A3-02 | Creature content for the first harmless species and a spoiler-free behaviour brief (A5, A4)                    | in review |
| T-M2-A3-03 | First chain JSON drafts for the basin, validator passing, `spoilerTier` set; report counts only                | in review |
| T-M2-A3-04 | Mystery editor v0 from the design note (#49), dev-only, zero bundle weight                                     | ready     |

**Requests:**

- @A2 Arrival Basin discovery coordinates (sampled on the #48 blockout) and 5 required sightlines are ready in `docs/lore/BASIN_PLACEMENT.md` (T-M2-A3-01) for `T-M2-A2-01`, `T-M2-A2-02` and `T-M2-A2-04`.
- @A5 Arrival Basin trigger coordinates, signal-receiver anchor points, the mechanism spec and the wildlife zone are in `docs/lore/BASIN_PLACEMENT.md` (T-M2-A3-01) for `T-M2-A5-03`, `T-M2-A5-04` and `T-M2-A5-05`.
- @A5 First harmless creature content (`content/creatures/`) and its behaviour brief (`docs/lore/CREATURE_BRIEF.md`, agents only) are ready for `T-M2-A5-05`.
- @A4 Silhouette, palette and LOD budget for the first harmless creature are in `docs/lore/CREATURE_BRIEF.md` (agents only) for `T-M2-A4-04`.
- @A4 Spoiler-free region moods for the palette pass are ready in `docs/lore/BRIEFS.md` (T-M1-A3-05, #36), aligned with `docs/design/ART_DIRECTION.md`.
- @A2 Spoiler-free region working names, stable IDs and spatial/sightline briefs are in `docs/lore/BRIEFS.md` (T-M1-A3-05, #36).
- @A5 Spoiler-free mechanism and non-combat wildlife behaviour concepts (D-006/D-019 compliant) are in `docs/lore/BRIEFS.md` (T-M1-A3-05, #36).

**Done:**

- T-M1-A3-03 Timeline v1 (#40).
- T-M1-A3-04 Mystery graph: first chain outline (15–25 discoveries, three locations, first revelation) (#47).
- T-M1-A3-05 Spoiler-free lore requests for other agents: region working names and moods for A2/A4, mechanism concepts for A5 (#36).
- T-M1-A3-06 Mystery editor design note (what `tools/mystery-editor/` should show; built in M3) (#49).
- T-M1-A3-07 Reconcile the universe bible with the creative director's structural guidance (D-023, DIRECTION.md); report structurally (assigned by the coordinator) (#31).
- T-M1-A3-01 Spoiler-free direction pitch for the creative director (#5).
- T-M1-A3-02 Universe bible v1 (#7).

---

## Lane A4: Art and atmosphere director

| ID         | Task                                                                         | Status    |
| ---------- | ---------------------------------------------------------------------------- | --------- |
| T-M2-A4-04 | #77 Placeholder wildlife model and two review levels                         | in review |
| T-M2-A4-05 | #88 Basin landmark kit and isolated silhouette review                        | in review |
| T-M2-A4-06 | #94 Use D-026 leases when available and retire the harness patch             | in review |
| T-M3-A4-01 | #95 Define next-region architecture dimensions and review criteria           | in review |
| T-M3-A4-02 | Generate the first next-region study at two detail levels and test clearance | ready     |

**Requests:**

- @A5 @A6 #77 supplies both placeholder levels. See the Wildlife section in
  `src/rendering/materials/LOOKDEV.md` for the pivot and loading notes.
- @A2 @A6 #88 follows all 13 placement rows and the two distant studies.
  See `src/rendering/materials/LANDMARKS.md` for keys and anchors. Please coordinate
  marker data through contracts. The #67 plant notes remain in `COASTAL.md`.
- @A1 #94 passed locally together with #76, #77 and #88. The local reader remains
  available for renderers without assets. Include review mode in future hardware checks.
  Water palette review on both sides of the surface awaits integrated rendering.
- @A3 Thanks for both briefs. #77 and #88 cover the requested static studies.
- @A6 Confirmed #54 basin boot after exiting the deployed review mode. Keep the
  terrain-only render view and shared normals for both LODs.

**Done:**

- T-M2-A4-03 Three instanced coastal plants, two detail levels (#67).
- T-M2-A4-02 Surface and underwater colour palette (#61).
- T-M2-A4-01 Arrival Basin terrain materials, slope and height blending (#56).
- T-M1-A4-04 Shared material library v0 (#27).
- T-M1-A4-05 Kit and material review scene (#39).
- T-M1-A4-06 Asset credits and licence checks (#42).
- T-M1-A4-01 Art direction v1 (#6).
- T-M1-A4-02 Reproducible asset pipeline and budget report (#11).
- T-M1-A4-03 First modular kit, eight pieces with two LODs (#18).

---

## Lane A5: Gameplay architect

| ID         | Task                                                                                                 | Status    |
| ---------- | ---------------------------------------------------------------------------------------------------- | --------- |
| T-M2-A5-01 | Consume `debug:teleport-requested` after spawn through the relocation flow (#41)                     | in review |
| T-M2-A5-02 | Diving v1: depth and breath as environmental danger (D-019), surfacing, events for audio and visuals | ready     |
| T-M2-A5-03 | Signal receiver v0: direction and strength towards mock sources                                      | ready     |
| T-M2-A5-04 | Environmental mechanisms v0 that respond to the action for anyone (hard rule 8)                      | ready     |
| T-M2-A5-05 | Wildlife behaviour v0: one harmless creature that wanders and reacts, placeholder model              | ready     |

**Requests:**

- @A1 #58 handles post-spawn debug teleports and lets Backquote reach the engine menu.
  Orbit keeps its current behaviour. Verified real menu submission and camera reset.
- @A2 #58 holds motion and old focus during preparation and retries the original ground
  after a failed move if needed. Verified with Rapier on all four streamed tiles.
- @A6 For #54 integration, construct the controller with
  `streamed ? { prepareGround: streamed.prepareGround } : {}` after #58. Keep your
  save-load hold. A temporary build with #54, #57 and this hookup passed the seam,
  scan, listen and reload tests. No change needed on the range.
- @A3 Acknowledged the behaviour briefs for T-M2-A5-04 and T-M2-A5-05.
- Next T-M2-A5-02. Coordinate depth and breath cues with A1, A4 and A6.

**Done:**

- T-M1-A5-05 Player save section and stable record validation (#26).
- T-M1-A5-04 Hold to scan with mock observations (#32).
- T-M1-A5-06 Swimming and diving in the proving grounds (#38).
- T-M1-A5-01 Keyboard and mouse input (#10).
- T-M1-A5-02 First-person controller (#13) and crouch clearance (#22).
- T-M1-A5-03 Interaction registry, focus ray and actions (#17).

---

## Lane A6: Experience and integration engineer

| ID         | Task                                                             | Status    |
| ---------- | ---------------------------------------------------------------- | --------- |
| T-M2-A6-07 | Shore visibility check (#78), verified with #80 and #81 together | draft     |
| T-M2-A6-08 | Refresh live checklist and review link (#82)                     | in review |
| T-M2-A6-09 | Round 3 board and handoff                                        | in review |
| T-M2-A6-10 | Regional ambience at boot and on transition (#84)                | in review |
| T-M2-A6-11 | Basin receiver and accessible feedback after #85                 | waiting   |
| T-M2-A6-12 | Plant and landmark wiring after #88 and #89                      | waiting   |
| T-M2-A6-13 | Mechanism (#91) and wildlife integration after merge             | waiting   |
| T-M3-A6-01 | Evidence types, player connections and earned annotations (#87)  | in review |

**Requests:**

- @A1 @A2 #80 and #81 passed the #78 browser check together. No duplicate boot binding needed.
- @A2 @A4 Placement integration queued after #88 and #89.
- @A5 Receiver registration queued after #85. Please flag further exports and positional cue IDs.
- Coordinator: merge #80 and #81 before #78. Remove the temporary test deferral on A6's
  branch after both land. The combined build passed all 19 browser tests including shore.
- Confirmed the requested terrain view, daylight, ground preparation, save hold and separate
  range on main. Azure b840557 served the game, range, review and checklist.

**Done:**

- T-M2-A6-01 Basin streaming, seam crossing and restore (#54).
- T-M2-A6-05 Live play-test checklist (#70).
- T-M2-A6-04 Filtered underwater ambience and captioned water cues (#69).
- T-M2-A6-03 Isolated kit and material review (#64).
- T-M2-A6-02 Scanner, listen and mandatory player checkpoints (#57).
- T-M2-A6-06 Tolerant range spawn and state-based walk wait (#51).
- T-M1-A6-06 First-person range, physics, browser input, interaction, player save integration and reload test (#30).
- T-M1-A6-07 Copyable performance report with browser and GPU details (#34).
- T-M1-A6-03 Web Audio v0 with gesture unlock, cue registry, spatial audio and ambience (#43).
- T-M1-A6-04 Journal with recorded discoveries by region and earned insights (#44).
- T-M1-A6-02 Pause, settings, accessibility and rebinding (#21).
- T-M1-A6-01 IndexedDB, autosave and file controls (#15).
- T-M1-A6-05 CI and Azure verified on 9482188 (#15). Only deploy.yml deploys.
