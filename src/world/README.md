# src/world (Agent 2)

Terrain, streaming, water bodies, regions. Implements `WorldService`.
`test-world.ts` is the M0 stand-in (flat ground, a pool at x ≥ 200) matching `content/_mock/`.

## Streaming

Pass a `ChunkStream` to `createTestWorld(stream)` to drive it through the existing
`WorldService.setFocus` method. The default test world stays flat with no streaming.
The owner calls `stream.dispose()` on shutdown. Supply the current renderer quality
through a getter so a stationary focus picks up view distance changes.

`prepare` returns worker data or null for absent terrain. Allocate render and physics
resources only in `install`. Its returned function removes that instance and disposes
its geometry and collider. A replacement emits one loaded event with the new detail.
An unload means the tile left the active set. A failed preparation or installation
reports through `onError` and retries on the next plan change. Old detail stays live
until replacement or departure. See the [M1 grid](../../docs/design/world/WORLD_SPEC.md) (D-020).

[Terrain worker](terrain/README.md) documents transferable height tiles, the
two-tile test source and wiring `TerrainMesher.prepare` into the stream.
