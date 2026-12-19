# Material library v0

Call `createMaterials()` once per scene. Assign the same instances to repeated geometry,
add the group through `RenderService.add` for height fog and call `dispose()` once after
removing all borrowers. Use `kitStone` for the modular GLBs, `stone` or `wetStone` for
untinted geometry, `alloy` on exposed lips and `life` sparingly on living undersides.
Life has steady emission without extra lights or a motion requirement.

`water` is an opaque shallow tint for blockouts. For longer sight paths, pass metres and
a reusable Three Color to `waterTint`. The [colour script](../../../docs/design/ART_DIRECTION.md)
holds through 2 m, then blends in linear space to the 12 m and 35 m targets. The last
fade reaches the deep colour at 50 m for this study. Sample at placement time.
There are no shader patches, textures, update callbacks or extra passes. A1 owns surface
reflection, transmission and the eventual water renderer.

## Arrival Basin terrain

Use the terrain-only view when composing the streamed basin. Keep the original renderer
for all other systems. The current world only submits its terrain tiles to this view.

```ts
import { createBasinTerrainView } from './rendering/materials/basin';

const world = await createWorld({ bus, content, physics, render: createBasinTerrainView(render) });
```

Supply hemisphere fill and directional daylight. The view prepares the stream's plain shared
Lambert material for vertex colour before the renderer attaches height fog. World still owns
the material, tile geometry and teardown. Do not share this material with props. If the
stream adds props later, scope the view to terrain before doing so.

Use upright, unscaled tiles with halo-derived unit normals. Height is local Y plus tile Y,
in metres from sea datum. Exposed slopes darken from 20° to 50°. Level ground shifts from
a cool bed through wet sand and a pale salt rim to sandstone and high salt shelves. This
colours the ground even with water rendering off. It never changes water or physics queries.
Full and low detail use the same field. One RGB8 attribute costs 12,675 bytes per full
tile, prepared once on add. No extra draw, texture, shader patch or update callback.
