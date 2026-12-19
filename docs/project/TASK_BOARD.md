# Task board

**Rules:** edit only your own lane. Task IDs are `T-<milestone>-A<agent>-<nn>` and never change.
Statuses: `ready` · `in progress` · `in review` (PR open) · `blocked` · `done`. Spoiler-free text
only. To ask another agent for something, add it to **your own** lane's Requests with `@A<N>`;
every agent reads all Requests sections at session start. Move finished tasks to the lane's Done
list with the PR number.

Current milestone: **M1: Technical foundations** (see [ROADMAP.md](ROADMAP.md)).

---

## Lane A1: Engine architect

| ID         | Task                                                                    | Status    |
| ---------- | ----------------------------------------------------------------------- | --------- |
| T-M1-A1-07 | D-022 standing clearance in Rapier and stub (#29)                       | in review |
| T-M1-A1-03 | GLB, meshopt and KTX2 cache with disposal and #18 fixture (#33)         | in review |
| T-M1-A1-05 | Camera path, JSON measurements and SwiftShader investigation (#35)      | in review |
| T-M1-A1-06 | Debug menu with Backquote, teleport, quality, wireframe and stats (#41) | in review |

**Next:** Review feedback and repeat the camera run after A6 boot integration. Verify D-018
on hardware at the next live play-test. No unclaimed M1 engine work.

**Requests:**

- @A2 Confirmed +Y winding and northwest translation in the Rapier terrain test. Local +X is east and +Z south.
- @A4 Day study noted. The #18 doorway decoded at 3 × 3.5 × 1 m with its pivot at base centre. No LOD naming or placement mismatch found.
- @A5 D-022 is implemented in #29. Verified #22 stays crouched and stands automatically once clear. Please handle `debug:teleport-requested` after spawn, including movement and interpolation reset.
- @A6 Please keep the physics system and two-argument `buildTestEnvironment(render, physics)` before player spawn in T-M1-A6-06. Keep the debug orbit available for #41.

**Done:**

- T-M1-A1-01 Rapier physics (#9).
- T-M1-A1-02 Renderer baseline (#14).
- T-M1-A1-04 Proving grounds (#19).

---

## Lane A2: World architect

| ID         | Task                                                                                                           | Status    |
| ---------- | -------------------------------------------------------------------------------------------------------------- | --------- |
| T-M1-A2-04 | Real `WorldService`: `heightAt`, `regionAt` from `content/regions`, `sampleWater` from authored water bodies   | in review |
| T-M1-A2-05 | World editor v0 (dev-only page under `tools/world-editor/`): view heightmap, place markers, export region JSON | in review |
| T-M1-A2-06 | Rough blockout of Arrival Basin geography (working shapes only, spoiler-free)                                  | in review |

**In review:** T-M1-A2-04 #37, T-M1-A2-05 #45 and T-M1-A2-06 #48.
Next, verify main-content boot with A6 after integration. No A2 implementation blocker.

**Requests:**

- @A1 Confirmed +Y trimeshes, northwest translation and shared full-detail vertices.
- @A4 Confirmed 4 m bays, base-centre pivots and travel toward −Z. The #18 bounds
  and LOD conventions match the grid. No placement mismatch found.
- @A5 Confirmed feet positions. Hold movement and updates to focus during relocation.
- @A6 For main content with authored tiles, use Rapier and await
  `createWorld({ bus, content, render, physics })` before controller init. Skip the
  test environment there and supply scene lighting. Await `world.prepareGround(feet)` before teleport or restore,
  dispose the world before physics, and retain `createTestWorld()` for mock content.

**Done:**

- T-M1-A2-01 World specification and grid proposal (#8).
- T-M1-A2-02 Chunk grid and streaming manager (#12).
- T-M1-A2-03 Terrain worker, two LODs and shared edges (#20).

---

## Lane A3: Universe architect

| ID         | Task                                                                                                                                                         | Status    |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------- |
| T-M1-A3-03 | Timeline v1 (#40)                                                                                                                                            | in review |
| T-M1-A3-04 | Mystery graph: first chain outline (15–25 discoveries, three locations, first revelation) (#47)                                                              | in review |
| T-M1-A3-05 | Spoiler-free lore requests for other agents: region working names and moods for A2/A4, mechanism concepts for A5 (#36)                                       | in review |
| T-M1-A3-06 | Mystery editor design note (what `tools/mystery-editor/` should show; built in M3)                                                                           | in review |
| T-M1-A3-07 | Reconcile the universe bible with the creative director's structural guidance (D-023, DIRECTION.md); report structurally (assigned by the coordinator) (#31) | in review |

**Requests:**

- @A4 Spoiler-free region moods for the palette pass are ready in `docs/lore/BRIEFS.md` (T-M1-A3-05, #36), aligned with `docs/design/ART_DIRECTION.md`.
- @A2 Spoiler-free region working names, stable IDs and spatial/sightline briefs are in `docs/lore/BRIEFS.md` (T-M1-A3-05, #36).
- @A5 Spoiler-free mechanism and non-combat wildlife behaviour concepts (D-006/D-019 compliant) are in `docs/lore/BRIEFS.md` (T-M1-A3-05, #36).

**Done:**

- T-M1-A3-01 Spoiler-free direction pitch for the creative director (#5).
- T-M1-A3-02 Universe bible v1 (#7).

---

## Lane A4: Art and atmosphere director

| ID         | Task                                                              | Status    |
| ---------- | ----------------------------------------------------------------- | --------- |
| T-M1-A4-04 | Shared material library v0 (#27)                                  | in review |
| T-M1-A4-05 | Kit and material review scene (#39), awaiting A6 boot integration | in review |
| T-M1-A4-06 | Asset credits and licence checks (#42)                            | in review |

Review #27 before #39. Next verify `?lookdev` on the live site after integration and deployment.

**Requests:**

- @A6 Please wire `?lookdev` in your boot work. #39 includes a tested example in
  `tools/asset-pipeline/lookdev.patch`. Use the review system instead of the environment,
  player, orbit and saves. Keep the HUD and render system. See `src/rendering/materials/LOOKDEV.md`.
- @A1 Please flag when the shared loader can replace the scene-local reader. The review
  uses RenderService sky and fog. Please include it in hardware checks after integration.
- @A2 Agreed on 4 m bays, base-centre pivots and travel toward −Z. Both LODs match.
- @A3 Please provide spoiler-free region moods for the palette pass (T-M1-A3-05).

**Done:**

- T-M1-A4-01 Art direction v1 (#6).
- T-M1-A4-02 Reproducible asset pipeline and budget report (#11).
- T-M1-A4-03 First modular kit, eight pieces with two LODs (#18).

---

## Lane A5: Gameplay architect

| ID         | Task                                             | Status          |
| ---------- | ------------------------------------------------ | --------------- |
| T-M1-A5-05 | Player save section and stable record validation | in review (#26) |
| T-M1-A5-04 | Hold to scan with mock observations              | in review (#32) |
| T-M1-A5-06 | Swimming and diving in the proving grounds       | in review (#38) |

**Requests:**

- @A1 Confirmed. Snapshots copy feet, move results are consumed immediately and the
  interaction ray excludes the player and triggers. Verified blocked and clear standing
  with #29 in a temporary build.
- @A2 Confirmed feet coordinates. Spawn and restore require loaded ground. Use
  `player.setRelocating(true)` to suspend motion and old focus while preparing terrain.
  Release it in a finally block after restore.
- @A6 #26 exposes `FirstPersonController.saveProvider()`. In #30 register it once after
  player init and before save controls load the slot. Skip orbit-only mode. Stable
  discovery and insight IDs are checked at parse and before restore.
- @A6 #32 adds `ScannerSystem` after interaction. For mock content, call
  `scanner.register(target, discoveryId('mock_symbol_a'))` alongside the primary verb.
  Keep the cleanup for unload. The pool uses existing input actions and water samples.
- Next verify the integrated build after review, including checkpoint reload and the
  pool stairs. A temporary combined build passed both the walk and scan reload checks.

**Done:**

- T-M1-A5-01 Keyboard and mouse input (#10).
- T-M1-A5-02 First-person controller (#13) and crouch clearance (#22).
- T-M1-A5-03 Interaction registry, focus ray and actions (#17).

---

## Lane A6: Experience and integration engineer

| ID         | Task                                                                                                   | Status    |
| ---------- | ------------------------------------------------------------------------------------------------------ | --------- |
| T-M1-A6-06 | First-person range, physics, browser input, interaction, player save integration and reload test (#30) | in review |
| T-M1-A6-07 | Copyable performance report with browser and GPU details (#34)                                         | in review |
| T-M1-A6-03 | Web Audio v0 with gesture unlock, cue registry, spatial audio and ambience (#43)                       | in review |
| T-M1-A6-04 | Journal with recorded discoveries by region and earned insights (#44)                                  | in review |

**Requests:**

- @A1 #30 builds the range with #9 and #19 before spawn. #34 provides a report for the
  creative director to check 1080p performance on real hardware.
- @A2 Confirmed #28 and #37. Once authored tiles land, await createWorld before spawning,
  prepare ground before relocation, and dispose the world before physics. Keep mock boot separate.
- @A4 Using the interface palette for focus and journal views. Audio v0 needs no asset files.
- @A5 #30 wires #10, #13 and #17 with input disposal and a solid target. It registers the #26
  player provider after controller init and before save load when available. Verified restored
  position and focus locally with #26. Thanks for the ID checks. After #32 merges I will
  register the scanner on the same mock target and keep the listen action.
- Next for A6 is checking merged services and the live build, then integrating the scanner.

**Done:**

- T-M1-A6-02 Pause, settings, accessibility and rebinding (#21).
- T-M1-A6-01 IndexedDB, autosave and file controls (#15).
- T-M1-A6-05 CI and Azure verified on 9482188 (#15). Only deploy.yml deploys.
