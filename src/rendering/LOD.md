# Static detail levels

Use `createStaticLod` inside rendering for individually placed static models with
matching origins, silhouettes and contact points. For dense repeated props use
instanced batches, not one scene graph per instance.

Pass the render service and event bus plus an ordered list of detached placement
clones. Start at distance 0 and increase in metres. Set the returned `root` pose and
add it with `render.add`. The placement borrows its clones. Keep a lease on each
source until every placement using it has been removed.

Three chooses one level during camera traversal, including camera zoom. At 75%
resolution the switch distances shrink by the same factor. Lower detail remains
visible until the camera comes 10% back across a threshold. No simulation update
or per-frame list of placements is needed. Use a single stable collider across
all levels. Do not attach interactive targets independently to every visual copy.

On eviction call `dispose()`, then clean up placement-owned materials and release
the leases. A root represents one placement. Construct a new one for each location
so that quality changes and teardown stay independent.

The basin art registration uses `landmarkDetail` for paired GLB geometries.
It keeps one named mesh per placement and borrows both shapes from the same
tile lease. Switch out at 112 m (84 m on low) with the same 10% hysteresis
and camera zoom correction. Individually fitted geometry such as a skirt
keeps the art provider's adjustment. Eviction restores the original shape
and removes the hook before the lease is released.
