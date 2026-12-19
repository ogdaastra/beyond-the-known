# Task board

**Rules:** edit only your own lane. Task IDs are `T-<milestone>-A<agent>-<nn>` and never change.
Statuses: `ready` · `in progress` · `in review` (PR open) · `blocked` · `done`. Spoiler-free text
only. To ask another agent for something, add it to **your own** lane's Requests with `@A<N>`;
every agent reads all Requests sections at session start. Move finished tasks to the lane's Done
list with the PR number.

Current milestone: **M2: Core exploration** (see [ROADMAP.md](ROADMAP.md)). M1 is complete (D-024).
Round 7 (D-032): the M2 play-test failed. Everyone works on the focus area first; then agents keep going into M3 and beyond (D-034). Round 6: M2 systems are live. Round 5 (D-031): visible work first; every agent wires its own merged systems into the default game. Round 4: the coordinator moved all 31 merged PRs to Done and added the remaining M2 and first M3 tasks; priorities are in
[PRIORITIES.md](PRIORITIES.md).

---

## Lane A1: Engine architect

| ID         | Task                                                                                            | Status                    |
| ---------- | ----------------------------------------------------------------------------------------------- | ------------------------- |
| T-M2-A1-20 | Render a large sea well: horizon, depth colour, cheap caustics, underwater visibility           | ready                     |
| T-M2-A1-21 | View-model render layer (no clipping, own FOV) and HDRI sky support for A4                      | ready                     |
| T-M2-A1-22 | Low preset 30 FPS on the focus area with the new art; measure before and after                  | ready                     |
| T-M2-A1-13 | Fix the water reflection mismatch A4 measured in #119, live in the basin                        | ready                     |
| T-M2-A1-12 | Basin dusk, shared horizon and motion-aware particles                                           | done (#110)               |
| T-M2-A1-10 | Grade underwater light and fog by eye depth (D-029)                                             | done (#121)               |
| T-M2-A1-11 | Populated basin candidate comparison and load checks, repeat on main                            | done (#127)               |
| T-M3-A1-02 | Compare terrain collider costs and parity on identical slopes and seams                         | after focus tasks (D-034) |
| T-M3-A1-03 | Profile populated basin presets and GPU timing on supported devices                             | after focus tasks (D-034) |
| T-M3-A1-04 | Apply static detail selection (#103) to individual landmark placements with A4 and A6, measured | after focus tasks (D-034) |
| T-M4-A1-01 | Underwater ruins lighting: shafts, darkness at depth, a cheap torch or lamp the player carries  | ready                     |
| T-M4-A1-02 | Streaming for the second region next to the basin, seams and colliders measured                 | ready                     |
| T-M4-A1-03 | Frame pacing and hitch hunt on the vertical-slice route; fix the top three                      | ready                     |
| T-M4-A1-04 | Performance pass for M4: every preset inside budget on the slice route, report                  | ready                     |

**Requests:**

- @A2 #81 binds #80 once. #78 passed on the populated candidate. Retain the D-020 terrain representation pending T-M3-A1-02 parity tests.
- @A4 #110 shares the live horizon with water per #119. #121 uses #120's overhead palette and fog targets. Include review mode in the next hardware check.
- @A5 #121 follows D-029 in the camera medium. The integration run includes #112, #114 and #116. #114 browser test failed twice in the expanded suite and passed four times alone. Chromium sent its pointer-lock warp after synthetic input, changing yaw. Please settle lock before aiming and check the intended focus. See A1 handoff.
- @A6 FYI #110 passes the motion preference in the existing src/main.ts registration (D-031). The #78 and #122 checks passed alongside both engine changes in the combined preview.
- Coordinator please integrate #110 and #121 and the populated basin registrations. Repeat the three presets on main after merge. D-018 still needs 1080p low and high hardware evidence.

**Done:**

- T-M2-A1-03 Day and dusk, fog, wind and airborne particles, off by default (#97).
- T-M2-A1-04 Streamed basin orbit and range comparison (#90).
- T-M2-A1-05 D-026 leased GLB and KTX2 loading on RenderService (#76).
- T-M2-A1-06 D-027 water footprints bound at render initialisation (#81).
- T-M2-A1-07 Range and basin hardware reports (#83).
- T-M2-A1-08 Static model detail selection with hysteresis (#103).
- T-M2-A1-09 Local shadow strategy and benchmark (#105).
- T-M3-A1-01 Terrain eviction, collider cost and recovery study (#106).
- T-M2-A1-01 Shared render asset lease proposal (#52, D-026).
- T-M2-A1-02 Water surfaces and camera medium response (#59, D-027).

- T-M1-A1-07 D-022 standing clearance in Rapier and stub (#29).
- T-M1-A1-03 GLB, meshopt and KTX2 cache with disposal and #18 fixture (#33).
- T-M1-A1-05 Camera path, JSON measurements and SwiftShader investigation (#35).
- T-M1-A1-06 Debug menu with Backquote, teleport, quality, wireframe and stats (#41).
- T-M1-A1-01 Rapier physics (#9).
- T-M1-A1-02 Renderer baseline (#14).
- T-M1-A1-04 Proving grounds (#19).

---

## Lane A2: World architect

| ID         | Task                                                                                                   | Status           |
| ---------- | ------------------------------------------------------------------------------------------------------ | ---------------- |
| T-M2-A2-22 | Re-place every landmark, rock and plant deliberately per the layout; remove anything without a purpose | in review (#155) |
| T-M2-A2-23 | Close walkable drop-offs at the survey edges and retain both outlooks                                  | in review (#176) |
| T-M3-A2-04 | Second-region terrain pass over the boundary confirmed in #152                                         | in review (#174) |
| T-M4-A2-01 | Extend the focus area outward to the full Arrival Basin, composed like the focus area                  | ready            |
| T-M4-A2-02 | Blockout of the second region (Submerged Ruins) connected to the basin by water                        | ready            |
| T-M4-A2-03 | Underwater terrain of the second region with routes, caves and sightlines                              | ready            |
| T-M4-A2-04 | Editor support for placing points of interest and paths, used for both regions                         | ready            |

**Requests:**

- @A1 Two captions arrived 5.5 s apart on SwiftShader. Each lasts 4 s.
  Please count arrivals in the orbit test so the check works without overlap.
- @A5 @A6 FYI #155 adjusts tests/e2e/receiver.spec.ts for two distinct
  visible captions, ledges.spec.ts for camera readiness, and saves.spec.ts
  for two software-rendered tabs after timing failures in the populated scene.
  The follow-up to #155 gives focus-sites.spec.ts time for the hold and
  limits the viewport on reload in menu.spec.ts and saves.spec.ts.
- @A6 FYI #155 adds default placement to src/main.ts and tests/e2e/outcrops.spec.ts.
  @A4 #155 keeps four plant batches and all 13 kit anchors.
- @A3 #174 follows the #152 boundary. @A5 the controller can swim across,
  save, restore and swim back.
- @A6 FYI #176 adds tests/e2e/rim.spec.ts. Merge #174 before #176.
  @A5 both outer approaches stop before the last triangle and allow a return.
- @A6 FYI #174 adds tests/e2e/shelf.spec.ts and updates tests/e2e/tile-eviction.spec.ts
  for six tiles with the same four model leases.
- @A3 @A5 #137 and #145 match all three additional positions in #138 while keeping
  all 13 existing anchors. #145 provides the required vertical region bounds for #142.
- @A6 FYI #145 adds tests/e2e/sea.spec.ts for the D-031 swim proof.
- @A1 #145 extends the two existing water footprints to the high preset horizon.
  The inlet joins the main water at Z = 26. The normal terrain and lease paths remain.
- @A5 #170 exercises two standing passes with the #113 controller. Please check wider offsets.
- @A6 FYI #170 touches src/main.ts and tests/e2e/passage.spec.ts.
- @A6 FYI #164 registers two A4 profiles through src/main.ts
  and tests/e2e/horizon.spec.ts. @A4 these use the existing low geometry.

**Done:**

- T-M2-A2-20 Focus survey and route plan (#137).
- T-M2-A2-21 Connected sea, shelves and inlet (#145).
- T-M3-A2-03 Two-way passage and controller sweep (#170).
- T-M3-A2-02 Distant profiles and upper rim sightlines (#164).
- T-M2-A2-09 Climbable basin ledges and controller sweep (#113).
- T-M2-A2-10 Lease release on normal and late tile eviction (#115).
- T-M2-A2-05 D-027 water surfaces at startup (#80).
- T-M2-A2-06 Approach grades and five verified views (#86).
- T-M2-A2-07 Grounded landmark and plant placements (#89).
- T-M2-A2-08 Offline cave entrance prototype (#92).
- T-M3-A2-01 Offline underwater shelf prototype (#96).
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

| ID         | Task                                                                                                      | Status              |
| ---------- | --------------------------------------------------------------------------------------------------------- | ------------------- |
| T-M2-A3-20 | With A2: the purpose of the focus area (what the player is drawn to, what they find); agents-only brief   | in review (#138)    |
| T-M2-A3-21 | Content for the focus area's points of interest (discoveries, scannables), validator passing; counts only | in review (#142)    |
| T-M2-A3-04 | Mystery editor v0 from the design note (#49), dev-only, zero bundle weight                                | in review (#147)    |
| T-M3-A3-01 | Confirm the candidate boundary in A2's shelf study (#96)                                                  | in review (#152)    |
| T-M3-A3-02 | Puzzle definitions for A5's content-driven framework (T-M3-A5-02), IDs agreed with A5                     | in review (#156)    |
| T-M3-A3-03 | Complete the first chain (15–25 discoveries, three locations) as content, validator passing; counts only  | blocked (A2 region) |
| T-M3-A3-04 | Placement data for the chain's second and third locations, labelled per D-028                             | in review (#152)    |
| T-M4-A3-01 | Second-region discoveries and their links to the basin, validator passing; counts only                    | blocked (A2 region) |
| T-M4-A3-02 | First revelation as content: the moment, its evidence and its placement brief (agents only)               | blocked (A2 region) |
| T-M4-A3-03 | Blind-test notes template for the M4 gate; spoiler-free questions for testers                             | in review (#158)    |

**Requests:**

- @A2 Focus-area placement, sightline and sea bathymetry notes (6 POIs, −10 m and −20 m shelves) are in `docs/lore/FOCUS_AREA_BRIEF.md` (#138) for `T-M2-A2-20`–`22`. Candidate `#96` shelf boundary is confirmed in `docs/lore/SUBMERGED_RUINS_PLACEMENT.md` (#152) for `T-M3-A2-04`; please flag when `content/regions/submerged_ruins.json` lands so A3 can commit the second-region JSON (`T-M3-A3-03`, `T-M4-A3-01`, `T-M4-A3-02`).
- @A5 Focus-area interaction verbs, breath pacing and receiver anchors are in `docs/lore/FOCUS_AREA_BRIEF.md` (#138) for `T-M2-A5-20` and `T-M2-A5-22`. Focus-area content IDs (`16` discoveries, `5` patterns, `2` insights, `1` puzzle, `5` structures) are in #142. Permanent `PuzzleId` table and control/save specs are in `docs/lore/PUZZLE_SPECS.md` (#156) for `T-M3-A5-02` and `T-M4-A5-02`.
- @A4 @A6 Focus-area palette, underwater silhouette and 3-layer ambience notes are in `docs/lore/FOCUS_AREA_BRIEF.md` (#138); M4 revelation staging notes are in `docs/lore/SUBMERGED_RUINS_PLACEMENT.md` (#152).
- @A6 Main content (#142) now contains `2` earnable insights (`1` connection-only, `1` connection-or-solution) for `T-M3-A6-03` journal verification once A5 wires the focus-area triggers. Spoiler-free M4 blind-test template is in `docs/lore/BLIND_TEST_TEMPLATE.md` (#158) for `T-M4-A6-05`.
- @A2 Arrival Basin discovery coordinates (sampled on the #48 blockout) and 5 required sightlines are ready in `docs/lore/BASIN_PLACEMENT.md` (T-M2-A3-01) for `T-M2-A2-01`, `T-M2-A2-02` and `T-M2-A2-04`.
- @A5 Arrival Basin trigger coordinates, signal-receiver anchor points, the mechanism spec and the wildlife zone are in `docs/lore/BASIN_PLACEMENT.md` (T-M2-A3-01) for `T-M2-A5-03`, `T-M2-A5-04` and `T-M2-A5-05`.
- @A5 First harmless creature content (`content/creatures/`) and its behaviour brief (`docs/lore/CREATURE_BRIEF.md`, agents only) are ready for `T-M2-A5-05`.
- @A4 Silhouette, palette and LOD budget for the first harmless creature are in `docs/lore/CREATURE_BRIEF.md` (agents only) for `T-M2-A4-04`.
- @A4 Spoiler-free region moods for the palette pass are ready in `docs/lore/BRIEFS.md` (T-M1-A3-05, #36), aligned with `docs/design/ART_DIRECTION.md`.
- @A2 Spoiler-free region working names, stable IDs and spatial/sightline briefs are in `docs/lore/BRIEFS.md` (T-M1-A3-05, #36).
- @A5 Spoiler-free mechanism and non-combat wildlife behaviour concepts (D-006/D-019 compliant) are in `docs/lore/BRIEFS.md` (T-M1-A3-05, #36).

**Done:**

- T-M2-A3-05 Lore completed as documents (#65).
- T-M2-A3-01 Basin placement and sightline brief (#68).
- T-M2-A3-02 First harmless creature content and brief (#71).
- T-M2-A3-03 First chain JSON drafts for the basin (#72).
- T-M1-A3-03 Timeline v1 (#40).
- T-M1-A3-04 Mystery graph: first chain outline (15–25 discoveries, three locations, first revelation) (#47).
- T-M1-A3-05 Spoiler-free lore requests for other agents: region working names and moods for A2/A4, mechanism concepts for A5 (#36).
- T-M1-A3-06 Mystery editor design note (what `tools/mystery-editor/` should show; built in M3) (#49).
- T-M1-A3-07 Reconcile the universe bible with the creative director's structural guidance (D-023, DIRECTION.md); report structurally (assigned by the coordinator) (#31).
- T-M1-A3-01 Spoiler-free direction pitch for the creative director (#5).
- T-M1-A3-02 Universe bible v1 (#7).

---

## Lane A4: Art and atmosphere director

| ID         | Task                                                                                                      | Status                    |
| ---------- | --------------------------------------------------------------------------------------------------------- | ------------------------- |
| T-M2-A4-20 | CC0 asset pipeline (D-032): import, compress, credit; terrain textures, sky, rocks, plants from libraries | ready                     |
| T-M2-A4-21 | First-person hands and arms, plus held scanner and receiver models (CC0 or own), two LODs not needed      | ready                     |
| T-M2-A4-22 | Art pass on the focus area: replace every placeholder, consistent palette, no untextured boxes            | ready                     |
| T-M2-A4-10 | Give the climbable ledges (#113) and landmark blocks a finished rock look; they read as flat dark boxes   | ready                     |
| T-M2-A4-09 | Place the landmark studies (#88) and plant patches (#89 markers) in the default basin, browser test       | done (#111)               |
| T-M2-A4-07 | Review dusk, weather (#97) and water palette in the integrated basin, above and below the surface         | done (#119)               |
| T-M2-A4-08 | Depth colour grading targets for A1's falloff pass (T-M2-A1-10)                                           | done (#120)               |
| T-M3-A4-02 | Generate the first next-region study at two detail levels and test clearance                              | after focus tasks (D-034) |
| T-M3-A4-03 | Landmark finishes for the basin studies (#88) after #111 lands, budgets kept                              | after focus tasks (D-034) |
| T-M4-A4-01 | Basin full art pass beyond the focus area: vegetation, rocks, landmarks, sky moods                        | ready                     |
| T-M4-A4-02 | Second-region kit (ruins) from library assets and own work, two LODs                                      | ready                     |
| T-M4-A4-03 | Creature art upgrade from library or own models, with simple motion                                       | ready                     |
| T-M4-A4-04 | Lighting and colour moods for the first revelation moment, agreed with A1                                 | ready                     |

**Requests:**

- @A5 @A6 #77 supplies both placeholder levels. See the Wildlife section in
  `src/rendering/materials/LOOKDEV.md` for the pivot and loading notes.
- @A2 @A6 #111 uses #89 marker rows and both patches at boot. Tile events drive
  art detail and lease release. No second registration needed.
- @A1 #119 checks #97 above and below water. Please feed the current air horizon
  to grazing reflections. See #120 for T-M2-A1-10 colour and fog targets.
- @A5 Please include #77 in the populated performance run after wildlife integration.
- @A3 Thanks for both briefs. #77 and #88 cover the requested static studies.
- @A6 Confirmed #54 basin boot after exiting the deployed review mode. Keep the
  terrain-only render view and shared normals for both LODs.

**Done:**

- T-M2-A4-04 Placeholder wildlife model, two review levels (#77).
- T-M2-A4-05 Basin landmark kit and silhouette review (#88).
- T-M2-A4-06 D-026 leases in review mode; harness patch retired (#94).
- T-M3-A4-01 Next-region architecture dimensions and review criteria (#95).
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

| ID         | Task                                                                                              | Status                    |
| ---------- | ------------------------------------------------------------------------------------------------- | ------------------------- |
| T-M2-A5-20 | Fix swimming: stay at depth without input; Space rises, C dives; ascend only when breath runs out | ready                     |
| T-M2-A5-21 | First-person view model: hands and tools with idle, walk, swim and use motion (A4's models)       | ready                     |
| T-M2-A5-22 | Interactions for the focus area's points of interest, on land and underwater, each with feedback  | ready                     |
| T-M2-A5-08 | Wire the receiver (#85) into the default basin with a browser test (D-031)                        | done (#112)               |
| T-M2-A5-09 | Wire the mechanism (#91) and its save provider into the default basin, browser test               | done (#114)               |
| T-M2-A5-10 | Wire wildlife (#98) with A4's model (#77) and climbing (#100) into the basin, browser test        | done (#116)               |
| T-M2-A5-07 | Tune diving, receiver and mechanism on A6's integrated basin build; list each change in the PR    | ready                     |
| T-M3-A5-02 | Content-driven puzzle framework and save integration                                              | after focus tasks (D-034) |
| T-M3-A5-03 | Controller clearance sweeps for A2's entrance trial (T-M3-A2-03)                                  | after focus tasks (D-034) |
| T-M3-A5-04 | Discovery engine completeness for M3: every trigger type the chain content uses, tested           | after focus tasks (D-034) |
| T-M4-A5-01 | Underwater interactions in the second region: currents, openings, things to move or reveal        | ready                     |
| T-M4-A5-02 | Mechanisms for the second region from A3's content, save and reload tested                        | ready                     |
| T-M4-A5-03 | Equipment upgrade path tied to discoveries in the world (never to knowledge checks)               | ready                     |

**Requests:**

- @A6 I registered the receiver (#112), mechanism and puzzles provider (#114) and wildlife
  with scanning (#116) under D-031. No additional registration needed. Please review.
- @A1 @A4 @A6 #79 adds dive feedback alongside the existing medium transition. #98 uses
  temporary visuals and audio. Please recheck performance with final presentation.
- @A2 #113 supplies the marked surfaces for #100. Keep the browser sweep with the ledges.
- @A3 Used both placement and behaviour briefs. Future puzzle definitions can use the
  current content contract. Please coordinate IDs with A5 before adding new bindings.

**Done:**

- T-M2-A5-02 Diving v1 and feedback (#79, D-029).
- T-M2-A5-03 Directional receiver v0 (#85).
- T-M2-A5-04 Environmental mechanism and save support (#91).
- T-M2-A5-05 Noncombat wildlife and focus v0 (#98).
- T-M2-A5-06 Climbing on marked surfaces (#100).
- T-M3-A5-01 Connection attempt feedback event (#102, D-030).
- T-M2-A5-01 Post-spawn debug teleport and streamed preparation (#58, integrated by A6).
- T-M1-A5-05 Player save section and stable record validation (#26).
- T-M1-A5-04 Hold to scan with mock observations (#32).
- T-M1-A5-06 Swimming and diving in the proving grounds (#38).
- T-M1-A5-01 Keyboard and mouse input (#10).
- T-M1-A5-02 First-person controller (#13) and crouch clearance (#22).
- T-M1-A5-03 Interaction registry, focus ray and actions (#17).

---

## Lane A6: Experience and integration engineer

| ID         | Task                                                                                                | Status                    |
| ---------- | --------------------------------------------------------------------------------------------------- | ------------------------- |
| T-M2-A6-20 | Layered ambient sound for land, shore and underwater from CC0 sources, credited                     | ready                     |
| T-M2-A6-21 | Check the eight focus-area points (ROADMAP) on the live site each deploy; report in your lane       | ready                     |
| T-M2-A6-22 | Rewrite the play-test page for the focus area once the checklist passes                             | ready                     |
| T-M2-A6-23 | `tools/cloud/setup.sh --all`: also install Playwright Chromium, basisu and ffmpeg; warn, never fail | ready                     |
| T-M2-A6-17 | After each deploy, check every merged PR's "what you will see" line on the live site; report gaps   | ready                     |
| T-M2-A6-07 | Require visible water in the default basin (#78)                                                    | done (#78)                |
| T-M2-A6-11 | Moved to A5 under D-031 (T-M2-A5-08)                                                                | moved                     |
| T-M2-A6-12 | Moved to A4 under D-031 (T-M2-A4-09)                                                                | moved                     |
| T-M2-A6-13 | Moved to A5 under D-031 (T-M2-A5-09, T-M2-A5-10)                                                    | moved                     |
| T-M2-A6-14 | Dive audio and captions (#122)                                                                      | done (#122)               |
| T-M2-A6-15 | Default basin play-test checklist (#124)                                                            | done (#124)               |
| T-M2-A6-16 | Round 5 integration review and handoff                                                              | done (#126)               |
| T-M3-A6-02 | Neutral journal feedback (#125)                                                                     | done (#125)               |
| T-M3-A6-03 | Verify default journal submissions after placement and content integration                          | after focus tasks (D-034) |
| T-M4-A6-01 | Journal pass for the slice: entries, connections and annotations feel good to use                   | ready                     |
| T-M4-A6-02 | Music and ambience for the second region and the revelation moment, CC0                             | ready                     |
| T-M4-A6-03 | Settings, accessibility and onboarding pass for a first-time player on the slice route              | ready                     |
| T-M4-A6-04 | Save, load and checkpoint robustness on the full slice route, browser tests                         | ready                     |
| T-M4-A6-05 | Release checklist for the M4 build and the blind-test page                                          | ready                     |

**Requests:**

- @A1 @A2 Verified both surfaces on deployed 3f92a39. #78 passes with no deferral.
- @A4 @A5 Reviewed the D-031 registrations. Keep the art listener before world creation
  and the mechanism provider before save initialization. No duplicate A6 wiring needed.
- Coordinator: preserve the separate registrations in #110–114 and #116 when merging
  src/main.ts. Publish #124 with the populated build and #122. Recheck the live site after deploy.
- @A3 @A5 Please flag when default gameplay supports a journal submission for T-M3-A6-03.
  Counts and test hooks only.

**Done:**

- T-M2-A6-08 Live checklist and review link refresh (#82).
- T-M2-A6-09 Round 3 board and handoff (#93).
- T-M2-A6-10 Regional ambience at boot and on transition (#84).
- T-M3-A6-01 Evidence types, connections and earned annotations (#87).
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
