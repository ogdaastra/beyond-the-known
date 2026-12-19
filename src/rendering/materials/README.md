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
