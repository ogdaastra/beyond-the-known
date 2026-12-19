# M1 world grid

Proposed for coordinator review in [the grid proposal](../../project/proposals/2026-12-19-a2-world-grid.md).
These are authoring limits for a connected play space. A region can occupy part of a tile
or span several. Empty tiles need no download. Keep distant landmark silhouettes separate
and resident so the player can navigate by them as terrain detail changes.

## Coordinates

- Use right-handed metres, +X east, +Y up, −Z north. The origin is a permanent survey point
  at the reference sea surface (Y = 0). Local water bodies may have other elevations.
  Store feet positions in world space. Camera height belongs to the controller.
- The M1 authoring envelope spans **[−768, 768) m** on X and Z and **[−512, 512] m**
  in elevation. This gives 1,536 m per side. Expand by adding tiles without rebasing saves.
  Design natural boundaries inside that area. Outside it, no terrain is resident.
- Tiles are **128 m** squares. Compute each signed index with `Math.floor(metres / 128)`,
  giving −6 through 5. The internal event key is `x,z` in decimal, for example `-1,0`
  for (−0.1, 0) and `1,-1` for (128, −128). Keys identify runtime tiles, never content IDs.
  A point on a grid line belongs to the positive side. Both meshes include the line.
- Place the tile at `[128 * x, 0, 128 * z]` (northwest corner). Local X and Z run from
  0 to 128 inclusive. Do all sampling on the integer world lattice before converting to
  local mesh coordinates. Keep caves and overhangs as separate geometry.

## Authored heights and edges

A tile has 64 × 64 cells at 2 m pitch. Store 65 × 65 vertex heights in metres plus a
one-sample halo on all sides (67 × 67 Float32 values, 17,956 bytes). Rows advance south,
columns east. Sample (i, j) is at `(j + 1) * 67 + i + 1` for i and j from −1 to 65.
Export overlapping samples from one authored surface, duplicating the last height at an
outer world boundary. Re-export neighbouring halos after an edge edit. Keep streamed
data under `public/streamed/`.

- Full detail uses every sample. Split cells along the southwest to northeast diagonal.
  Wind faces upwards. Use the same triangle planes for ground queries and the same
  positions and Uint32 indices for a full tile's terrain trimesh collider.
- Low detail uses an 8 m interior grid. Retain every 2 m boundary vertex. Fan each outer
  coarse cell from its centre to its perimeter, including both dense sides at corners.
  This gives identical edge segments even when a neighbour changes detail asynchronously.
- Derive normals at both levels from the 2 m central differences using the halo. No skirts,
  neighbour rebuilds or frame-dependent edge snapping are needed.

## Streaming

Call `WorldService.setFocus` with feet coordinates each frame. Ignore altitude for tile
selection. Use square rings by maximum absolute index difference. Ring 0 and ring 1
are full (at most nine colliders). Use low detail through
`ceil(quality.viewDistance / 128)` rings, clipped to the grid. Beyond that, unload.
A focus outside the envelope clears the active set. Re-evaluate when the preset changes.

Prepare nearest first. A worker returns transferable arrays. Keep the previous detail
resident until a replacement is ready. Report actual residency via `world:chunk-loaded`
with the new LOD, and `world:chunk-unloaded` on departure. Ignore obsolete results.
Release each replaced or removed geometry and collider. Keep materials shared.
For spawn or teleport, wait for full ground before enabling movement. A missing surface
returns `null` from `heightAt`. The M0 flat test world remains independent until T-M1-A2-04.

## Cost envelope

| Preset | View (m) | Ring limit | Max tiles | Max terrain triangles |
| ------ | -------: | ---------: | --------: | --------------------: |
| Low    |      600 |          5 |       121 |               166,016 |
| Medium |    1,500 |         12 |       144 |               184,968 |
| High   |    3,000 |         24 |       144 |               184,968 |

One opaque draw per tile before culling. Full has 8,192 triangles, low has 824.
At most 144 base draws leaves 155 more under 300. Positions, normals and indices
total under 5 MB for the resident set before GPU and physics copies. The complete
padded height source is under 2.6 MB raw. Check real scene costs with A1 before expanding
the grid. Keep streaming inside the shared 2 ms CPU allowance and avoid stalls over 50 ms.
