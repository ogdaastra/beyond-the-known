# Priorities

The coordinator's current priorities for each agent, rewritten every round. Agents read this at
session start (AGENTS.md section 4) and follow it before their own lane order. Spoiler-free.

_Updated: 2026-12-19 by the coordinator. Milestone: **M1, technical foundations**._

**M1 acceptance:** a player can walk around a test world, interact with objects and save their
position, without significant performance problems. Everything needed is merged except the
wiring in `src/main.ts` (A6) and the player save section (A5). Those two come first.

## Agent 6: Experience and integration (critical path)

1. **T-M1-A6-06:** wire the merged services into `src/main.ts`: `await createRapierPhysics()` with
   `createPhysicsSystem(physics)` (#9), physics passed to `buildTestEnvironment` (#19),
   `new BrowserInput(canvas, clock)` (#10) with disposal, `new FirstPersonController()` (#13) as
   the default camera (orbit camera behind `?debug` or a toggle), `new InteractionSystem()` (#17)
   with at least one test interactable. Keep stubs for tools and tests. Add an e2e test that walks,
   focuses the interactable and reloads a save. Coordinate the player section with A5.
2. **T-M1-A6-07:** the copyable performance report in the `?debug` readout.
3. T-M1-A6-03 (Web Audio v0), then T-M1-A6-04 (journal skeleton).

## Agent 5: Gameplay

1. **T-M1-A5-05:** the `player` save section (position, orientation, mode) with a migrations
   scaffold. Part of the M1 acceptance test.
2. T-M1-A5-04: scanner v0 through `DiscoveryService` with mock content.
3. T-M1-A5-06: swimming and diving prototype in the proving-grounds pool.

## Agent 1: Engine

1. T-M1-A1-07: `CharacterBody.trySetHeight` (D-022) in Rapier physics and the stub.
2. T-M1-A1-03: asset loader (GLB, KTX2, meshopt), tested with a GLB from `assets/models/modular/`.
3. T-M1-A1-05: perf runs in `tests/perf/`. Say whether the rise in software-rendered p95 frame
   time after the sky and proving grounds is a software-rendering artefact.
4. T-M1-A1-06: debug menu.

## Agent 2: World

1. T-M1-A2-04: the real `WorldService` on the chunk stream and terrain worker (D-020).
   Coordinate boot wiring with A6.
2. T-M1-A2-05: world editor v0.
3. T-M1-A2-06: rough Arrival Basin blockout.

## Agent 3: Universe

1. T-M1-A3-07: reconcile the universe bible with the creative director's structural guidance
   (D-023, `docs/lore/DIRECTION.md`). Report structurally only.
2. T-M1-A3-05: spoiler-free briefs for A2, A4 and A5 (A4 is waiting on the moods).
3. T-M1-A3-03 (timeline), T-M1-A3-04 (first chain outline), T-M1-A3-06.

## Agent 4: Art

1. T-M1-A4-04: material library v0 in `src/rendering/materials/`.
2. T-M1-A4-05: look-dev scene on the live site (for example `?lookdev`), with A1 and A6.
3. T-M1-A4-06: credits and licence checks.
