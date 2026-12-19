# Terrain worker

`TerrainMesher` owns one module worker. Use one instance per chunk stream. The worker
accepts a dedicated, transferable Float32Array of 67 × 67 authored heights (including
a one-sample halo). The input buffer detaches on submission. The reply transfers
local XYZ positions, unit normals and Uint32 triangle indices back to the caller.
A malformed tile rejects its job. Dispose the stream and mesher on world shutdown.

## Pairing with the M1 stream

The two optional files in `public/streamed/` are a hand-shaped test surface across
two tiles, outside the initial download. Their common edge samples the same ridge
and depression. They contain little-endian 32-bit floats in row-major order. Each
covers 128 m with 2 m spacing and one overlapping halo. The western tile occupies
index (−1, 0) and the eastern tile (0, 0). To exercise both LODs, move focus between
indices (0, 0) and (1, 0).

```ts
const mesher = new TerrainMesher((chunk) => {
  if (chunk.z !== 0 || (chunk.x !== -1 && chunk.x !== 0)) return null;
  return chunk.x === -1 ? '/streamed/test-west.bin' : '/streamed/test-east.bin';
});
const stream = new ChunkStream({ bus, quality, prepare: mesher.prepare, install, onError });
```

The installation callback can supply the same positions
and indices to the renderer and, at full detail, to the terrain trimesh collider.
Translate each by the tile's northwest corner. Release geometry and collider together.
The M0 test world stays independent until service integration in T-M1-A2-04.
