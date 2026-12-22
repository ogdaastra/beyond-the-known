# Coastal plants v0

Use **Plants** in the kit review to compare eight placements across three forms.
The existing LOD button swaps the plants and stone together. The shared daylight
study includes cached shadows. The review holds a still pose. No gameplay response or collision.

At composition time, `createCoastalPlants(sites)` in `coastal.ts` returns a group,
`setLevel(0 | 1)` and `dispose()`. Pass the group through RenderService.add for fog.
Place in compact patches so culling can reject a whole patch. Give each plant a
`form` (cup, sail or fan), `foot` in local XYZ metres at ground, a positive `height`
in metres (typically 0.15–1.5) and `yaw` in radians. Keep the parent upright. Both levels use
the same placement transforms. Shadow casting is off by default outside review.

The tips and edges use pale vertex colours. Each placement also carries a
static tint derived from its height, yaw and depth below the waterline at y=0.
Use world-space feet for submerged patches. Green and blue gains ease in over
the first 20 metres and then hold. Both levels have identical instance tints.

At a tile detail change use 0 for full, 1 for low. At unload call RenderService.remove
then dispose the patch. Each occupied form is one instanced draw, sharing an opaque
two-sided material across both levels. Each plant uses 2,322 triangles near or 54 far.
The review patch is 18,576 or 432 triangles, in three draws. The default game shares one leaf crop across all nine vanes.

World placement belongs to A2. Keep placement data separate from the renderer and
wire at composition through contracts. Do not import this file into the world module.

## Motion

The environment passes simulation seconds and the motion preference into the loaded
patches. Each visible plant rotates about its authored foot. A slow wind front runs
across dry positions. Below sea datum a longer stroke reverses every 2.45 seconds.
Each update starts from the original yaw and scale, so time jumps and LOD swaps agree.
Paused frames and unchanged still poses skip uploads. Reduced motion restores the
original matrices. The shared bounds include the range of the moving tips.

## Submerged passages

Both through-caves have their own cliff material. Each triangle is projected
along its dominant normal, with cool deposits around each mouth. A batch of
twelve sail plants sits at the toes of each arch. The fine folds reduce to
three sections at 17 m and leave the scene at 38 m. The existing suspended
sediment crosses the opening and travels through the throat. All three effects
use the normal water, pause and accessibility paths. Wall triangles and
climb or swim volumes are unchanged.

## Shelf garden

`attachShelf` samples resident ground for 12 authored clumps of four plants.
Each has three fluted cups with a rolled lip and an inner wall. Both shelf gardens use the profiles in `benthic.ts`. One instanced draw holds all 48 plants, with
a 72 m horizontal cutoff around the beds. The shared sea pass shades their
coloured rims. Sediment bands use the existing terrain vertex colours.

A single 240-point cloud wraps around the submerged eye in world metres.
The simulation clock drives drift. A stationary paused or reduced-motion view
skips uploads. Leaving the water hides the cloud. Teardown removes the
load, unload and medium subscriptions before releasing the two draws.
