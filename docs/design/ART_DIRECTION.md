# Art direction

**Status: draft v0 (M0 scaffold).** Owned by Agent 4, who develops it into the full visual
bible during M1. Sections marked _TBD_ are Agent 4's first tasks.

## Goal

A distinctive, coherent alien world that feels ancient and vast, achieved through silhouette,
light, colour and scale rather than photorealism, and that runs at 60 FPS in a browser.

## Principles

1. **Silhouette first.** Every landmark must read as a shape against the sky from far away.
   Distant structures are simple meshes with strong outlines.
2. **Scale is the spectacle.** Use known-size references (the player, plants, steps) near
   things that are enormous. Fog and atmospheric perspective sell distance.
3. **Light tells the story.** Light sources guide the player without markers. Glowing life is
   meaningful, not decorative noise.
4. **Limited palettes per region.** Each region owns a small palette and a dominant light
   colour, so regions are recognisable at a glance and in screenshots.
5. **Alien but coherent.** Architecture follows a consistent grammar of shapes, proportions
   and joints that a player can learn to recognise (and that the mystery can use).
6. **Stylised materials.** Simple PBR with strong roughness contrast, emissive accents, and
   texture detail at the scale the player actually sees.

## Visual identity (_TBD by Agent 4_)

- Mood board (described in words and references to self-made look-dev renders; no copyrighted
  images committed).
- Sky and atmosphere: colour of day, dusk, night; what is visible in the sky.
- Region palettes: Arrival Basin and Submerged Ruins first.
- Architectural grammar: primitives, proportions, ornament, materials, how structures meet the
  ground and the water.
- Organisms: body plans, motion language, bioluminescence rules.
- Water: surface, underwater colour absorption by depth, caustics.
- UI look: shared with Agent 6 so the journal and HUD feel part of the world.

## Technical art constraints

Budgets are in [PERFORMANCE.md](../technical/PERFORMANCE.md). Summary for asset authors:

| Asset class            | Triangles (LOD0) | LODs | Textures                      |
| ---------------------- | ---------------- | ---- | ----------------------------- |
| Modular kit piece      | ≤ 5k             | 2–3  | Shared trim sheet / atlas     |
| Hero structure         | ≤ 60k            | 3–4  | ≤ 2048², KTX2                 |
| Distant silhouette     | ≤ 2k             | 1    | None or a gradient            |
| Creature               | ≤ 15k            | 2–3  | ≤ 1024², KTX2                 |
| Vegetation (instanced) | ≤ 500            | 2    | Atlas, alpha-tested sparingly |

- Format: GLB (glTF binary). Meshes compressed with meshopt; textures as KTX2 (Basis Universal).
  Compression tooling (glTF-Transform, KTX-Software) is free and runs in the asset pipeline.
- Units: metres, +Y up, origin at the base of the object, scale applied.
- Naming: `assets/models/<category>/<name>.glb`, lowercase, words separated by `-` or `_`.
- Per-file cap 8 MB, total assets budget 150 MB (`npm run validate:assets`).
- Prefer shared materials and texture atlases: draw calls matter more than triangles.
- Every asset must be reproducible: commit the generating script (Blender Python or Node) or
  note its source and licence in `assets/CREDITS.md`. Only CC0 or self-made assets.

## Placeholder conventions

Until final assets exist: neutral grey (`#8a8f9c`) for structures, cyan emissive (`#3fd6ff`)
for interactable or signal sources, warm amber (`#ffd27a`) for insight-related UI. Placeholder
models live in `assets/models/placeholder/` and keep the same file names as their final
versions, so swapping is a file replacement.
