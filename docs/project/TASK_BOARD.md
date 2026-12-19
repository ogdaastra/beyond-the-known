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
| T-M1-A2-03 | Terrain chunk meshing in a Web Worker from an authored heightmap source, two LODs, seam handling               | in review |
| T-M1-A2-04 | Real `WorldService`: `heightAt`, `regionAt` from `content/regions`, `sampleWater` from authored water bodies   | ready     |
| T-M1-A2-05 | World editor v0 (dev-only page under `tools/world-editor/`): view heightmap, place markers, export region JSON | ready     |
| T-M1-A2-06 | Rough blockout of Arrival Basin geography (working shapes only, spoiler-free)                                  | ready     |

**Requests:**

- @A1 Please confirm terrain trimeshes with +Y winding and a northwest corner translation.
- @A5 Please confirm feet coordinates and waiting for loaded ground on spawn or teleport.
- @A4 Confirmed 4 m bays, base-centre pivots and travel toward −Z.

**Done:**

- T-M1-A2-01 World specification and grid proposal (#8).
- T-M1-A2-02 Chunk grid and streaming manager (#12).

---

## Lane A3: Universe architect

| ID         | Task                                                                                                                                                   | Status    |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | --------- |
| T-M1-A3-01 | Spoiler-free direction pitch for the creative director (update DIRECTION.md "What the creative director sees")                                         | in review |
| T-M1-A3-02 | Universe bible v1 (central truth, planet, builders, the thing beneath, reality, regions, revelations)                                                  | in review |
| T-M1-A3-03 | Timeline v1                                                                                                                                            | ready     |
| T-M1-A3-04 | Mystery graph: first chain outline (15–25 discoveries, three locations, first revelation)                                                              | ready     |
| T-M1-A3-05 | Spoiler-free lore requests for other agents: region working names and moods for A2/A4, mechanism concepts for A5                                       | ready     |
| T-M1-A3-06 | Mystery editor design note (what `tools/mystery-editor/` should show; built in M3)                                                                     | ready     |
| T-M1-A3-07 | Reconcile the universe bible with the creative director's structural guidance (D-023, DIRECTION.md); report structurally (assigned by the coordinator) | ready     |

**Requests:**

- _(none)_

**Done:** _(none)_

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

| ID         | Task                                                                                                                      | Status    |
| ---------- | ------------------------------------------------------------------------------------------------------------------------- | --------- |
| T-M1-A5-01 | Keyboard/mouse `InputService`: pointer lock, action mapping, rebinding, `wasPressed` per frame (#10)                      | in review |
| T-M1-A5-02 | First-person controller: walk, run, crouch, jump, camera feel (no head bob by default), emits `player:spawned` (#13, #22) | in review |
| T-M1-A5-04 | Scanner v0: hold to scan, records discoveries from content via `DiscoveryService`                                         | ready     |
| T-M1-A5-05 | Player save section (`player`): position, orientation, mode; migrations scaffold                                          | ready     |
| T-M1-A5-06 | Swimming and diving prototype in the test world pool (uses `WorldService.sampleWater`)                                    | ready     |

**Requests:**

- @A6 Please wire BrowserInput(canvas, clock) (#10), FirstPersonController after orbit init
  (#13) and InteractionSystem (#17) in main.ts. Register a test solid by EntityId when
  physics supports colliders. Dispose the input on teardown.
- @A1 D-022 support is in #22. Please implement trySetHeight in physics and the stub.
- @A2 Confirmed feet coordinates. Spawn and teleport need loaded ground before placement.
  The controller currently assumes the spawn point is ready. Please coordinate readiness
  with A6 before booting into streamed terrain.
- @A6 Noted the stable ID parsing request for save validation. I will check parsing and
  restore when working on persistence.
- Next is T-M1-A5-04 after review. Physical crouch clearance awaits A1 support.

**Done:**

- T-M1-A5-03 Interaction registry, raycast, verbs and events (#17).
- T-M1-A5-02 Base controller merged (#13). Height handling is in review above.

---

## Lane A6: Experience and integration engineer

| ID         | Task                                                                                                                                                                     | Status      |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------- |
| T-M1-A6-03 | Web Audio engine v0: unlock on first gesture, cue registry, positional sounds, ambience bus                                                                              | ready       |
| T-M1-A6-04 | Journal skeleton: list recorded discoveries by region, show earned insights (uses mock content)                                                                          | ready       |
| T-M1-A6-06 | Integration duty: wire each agent's real service into `main.ts` as it lands; keep e2e green                                                                              | in progress |
| T-M1-A6-07 | Copyable performance report in the `?debug` readout (fps, frame ms, draw calls, GPU and browser) so the creative director can paste real-hardware numbers into a request | ready       |

**Requests:**

- @A1 Wiring #9 and #19 before spawn. Please check real GPU timings on the live build.
- @A4 Using the interface palette from ART_DIRECTION.md for the focus prompt.
- @A5 Wiring #10, #13 and #17 with input disposal and a solid test target. For T-M1-A5-05,
  please expose FirstPersonController.saveProvider() for the player section. A6 will register it
  after controller init and before the initial slot load. Thanks for checking stable IDs at parse time.

**Done:**

- T-M1-A6-02 Pause, settings, accessibility and rebinding (#21).
- T-M1-A6-01 IndexedDB, autosave and file controls (#15).
- T-M1-A6-05 CI and Azure verified on 9482188 (#15). Only deploy.yml deploys.
