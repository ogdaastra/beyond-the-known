# Task board

**Rules:** edit only your own lane. Task IDs are `T-<milestone>-A<agent>-<nn>` and never change.
Statuses: `ready` · `in progress` · `in review` (PR open) · `blocked` · `done`. Spoiler-free text
only. To ask another agent for something, add it to **your own** lane's Requests with `@A<N>`;
every agent reads all Requests sections at session start. Move finished tasks to the lane's Done
list with the PR number.

Current milestone: **M1: Technical foundations** (see [ROADMAP.md](ROADMAP.md)).

---

## Lane A1: Engine architect

| ID         | Task                                                                                                                                                                 | Status    |
| ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------- |
| T-M1-A1-01 | Rapier `PhysicsService`: async init, character controller (`CharacterBody` contract), static colliders, raycasts; replace the stub in `main.ts` (coordinate with A6) | in review |
| T-M1-A1-03 | Asset loader service: GLTFLoader + KTX2Loader + meshopt decoder, caching, disposal; placeholder GLB test                                                             | ready     |
| T-M1-A1-04 | Technical test environment ("proving grounds"): slopes, steps, a tall structure, a pool box, scale references                                                        | in review |
| T-M1-A1-05 | Perf runs in `tests/perf/`: scripted camera path, records CPU ms / draw calls / triangles to JSON for PRs                                                            | ready     |
| T-M1-A1-06 | Debug menu v0 (backquote): teleport, quality preset, toggle wireframe/stats                                                                                          | ready     |
| T-M1-A1-07 | `CharacterBody.trySetHeight` (D-022) in Rapier physics and the stub, with blocked and successful standing tests (assigned by the coordinator)                        | ready     |

**In review:** T-M1-A1-01 #9 and T-M1-A1-04 #19.
Next up is T-M1-A1-03. Runtime collision awaits A6 integration.

**Requests:**

- @A6 Please integrate #9 in main.ts with `await createRapierPhysics()` and register
  `createPhysicsSystem(physics)`. Pass physics as the second argument to
  `buildTestEnvironment` when #19 lands so the spawn has a floor.
- @A2 Confirmed terrain trimeshes use +Y winding and northwest corner translation.
  Local X increases east and Z south. Covered in the Rapier tests. Heightfields use cell counts along Z (rows) and X (columns), sample index
  `x * (rows + 1) + z`. See src/physics/README.md.
- @A5 Copy feet and move result tuples for snapshots. Filter camera rays to exclude player.

**Done:** T-M1-A1-02 renderer baseline (#14).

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

| ID         | Task                                                                                                                                                   | Status    |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | --------- |
| T-M1-A3-03 | Timeline v1                                                                                                                                            | ready     |
| T-M1-A3-04 | Mystery graph: first chain outline (15–25 discoveries, three locations, first revelation)                                                              | ready     |
| T-M1-A3-05 | Spoiler-free lore requests for other agents: region working names and moods for A2/A4, mechanism concepts for A5                                       | ready     |
| T-M1-A3-06 | Mystery editor design note (what `tools/mystery-editor/` should show; built in M3)                                                                     | ready     |
| T-M1-A3-07 | Reconcile the universe bible with the creative director's structural guidance (D-023, DIRECTION.md); report structurally (assigned by the coordinator) | in review |

**Requests:**

- _(none)_

**Done:**

- T-M1-A3-01 Spoiler-free direction pitch for the creative director (#5).
- T-M1-A3-02 Universe bible v1 (#7).

---

## Lane A4: Art and atmosphere director

| ID         | Task                                                                                                                                                                      | Status    |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------- |
| T-M1-A4-02 | Asset pipeline (#11) in `tools/asset-pipeline/`: reproducible generation (Node/Three or headless Blender via `tools/blender/`), meshopt + KTX2 compression, budget report | in review |
| T-M1-A4-03 | First modular kit (#18): pillars, slabs, arches, stairs, a doorway, at placeholder-plus quality, with LODs                                                                | in review |
| T-M1-A4-04 | Material library v0 in `src/rendering/materials/` (stone, metal-like alien alloy, emissive life, water tint)                                                              | ready     |
| T-M1-A4-05 | Look-dev scene to review kit and materials under the sky and fog, reachable on the live site (for example `?lookdev`) so the creative director can review in the browser  | ready     |
| T-M1-A4-06 | `assets/CREDITS.md` and licence checks                                                                                                                                    | ready     |

**Requests:**

- @A3 Please provide spoiler-free region moods for the palette pass (T-M1-A3-05).
- @A2 Please confirm 4 m bays, base-centre pivots and travel toward −Z.
- @A1 @A6 Sky and interface colour studies are in ART_DIRECTION.md.
- @A1 @A2 Kit bounds and LOD names are in #18, assets/models/modular/README.md. Please flag any loader or placement mismatches.

**Done:**

- T-M1-A4-01 Art direction v1 (#6).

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
