# Coastal plants v0

Use **Plants** in the kit review to compare eight placements across three forms.
The existing LOD button swaps the plants and stone together. The shared daylight
study includes cached shadows. No wind, gameplay response or collision in v0.

At composition time, `createCoastalPlants(sites)` in `coastal.ts` returns a group,
`setLevel(0 | 1)` and `dispose()`. Pass the group through RenderService.add for fog.
Place in compact patches so culling can reject a whole patch. Give each plant a
`form` (cup, sail or fan), `foot` in local XYZ metres at ground, a positive `height`
in metres (0.15–0.6) and `yaw` in radians. Keep the parent upright. Both levels use
the same placement transforms. Shadow casting is off by default outside review.

At a tile detail change use 0 for full, 1 for low. At unload call RenderService.remove
then dispose the patch. Each occupied form is one instanced draw, sharing an opaque
two-sided material across both levels. Cost per plant is 66 triangles near or 18 far.
The review patch is 528 or 144 triangles, in three draws. No texture or model downloads.

World placement belongs to A2. Keep placement data separate from the renderer and
wire at composition through contracts. Do not import this file into the world module.
