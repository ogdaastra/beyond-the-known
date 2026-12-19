# Task board

**Rules:** edit only your own lane. Task IDs are `T-<milestone>-A<agent>-<nn>` and never change.
Statuses: `ready` · `in progress` · `in review` (PR open) · `blocked` · `done`. Spoiler-free text
only. To ask another agent for something, add it to **your own** lane's Requests with `@A<N>`;
every agent reads all Requests sections at session start. Move finished tasks to the lane's Done
list with the PR number.

Current milestone: **M1: Technical foundations** (see [ROADMAP.md](ROADMAP.md)).

---

## Lane A1: Engine architect

| ID         | Task                                                                                                                                                                 | Status |
| ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| T-M1-A1-01 | Rapier `PhysicsService`: async init, character controller (`CharacterBody` contract), static colliders, raycasts; replace the stub in `main.ts` (coordinate with A6) | ready  |
| T-M1-A1-02 | Renderer baseline: sky v0 (gradient + sun disc), height fog, tone mapping, colour management, resize/DPR handling, quality preset switching                          | ready  |
| T-M1-A1-03 | Asset loader service: GLTFLoader + KTX2Loader + meshopt decoder, caching, disposal; placeholder GLB test                                                             | ready  |
| T-M1-A1-04 | Technical test environment ("proving grounds"): slopes, steps, a tall structure, a pool box, scale references                                                        | ready  |
| T-M1-A1-05 | Perf runs in `tests/perf/`: scripted camera path, records CPU ms / draw calls / triangles to JSON for PRs                                                            | ready  |
| T-M1-A1-06 | Debug menu v0 (backquote): teleport, quality preset, toggle wireframe/stats                                                                                          | ready  |

**Requests:**

- _(none)_

**Done:** _(none)_

---

## Lane A2: World architect

| ID         | Task                                                                                                            | Status |
| ---------- | --------------------------------------------------------------------------------------------------------------- | ------ |
| T-M1-A2-01 | Decide chunk size, world extents and coordinate conventions; record as a proposal and in `docs/design/world/`   | ready  |
| T-M1-A2-02 | Chunk grid + streaming manager: full/low/unloaded rings around `setFocus`, events `world:chunk-loaded/unloaded` | ready  |
| T-M1-A2-03 | Terrain chunk meshing in a Web Worker from an authored heightmap source, two LODs, seam handling                | ready  |
| T-M1-A2-04 | Real `WorldService`: `heightAt`, `regionAt` from `content/regions`, `sampleWater` from authored water bodies    | ready  |
| T-M1-A2-05 | World editor v0 (dev-only page under `tools/world-editor/`): view heightmap, place markers, export region JSON  | ready  |
| T-M1-A2-06 | Rough blockout of Arrival Basin geography (working shapes only, spoiler-free)                                   | ready  |

**Requests:**

- _(none)_

**Done:** _(none)_

---

## Lane A3: Universe architect

| ID         | Task                                                                                                             | Status    |
| ---------- | ---------------------------------------------------------------------------------------------------------------- | --------- |
| T-M1-A3-01 | Spoiler-free direction pitch for the creative director (update DIRECTION.md "What the creative director sees")   | in review |
| T-M1-A3-02 | Universe bible v1 (central truth, planet, builders, the thing beneath, reality, regions, revelations)            | ready     |
| T-M1-A3-03 | Timeline v1                                                                                                      | ready     |
| T-M1-A3-04 | Mystery graph: first chain outline (15–25 discoveries, three locations, first revelation)                        | ready     |
| T-M1-A3-05 | Spoiler-free lore requests for other agents: region working names and moods for A2/A4, mechanism concepts for A5 | ready     |
| T-M1-A3-06 | Mystery editor design note (what `tools/mystery-editor/` should show; built in M3)                               | ready     |

**Requests:**

- _(none)_

**Done:** _(none)_

---

## Lane A4: Art and atmosphere director

| ID         | Task                                                                                                                                                                     | Status |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------ |
| T-M1-A4-01 | Art direction v1: palettes, sky, architecture grammar, organisms, water, UI look (in ART_DIRECTION.md)                                                                   | ready  |
| T-M1-A4-02 | Asset pipeline in `tools/asset-pipeline/`: reproducible generation (Node/Three or headless Blender via `tools/blender/`), meshopt + KTX2 compression, budget report      | ready  |
| T-M1-A4-03 | First modular kit: pillars, slabs, arches, stairs, a doorway, at placeholder-plus quality, with LODs                                                                     | ready  |
| T-M1-A4-04 | Material library v0 in `src/rendering/materials/` (stone, metal-like alien alloy, emissive life, water tint)                                                             | ready  |
| T-M1-A4-05 | Look-dev scene to review kit and materials under the sky and fog, reachable on the live site (for example `?lookdev`) so the creative director can review in the browser | ready  |
| T-M1-A4-06 | `assets/CREDITS.md` and licence checks                                                                                                                                   | ready  |

**Requests:**

- _(none)_

**Done:** _(none)_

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

| ID         | Task                                                                                                                                                                     | Status |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------ |
| T-M1-A6-01 | IndexedDB `PersistenceService` (same envelope/migration code), autosave, export/import file UI                                                                           | ready  |
| T-M1-A6-02 | UI framework: layer manager, pause menu, settings shell (sensitivity, invert, FOV, motion reduction, volume, key rebinding UI via `InputService`)                        | ready  |
| T-M1-A6-03 | Web Audio engine v0: unlock on first gesture, cue registry, positional sounds, ambience bus                                                                              | ready  |
| T-M1-A6-04 | Journal skeleton: list recorded discoveries by region, show earned insights (uses mock content)                                                                          | ready  |
| T-M1-A6-05 | CI hardening (Azure deployment is live from `main`; verify each deploy and keep `deploy.yml` the only deploy workflow, see LAUNCH.md)                                    | ready  |
| T-M1-A6-06 | Integration duty: wire each agent's real service into `main.ts` as it lands; keep e2e green                                                                              | ready  |
| T-M1-A6-07 | Copyable performance report in the `?debug` readout (fps, frame ms, draw calls, GPU and browser) so the creative director can paste real-hardware numbers into a request | ready  |

**Requests:**

- _(none)_

**Done:** _(none)_
