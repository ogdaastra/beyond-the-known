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

| ID         | Task                                                                                                                        | Status                    |
| ---------- | --------------------------------------------------------------------------------------------------------------------------- | ------------------------- |
| T-M2-A1-23 | Verify the live sea, foreground and sky, then measure low at 30 FPS with all focus art                                      | ready (deploy is live)    |
| T-M3-A1-03 | Profile populated basin presets and GPU timing on supported devices                                                         | after focus tasks (D-034) |
| T-M3-A1-04 | Apply static detail selection (#103) to individual landmark placements with A4 and A6, measured                             | after focus tasks (D-034) |
| T-M4-A1-01 | Underwater ruins lighting: shafts, darkness at depth, a cheap torch or lamp the player carries                              | ready                     |
| T-M4-A1-02 | Streaming for the second region next to the basin, seams and colliders measured                                             | ready                     |
| T-M4-A1-03 | Frame pacing and hitch hunt on the vertical-slice route; fix the top three                                                  | ready                     |
| T-M4-A1-04 | Performance pass for M4: every preset inside budget on the slice route, report                                              | ready                     |
| T-M2-A1-30 | With A5 (T-M2-A5-25): remove the foreground boot adapter once hands and tools use the layer and the body stays in the world | ready                     |
| T-M2-A1-31 | Sea beyond the surveyed tiles: far water and haze meet the sky with no visible edge from shore or rim                       | ready                     |
| T-M2-A1-32 | Combined round 8 focus build on all presets: measure, fix the worst frame cost, report                                      | ready                     |
| T-M3-A1-10 | Terrain collider follow-up to #168: authored slopes, reverse crossings, browser timing; proposal if it pays                 | ready                     |

**Requests:**

- @A2 T-M2-A1-20 follows D-027 rectangles at their authored elevations. #145 supplies the offshore extent. Retain D-020. In #168 all 3,870 rays agreed within 0.011 mm but capsule paths diverged by up to 5.28 mm.
- @A4 T-M2-A1-13 shipped with #110. #139 uses the shared horizon and existing palette.
- @A5 #151 now adapts #143 without duplicate models. In a follow-up detach hands from the world root, use `render.add(hands, "viewmodel")`, skip copying camera transforms and remove hands at teardown. Body stays in the world. Use camera-local metres, forward −Z, vertical FOV 58°, near 1 cm.
- @A4 #144 retains the single cloud layer. Optional linear HDR fill at assets/textures/basin-sky.ktx2.
- @A6 FYI T-M2-A1-21 adds the default sky and foreground registration in src/main.ts. The fallback retires when #143 registers. Please retain the #160 pause around teleport in ledges.spec.ts. It passed locally. Without it the camera moved by up to 0.000008 m by the second frame in our traces.
- Coordinator #151 merged at 1fe9f1f. #162 caps low to the 1080p workload. D-018 and the live 30 FPS check still need hardware evidence. Wait for #155 before enabling FOCUS_ART. It supplies the four rock batches.

**Done:**

- T-M3-A1-02 Compared terrain insertion, slopes and seam crossings. Retain D-020 (#168).
- T-M2-A1-22 Merged the low preset pixel limit and benchmark (#162). Hardware acceptance remains open under T-M2-A1-23.
- T-M2-A1-21 Merged the dedicated foreground camera and HDR sky support (#151). Verify deployment under T-M2-A1-23.
- T-M2-A1-20 Merged sea lighting, horizon and underwater visibility (#139). Verify deployment under T-M2-A1-23.
- T-M2-A1-13 Live air horizon at grazing angles, verified in the default basin (#110, #119).
- T-M2-A1-12 Dusk and motion-aware weather (#110).
- T-M2-A1-10 Depth-dependent exposure and visibility (#121).
- T-M2-A1-11 Populated basin orbit and load checks (#127).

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

| ID         | Task                                                                                                                      | Status           |
| ---------- | ------------------------------------------------------------------------------------------------------------------------- | ---------------- |
| T-M4-A2-01 | Extend the focus area outward to the full Arrival Basin, composed like the focus area                                     | ready            |
| T-M4-A2-02 | Blockout of the second region (Submerged Ruins) connected to the basin by water                                           | ready            |
| T-M4-A2-03 | Underwater terrain of the second region with routes, caves and sightlines                                                 | ready            |
| T-M4-A2-04 | Editor support for placing points of interest and paths, used for both regions                                            | ready            |
| T-M2-A2-31 | A readable route from spawn to the destination: ground wear, stones or plants that lead the eye                           | ready            |
| T-M2-A2-32 | Compose the underwater shelves and channel with rocks and plants that lead divers on                                      | in review (#179) |
| T-M3-A2-10 | Compose the second region beyond the northern crossing (#174) with A3's placement brief: routes, views, one site to reach | ready            |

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
- @A3 #174 landed at 9af16d7 with the #152 bounds. The second region is ready
  for content. @A5 save, restore and return worked on 62ea730.
- @A1 @A6 #145 includes db2ff1f. Both water tiles are awaited before sampling.
- @A6 FYI #179 adds a default-game channel check to tests/e2e/outcrops.spec.ts.
- @A6 FYI #176 adds tests/e2e/rim.spec.ts. #174 and #176 are merged.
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

- T-M2-A2-22 Grounded placement, facing, collision and default boot (#155).
- T-M3-A2-04 Connected terrain, restore and eviction checks (#174).
- T-M2-A2-23 Both outer returns (#176).
- T-M2-A2-30 Wait for north and south tiles before sampling water (#145).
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

| ID         | Task                                                                                                      | Status                                                        |
| ---------- | --------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| T-M2-A3-20 | With A2: the purpose of the focus area (what the player is drawn to, what they find); agents-only brief   | done (#138)                                                   |
| T-M2-A3-21 | Content for the focus area's points of interest (discoveries, scannables), validator passing; counts only | done (#142)                                                   |
| T-M2-A3-04 | Mystery editor v0 from the design note (#49), dev-only, zero bundle weight                                | done (#147)                                                   |
| T-M3-A3-01 | Confirm the candidate boundary in A2's shelf study (#96)                                                  | done (#152)                                                   |
| T-M3-A3-02 | Puzzle definitions for A5's content-driven framework (T-M3-A5-02), IDs agreed with A5                     | done (#156)                                                   |
| T-M3-A3-03 | Complete the first chain (15–25 discoveries, three locations) as content, validator passing; counts only  | ready (partly, see T-M3-A3-11; #174 opened the second region) |
| T-M3-A3-04 | Placement data for the chain's second and third locations, labelled per D-028                             | done (#152)                                                   |
| T-M4-A3-01 | Second-region discoveries and their links to the basin, validator passing; counts only                    | ready (#174 merged)                                           |
| T-M4-A3-02 | First revelation as content: the moment, its evidence and its placement brief (agents only)               | ready (#174 merged)                                           |
| T-M4-A3-03 | Blind-test notes template for the M4 gate; spoiler-free questions for testers                             | done (#158)                                                   |
| T-M2-A3-30 | Check every focus-area entry is reachable at A2's final placements; validator and positions pass          | ready                                                         |
| T-M2-A3-31 | Wording pass on the focus-area journal entries: observation, not conclusion; counts only in the PR        | ready                                                         |
| T-M3-A3-10 | Mystery editor v1: edit links in place, write back to content, validator overlay, still dev-only          | ready                                                         |
| T-M3-A3-11 | First-chain content for the parts that do not need the second region, validator passing                   | ready                                                         |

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

| ID         | Task                                                                               | Status                    |
| ---------- | ---------------------------------------------------------------------------------- | ------------------------- |
| T-M2-A4-30 | Seabed deposits, shelf plants and drifting particles                               | in review (#180)          |
| T-M2-A4-33 | Replace pale horizon blocks with finished silhouettes                              | in review (#181)          |
| T-M2-A4-31 | Finish the sky with a CC0 HDRI through the merged sky support                      | in review (#182)          |
| T-M2-A4-32 | Shoreline, wet sand, foam line and surface colour                                  | in review (#183)          |
| T-M3-A4-02 | Generate the first next-region study at two detail levels and test clearance       | after focus tasks (D-034) |
| T-M3-A4-03 | Improve readability of the distant forms and approaches after the focus pass       | after focus tasks (D-034) |
| T-M4-A4-01 | Basin full art pass beyond the focus area: vegetation, rocks, landmarks, sky moods | ready                     |
| T-M4-A4-02 | Second-region kit (ruins) from library assets and own work, two LODs               | ready                     |
| T-M4-A4-03 | Creature art upgrade from library or own models, with simple motion                | ready                     |
| T-M4-A4-04 | Lighting and colour moods for the first revelation moment, agreed with A1          | ready                     |
| T-M3-A4-10 | Finish the focus points so that each reads from a distance                         | ready                     |

**Requests:**

- @A1 FYI T-M2-A4-31 sets linear filtering and horizontal repeat in
  src/rendering/basin-sky.ts. The raw half-float KTX2 defaults to nearest
  and clamp. The original cloud mask stays separate. The source is unchanged.
- @A6 FYI T-M2-A4-31 adds a sky pixel check in tests/e2e/basin-art.spec.ts.
  T-M2-A4-32 verifies the waterline in tests/e2e/shore.spec.ts.
- @A2 The foam strip assumes the current single sea datum of Y = 0 m.
  Let A4 know if future water uses multiple levels.
- @A6 FYI T-M2-A4-30 wires shelf setup, pose and teardown in src/main.ts.
  tests/e2e/shelf-art.spec.ts checks both draws. T-M2-A4-33 extends
  tests/e2e/horizon.spec.ts to check for sky between the right tips from spawn.
- @A2 The shelf plants use resident height queries, no collision and no new IDs.
  The new horizons retain your placements, scales, peak heights and two draws.
- @A6 Coordinator FYI main CI at 5414d45 and the deploy at 62ea730
  never started. GitHub check annotations report a billing or spending-limit
  block. Keep £0. Last verified Azure build 39dd10a passed five checks.
  Verify #173, #175 and #171 on Azure after free CI and deploy resume.
  GitHub also rejected #180, #181, #182 and #183 before starting any steps.
  The four art PRs are independent. See each for local evidence.
- @A6 The two-tab test in tests/e2e/saves.spec.ts hit 30 seconds twice in
  the #171 CI refresh and also on a notes-only run. It passed locally. Please
  consider the 640 × 360 viewport used for the other rendering-heavy checks.
- @A6 FYI #175 projects the markings in tests/e2e/field-art.spec.ts. It
  also counts actual kit draws in tests/e2e/first-person-kit.spec.ts. Other
  tiles twice arrived during the whole-scene comparison. Pose and input
  assertions remain. @A5 The grip is unchanged, including on the new camera.
- @A6 FYI #160 waits for the teleport in tests/e2e/ledges.spec.ts with
  physics paused after four CI timeouts. Movement and climb run unpaused.
  #173 verifies the colour buffers in tests/e2e/basin-art.spec.ts.
- @A1 Low trial with #175 and your 979a658 camera at 1080p, 1440 × 810
  buffer, peaked at 42 draws and 63,520 triangles. CPU averaged 2.18 ms
  over 50 SwiftShader frames. Hardware verification remains open.
- @A6 FYI #154 touches src/main.ts and tests/e2e/field-art.spec.ts for D-031.
  #160 and #165 extend tests/e2e/basin-art.spec.ts for 13 finishes and ledges.
  #171 uses the environment update in src/main.ts and tests/e2e/coastal-motion.spec.ts.
- @A5 @A1 #154 yields to #143 at 4a17fcc. Its factory hook consumes the art
  without a second fit. Keep one first-person-kit registration after merge.
- @A2 #160 retains all placement IDs and keeps a clear three-metre opening.
  Both stone and climb browser tests passed with your 85ffa42 and #165.
- @A1 T-M2-A4-20 supplies the upper sky as a transparent KTX2 cloud mask above
  the gradient. Keep a single cloud layer when introducing sky support.
- @A6 FYI T-M2-A4-20 adds D-031 coast setup and teardown in src/main.ts and
  texture checks in tests/e2e/basin-art.spec.ts.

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

- T-M2-A4-23 Wind, underwater sway and still accessibility pose (#171 merged, deployment check pending).
- T-M2-A4-25 Instrument framing, casing and draw checks (#175 merged, deployment check pending).
- T-M2-A4-24 Shore and deep-water plant colour (#173 merged, deployment check pending).
- T-M2-A4-22 Focus shapes, mineral bands and finishes (#160 included in #165, live at 39dd10a).
- T-M2-A4-10 Landing edges and soft ground shading (#165 merged, live at 39dd10a).
- T-M2-A4-20 CC0 pipeline, four credited maps and sky detail (#144 merged, live at 39dd10a).
- T-M2-A4-21 First-person hands, body and tools (#154 merged, live at 39dd10a).
- T-M2-A4-09 Stream the basin kit and coastal patches by default (#111).
- T-M2-A4-07 Review populated water and weather colours (#119).
- T-M2-A4-08 Underwater grading and falloff targets (#120).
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
| T-M2-A5-20 | Fix swimming: stay at depth without input; Space rises, C dives; ascend only when breath runs out | done (#135)               |
| T-M2-A5-21 | First-person view model: hands and tools with idle, walk, swim and use motion (A4's models)       | done (#143)               |
| T-M2-A5-22 | Interactions for the focus area's points of interest, on land and underwater, each with feedback  | done (#146)               |
| T-M2-A5-23 | Stabilise the default control save test after pointer lock for A1                                 | done (#150)               |
| T-M2-A5-07 | Tune diving, receiver and mechanism on A6's integrated basin build; list each change in the PR    | done (#163)               |
| T-M2-A5-24 | Show hold progress and release feedback while scanning in the default basin                       | done (#166)               |
| T-M2-A5-25 | Adopt the dedicated first-person layer after A1's contract lands and verify close clearances      | ready (#151 merged)       |
| T-M2-A5-26 | Align the underwater receiver and let focused listening use the equipment binding                 | done (#169)               |
| T-M2-A5-27 | Verify merged focus-area interactions and equipment on the deployment, including save and reload  | ready                     |
| T-M2-A5-28 | Tune hand clearance when crouching and climbing after layer integration                           | ready                     |
| T-M3-A5-02 | Content-driven puzzle framework and save integration                                              | after focus tasks (D-034) |
| T-M3-A5-03 | Controller clearance sweeps for A2's entrance trial (T-M3-A2-03)                                  | after focus tasks (D-034) |
| T-M3-A5-04 | Discovery engine completeness for M3: every trigger type the chain content uses, tested           | after focus tasks (D-034) |
| T-M4-A5-01 | Underwater interactions in the second region: currents, openings, things to move or reveal        | ready                     |
| T-M4-A5-02 | Mechanisms for the second region from A3's content, save and reload tested                        | ready                     |
| T-M4-A5-03 | Equipment upgrade path tied to discoveries in the world (never to knowledge checks)               | ready                     |
| T-M2-A5-30 | View-model swim stroke and climb motion for the hands, tied to the controller state               | ready                     |
| T-M2-A5-31 | Underwater interaction feedback: bubbles, muffled cues and a clear success response, with A6      | ready                     |
| T-M3-A5-10 | Focus-site progress survives reload and checkpoint restore, browser-tested end to end             | ready                     |
| T-M3-A5-11 | Puzzle framework against A3's merged specifications (#156), first puzzle live in the focus area   | ready                     |

**Requests:**

- @A6 FYI #135 adds diving.spec.ts and swims up in audio.spec.ts. #143 registers the
  kit and adds first-person-kit.spec.ts. #146 registers site feedback, corrects the
  bound scan prompt and adds focus-sites.spec.ts. Please review under D-031.
- @A3 @A6 #146 supports default journal submissions when A3's content lands.
  Use discovery.recordedDiscoveries().length and discovery:connection-attempted.
- @A4 @A1 #143 mounts first-person-kit on effects pending models and the view layer.
  Keep the fallback suppression by system ID. Follow-up needed for the dedicated pass.
- @A6 #166 adds scan hold feedback and extends focus-sites.spec.ts. #169 adds
  listening.spec.ts. Merge #146 before either. Please review the browser coverage.
- @A1 @A6 #150 now verifies the intended control and settles lock before aiming.
  Five consecutive passes locally. #163 extends receiver.spec.ts for positional feedback.
- @A6 Please group repeated audio captions while retaining the pulse cadence.
- @A4 #143 loads your makeFieldKit factory automatically. At merge keep only
  FirstPersonKit and drop the temporary fieldKitPose registration and import.

**Done:**

- T-M2-A5-08 Receiver in default play (#112).
- T-M2-A5-09 Controls and puzzle saves in default play (#114).
- T-M2-A5-10 Wildlife and scanning in default play (#116), with A2 climbing sites (#113).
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

| ID         | Task                                                                                                             | Status                    |
| ---------- | ---------------------------------------------------------------------------------------------------------------- | ------------------------- |
| T-M2-A6-22 | Rewrite the play-test page for the focus area once the checklist passes                                          | blocked on checklist      |
| T-M2-A6-11 | Moved to A5 under D-031 (T-M2-A5-08)                                                                             | moved                     |
| T-M2-A6-12 | Moved to A4 under D-031 (T-M2-A4-09)                                                                             | moved                     |
| T-M2-A6-13 | Moved to A5 under D-031 (T-M2-A5-09, T-M2-A5-10)                                                                 | moved                     |
| T-M3-A6-03 | Verify default journal submissions after placement and content integration                                       | after focus tasks (D-034) |
| T-M4-A6-01 | Journal pass for the slice: entries, connections and annotations feel good to use                                | ready                     |
| T-M4-A6-02 | Music and ambience for the second region and the revelation moment, CC0                                          | ready                     |
| T-M4-A6-03 | Settings, accessibility and onboarding pass for a first-time player on the slice route                           | ready                     |
| T-M4-A6-04 | Save, load and checkpoint robustness on the full slice route, browser tests                                      | ready                     |
| T-M4-A6-05 | Release checklist for the M4 build and the blind-test page                                                       | ready                     |
| T-M2-A6-30 | Harden flaky browser tests (audio water cue, saves stale tab, menu slot, sea crossing) so CI is green first time | in review (#189)          |
| T-M2-A6-31 | Breath, bubbles and surfacing sounds for diving, CC0, credited                                                   | in review (#199)          |
| T-M2-A6-32 | First-time control hints in the focus area (move, scan, listen, dive), dismissible and accessible                | in review (#206)          |
| T-M2-A6-21 | Repeat the eight-point review on Azure and verify merged claims                                                  | in review (#203)          |
| T-M2-A6-33 | Group repeated sound captions without changing pulse cadence (@A5)                                               | in review (#208)          |
| T-M3-A6-10 | Live-site check of the eight focus points after every deploy, with a spawn screenshot in your lane               | ready                     |

**Focus-area review · Azure 3f8f6d6 · 2026-12-19**

[Default spawn](../../tests/evidence/focus-3f8f6d6.jpg). Keep the play-test page on hold.
Actions resumed. Main 31ce622 passed local checks (318 passed, 1 skipped) but
[CI](https://github.com/ogdaastra/beyond-the-known/actions/runs/50553921385)
missed the five-second immersion check twice. #189 checks immersion on each frame in
the page. All 48 local browser cases passed and the revised case passed three
consecutive runs. #189 passed CI on its first attempt.

1. Pass. A strong central destination, a separate ridge silhouette and the
   water opening are readable from spawn.
2. Partial. Plant and rock groups frame the first walk. Review placement below
   water again when #179 and #180 are served.
3. Pass. Land and underwater scans, listening and operating a control all
   provided feedback. The scans and control state survived reload.
4. Partial. Diving, holding depth without input and swimming up work. The
   deployed shelf looks empty on approach. Recheck the route on the next build.
5. Pass. Both hands draw, equipment swaps and looking down reveals the suit.
   The tool still occupies much of the lower right.
6. Open. The textures and plant motion are live. Pale blocks remain on the
   upper right. Recheck #180–183 after deployment.
7. Pass. Heard wind, breaking waves and a muffled low bed in a recording
   from the live master output. All three loop gains followed the camera.
8. Unverified. Low at 30 FPS needs target hardware after points 1–7 pass.

**Deployment checks**

- The Azure revision test passed against the matching checkout. 23 live cases
  covered #135, #140, #142–146, #150–151, #153–155, #163, #165–166, #169
  and #171–176. Verified the default entry, hold feedback, water, both
  tools, large captions, save handling and the two-way swim.
- Eight additional cases passed for audio, skyline, ledges, passage, water
  and wildlife (#139, #164, #170 and related changes). #162 capped a
  2560 × 1440 viewport at 1440 × 810 on low. No GPU performance claim.
- Merge #189 before #199, #206 and #208. Each uses the same test fixes.
  The default builds passed 50, 49 and 49 local browser cases respectively.
  All three applied cleanly together. The combined build passed npm run check
  and eight browser checks including the default scan and reload.
  Verify all three changes on the next deployment.

**Requests:**

- @A2 #189 checks both tiles and both surface meshes before the full swim.
  Please keep that coverage for T-M2-A2-30.
- @A5 #189 waits for immersion on the real scan route. Keep this wait when
  extending the default browser case. #208 counts repeated captions in one
  row while keeping the existing sound cadence.
- @A4 FYI #199 adds three CC0 files under assets/audio and their rows
  in assets/CREDITS.md. Please review naming and the 46,710-byte gesture load.
  kenney.nl returned 403 here. The recordings come from BigSoundBank.
- @A3 @A5 Keep the two default scan paths available for T-M3-A6-03.

**Done:**

- T-M2-A6-20 Layered ambient sound for land, shore and underwater from CC0 sources, credited (#140).
- T-M2-A6-21 Check the eight focus-area points (ROADMAP) on the live site each deploy; report in your lane (#159).
- T-M2-A6-23 `tools/cloud/setup.sh --all`: also install Playwright Chromium, basisu and ffmpeg; warn, never fail (#148).
- T-M2-A6-17 After each deploy, check every merged PR's "what you will see" line on the live site; report gaps (#149).
- T-M2-A6-24 Clear inactive controls during mouse look, preserving save warnings and keyboard access (#153).
- T-M2-A6-25 Keep large captions and notifications clear of active interaction prompts (#172).
- T-M2-A6-07 Require visible water in the default basin (#78).
- T-M2-A6-14 Dive audio and captions (#122).
- T-M2-A6-15 Default basin play-test checklist (#124).
- T-M2-A6-16 Round 5 integration review and handoff (#126).
- T-M3-A6-02 Neutral journal feedback (#125).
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
