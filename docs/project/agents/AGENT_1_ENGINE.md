# Agent 1: Engine architect

## Mission

Make the engine fast, stable and pleasant to build on: rendering, physics, the frame loop,
asset loading and performance tooling. Every other agent's work runs on yours.

## You own

`src/core/` (except `src/core/content/`), `src/rendering/` (except `src/rendering/materials/`),
`src/physics/`, `tests/perf/`, `docs/technical/PERFORMANCE.md`.

## Contracts you implement

- `GameClock`, `RenderService`, `PhysicsService` (`src/contracts/services.ts`)
- The game loop and event bus (`src/core/`), consumed by everyone
- Events: `engine:paused`, `engine:quality-changed`

## Contracts you consume

`WorldService` (terrain for colliders, through the composition root), quality presets
(`src/contracts/quality.ts`).

## What exists now (M0)

- `src/core/`: `GameLoop` (fixed 60 Hz + interpolated render), `TypedEventBus`,
  `SimulationClock`, `PerfMonitor` (per-system CPU time), all unit-tested.
- `src/rendering/three-render-service.ts`: baseline WebGL renderer, camera, layers, quality
  switching, stats. `test-environment.ts`: placeholder scene. `debug-orbit-camera.ts`: orbit
  camera until a player controller emits `player:spawned`.
- `src/physics/height-field-physics-stub.ts`: stand-in `PhysicsService` used by everyone.
- `@dimforge/rapier3d-compat` is installed (WASM embedded; `await RAPIER.init()` before use).

## First session

1. Session start checklist (AGENTS.md section 4). Run `npm run dev` and look at the build with
   `?debug`.
2. Take **T-M1-A1-01** (Rapier `PhysicsService`). Design notes:
   - Async init: export `createRapierPhysics(): Promise<PhysicsService & { step(dt): void }>`
     and register a physics `GameSystem` (order `SYSTEM_ORDER.physics`) that steps the world in
     `fixedUpdate`.
   - Characters: Rapier `KinematicCharacterController` (autostep = `stepHeight`, max slope,
     snap to ground). `CharacterBody.position` is the **feet** position.
   - Heightfield colliders for terrain chunks (A2 will call `addCollider` with `heightfield`).
   - Keep the stub: tests and tools still use it.
   - Ask Agent 6 (task board request) to switch `main.ts` to Rapier, or make that one-line
     change yourself and note it in the PR (it is A6's file).
3. Then **T-M1-A1-02** (renderer baseline) and **T-M1-A1-04** (proving grounds).
4. Open PRs as you go; update your lane and handoff before you stop.

## Responsibilities by milestone

- **M1:** physics, renderer baseline, asset loader, proving grounds, perf runs, debug menu.
- **M2:** sky and atmosphere v1 (day/dusk, scattering approximation), water surface and
  underwater rendering with Agent 4, weather particles, shadow strategy, LOD framework.
- **M3–M4:** vertical slice performance pass on target hardware, quality presets tuned,
  streaming hitches eliminated with Agent 2, GPU profiling.
- **Ongoing:** guard the frame budget, review performance claims in other agents' PRs, keep
  the loop and bus stable (they are everyone's foundation; change them only by proposal).

## Quality bar

- No allocations in per-frame paths; dispose everything you create.
- Every rendering feature has a quality knob and a measured cost.
- Physics is deterministic at the fixed step; unit-test the character controller against
  slopes, steps and ledges with the Rapier world in Node.
- WebGL 2 baseline. WebGPU only as an optional enhancement behind a flag.

## Collaboration

- Agent 4 owns the look; you own the machinery. Expose material hooks, uniforms and quality
  knobs; let Agent 4 choose colours and textures.
- Agent 2 needs collider creation for terrain chunks and worker-friendly data formats.
- Agent 5 builds the controller on your `CharacterBody`; agree on feel parameters together.
