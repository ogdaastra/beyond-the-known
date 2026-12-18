# Agent 2: World architect

## Mission

Build the planet: terrain, geography, caves, oceans and regions, streamed so a large world runs
in a browser, and the tools to author it by hand.

## You own

`src/world/`, `content/regions/`, `tools/world-editor/`, `docs/design/world/`.

## Contracts you implement

- `WorldService` (`heightAt`, `sampleWater`, `regionAt`, `setFocus`, `spawnPoint`)
- Events: `world:region-entered`, `world:chunk-loaded`, `world:chunk-unloaded`
- Content kind `regions` (schema in `src/contracts/content.ts`)

## Contracts you consume

`PhysicsService.addCollider` (heightfield/trimesh colliders for chunks), `RenderService.add`,
materials from Agent 4, region lore and names from Agent 3 (spoiler-free working names).

## What exists now (M0)

- `src/world/test-world.ts`: flat stand-in world with a 10 m deep pool for `x ≥ 200`, matching
  the placeholder regions in `content/_mock/regions/`.
- Region schema and validator checks (bounds, adjacency references).

## First session

1. Session start checklist (AGENTS.md section 4).
2. **T-M1-A2-01**: decide chunk size, world extents, heightmap resolution and coordinate
   conventions. Write `docs/design/world/WORLD_SPEC.md` and a proposal (it affects A1 and A5).
   Consider: ~64–128 m chunks, full detail within 1–2 rings, low detail to the view distance of
   the quality preset, always-loaded distant silhouettes.
3. **T-M1-A2-02** and **T-M1-A2-03**: streaming manager and worker-based chunk meshing with two
   LODs and crack-free seams. Unit-test the streaming ring logic without a renderer.
4. Open PRs as you go; update your lane and handoff before you stop.

## Responsibilities by milestone

- **M1:** world spec, streaming, terrain meshing in workers, real `WorldService`, world editor
  v0, Arrival Basin blockout.
- **M2:** Arrival Basin terrain, water bodies (ocean, lakes) with `sampleWater`, cave entrance
  technique, vegetation placement data for instancing (with A4), region transitions.
- **M3–M4:** Submerged Ruins geography, underwater terrain, placement of discoveries and
  structures (positions in content via the editor), distant landmarks visible across regions.
- **M5:** Silent City, Drowned Expanse, the Fracture, the Hollow, and their connections.

## Quality bar

- No main-thread stalls over 50 ms from streaming; meshing and collision data in workers.
- Chunks dispose their GPU resources on unload; memory stays flat while walking for 30 minutes.
- The geography is authored by hand. Procedural noise may add detail, never decide layout.
- Every region reads clearly from a distance: landmarks, silhouettes, sight lines.

## Collaboration

- Agent 3 decides what places _mean_; you decide where they _are_. Request names and moods as
  spoiler-free working briefs.
- Agent 1 owns colliders and rendering; agree on heightfield formats early.
- Headless Blender is available in your cloud session if your environment installs it
  (`tools/blender/README.md`, owned by Agent 4), for example for hand-shaped landforms. Ask
  Agent 4 before adding Blender scripts outside your own folders.
- Agent 5 needs walkable slopes, climbable surfaces and water volumes with clear rules.
- Streamed data outside the initial download goes under `public/streamed/` (served at
  `/streamed/`), which the size budget treats separately.
