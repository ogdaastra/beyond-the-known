# src/physics (Agent 1)

Implements `PhysicsService` with Rapier (`@dimforge/rapier3d-compat`, the only module allowed
to import it). `height-field-physics-stub.ts` is the M0 stand-in; keep it for tests and tools.

## Runtime integration

In the composition root, await `createRapierPhysics()`, supply that instance as
`services.physics` and register `createPhysicsSystem(physics)`. Install terrain or test
colliders before spawning. The system steps at the existing physics order and owns disposal.
There is no implicit floor. The stub remains available without initialising WASM.

- Supply displacement including gravity from the player system once per fixed update.
  Height is total capsule height, feet are the bottom, and the controller uses a 1 cm skin.
  Movement results and feet are reused views. Copy tuples for interpolation, events and saves.
- Heights use Rapier cell counts (rows along Z and columns along X), column-major samples
  at `x * (rows + 1) + z`. Scale is the full X/Z span and a height multiplier.
- Standalone colliders are fixed, regardless of group. Sensor hits are queryable but never
  block a character. Ray distances are in metres. Select groups explicitly to exclude the
  player from camera rays. Remove chunk handles before dropping their owning chunk.
- D-022 uses total height in metres. Request a new stance before moving. A failed growth
  leaves the old shape, feet and ground contact intact. Retry while standing is desired.
  Rapier checks the volume swept by the top cap. The height sampler stub checks solid
  boxes, spheres and capsules for clearance only. Use Rapier for mesh overhangs.
