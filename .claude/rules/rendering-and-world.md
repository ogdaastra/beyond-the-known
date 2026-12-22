---
paths:
  - 'src/rendering/**'
  - 'src/world/**'
  - 'src/expedition/*-model*.ts'
  - 'src/expedition/*-view.ts'
  - 'assets/**'
  - 'tools/asset-pipeline/**'
  - 'tools/blender/**'
---

# Rendering, world and assets

- Budgets: under 300 draws; under 750,000 triangles on Low and 2 million on High; no main-thread
  stall over 50 ms. Reduce draws before triangles: merge, instance and share materials.
- Allocate nothing in per-frame code. Heavy work such as meshing, collision and decoding goes to a
  worker.
- Dispose of every geometry, material and texture you create. Release an asset lease after its last
  placement has gone, and never change a leased asset: clone it.
- Bake lamps and interior light into vertex colours. Live lights and shadows are expensive, so keep
  shadows close to the camera.
- Low must keep the art direction, silhouettes, hazards and finds readable. Put new knobs in
  `src/contracts/quality.ts`.
- Landforms are authored by hand. Noise may add detail but never decides the layout.
- Props are usually geometry built at load, which costs no download. GLB files use meshopt and
  textures use KTX2, both through `tools/asset-pipeline/`. Record every outside file in
  `assets/CREDITS.md` with its source and licence.
- In the pull request, give draws, triangles and CPU time before and after from the same spot.
