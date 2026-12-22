# src/world

Terrain, streaming, water bodies, regions. Implements `WorldService`.
`test-world.ts` is the M0 stand-in (flat ground, a pool at x ≥ 200) matching `content/_mock/`.

## Sky, day and weather

`Sky` in `sky.ts` is the `SkyService`: one number, `seconds` since the landing, and everything
else worked out from it. `sunAt`, `phaseAt`, `weatherAt` and `daylightAt` are plain functions, so
rules and tests can ask about any hour. The number is the `world` save section.

- A day is 28 minutes. The landing is a low morning sun, exactly the light the coast was composed in.
- `plan` is the weather, written out in minutes and repeated. It does not divide into a day, so the
  same weather comes at another hour next time round. Rain, storms and overcast show a `front` first.
- `outlook()` says how long a sleeper would sleep and why, and `pass()` moves the clock. Whoever
  calls it also moves on what depends on time, with `ahead()` for the sunlight in between.
- `flash` is lightning. Two are never close together, and Reduce motion draws none. The thunder
  follows by `weather:thunder`, later the further away it is.

The renderer reads the service through `SkyLook` (`rendering/daylight.ts`), audio through
`rain-voice.ts` and `weather-sounds.ts`, and habitats and vehicles through `daylight`.

## Basin placement data

A6 can import `basinMarkers` and `basinPatches` from `./world/basin-sites`
at the composition root. The editor v1 marker IDs end in the two-digit row
number from the A3 placement brief, except for the spawn marker. Convert
`yawDegrees` to radians for display. Do not use marker IDs as discovery IDs.

Pass each patch directly to A4's plant factory with an identity parent.
Four single-form patches mark the start, shore, dive shelves and channel.
Keep each patch inside one tile. Attach once on load, match tile detail
and release on unload. Allow four draws and 336,690 near or 7,830 far triangles for the 145 plants.

Pass `basinStones` into the terrain stream through the composition root.
Each placement supplies a ground pivot, full dimensions and yaw in radians.
The cut stone mesh buries its lower fifth. One instanced draw per occupied
tile shares the terrain finish path. Full detail uses one static trimesh per batch. The rendering layer cuts finer fractures into the visible rock after the collision data has been copied. Remove the collider, the instance buffer and the geometry
on replacement or eviction. Test survey pivots and sightlines after any
terrain bake. Keep the water above each underwater pivot clear.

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

## Tile asset lifetime (D-026)

A loaded event replaces the previous detail even without an unload. Bind before
creating the world. The consumer that acquires the lease removes its clones before
release. Invalidate pending attachments on replacement, departure and shutdown.
Release late results immediately, even if the same key has since returned. The
stream owns terrain and emits departures. It must never release another consumer's
lease. See `tests/e2e/tile-eviction.spec.ts` for two complete residency cycles.

## Authored boot (A6)

Use main content after the layout and its start region land. Retain the mock path and
test environment separately. Supply scene lighting for the neutral Lambert material.

```ts
const physics = await createRapierPhysics();
const world = await createWorld({ bus, content, render, physics });
// Safe to initialise the controller at world.spawnPoint() now.
```

The factory checks spawn feet against the full surface (1 cm tolerance). It rejects on
missing or invalid ground. Hold movement and focus updates during restore or teleport.
Await `world.prepareGround(feet)` for the destination height before placing the body.
A different focus cancels a pending request. Retry explicitly after failure. Resume
`setFocus` from actual feet to emit region entry. Call `world.dispose()` before physics
or renderer teardown.

The loader reads `/streamed/world.json` with a `start` region ID from the content bundle,
`tiles` entries like `{ "x": -1, "z": 0, "file": "test-west.bin" }` and a `water` array.
The blockout PR supplies the production layout. Tile names are relative to /streamed/.
Water uses XZ min/max pairs, surfaceY and an optional three-component current in m/s.
Bounds include min and exclude max. First matching active region or wet footprint wins.
Regions use all three axes and do not depend on residency. Low detail is visual only.
Height and water queries need full ground. Water clips to the terrain and reports
surface elevation even above water. Copy the returned sample for snapshots, as the
next query may reuse it.

Read `waterSurfaces` once at render initialisation (D-027). It lists every validated
rectangle in layout order, including distant tiles, without currents. Terrain
occludes dry banks. Use `sampleWater` for gameplay even inside a rectangle.

## Streamed passages

The default world registers the dry passage and both submerged passages
in `src/main.ts`. The current layout uses one shell per occupied tile.
Full detail supplies a matching static collider. Both shapes retire on
eviction. When moving an underwater passage, edit `shelf-passages.ts`,
rebake both northern tiles and check the floor and overhead clearance.
See [the passage notes](../../docs/design/world/ENTRANCE.md).

## Basin ledges

The default composition passes two ledges from `ledges.ts` into the stream.
Approach from (26, 8, 71) facing north. Hold forward and jump against each face.
The static boxes and chamfered meshes share a flat top and face centres. Keep each footprint within
its tile. Low detail retains only the mesh. Ground queries still sample terrain.

## Upper rim

The default basin lighting setup places two distant profiles for the
lifetime of the scene. A4 supplies their geometry through the composition
root. Both stand beyond the survey and inside the low preset view distance.
They have no colliders, content IDs or per-frame work. Tile changes leave
them in place. At (16, −80), look west and east, then face north to check
the clear arc. The horizon browser test measures the angle to every vertex,
checks the two standing views against terrain and compares rendered pixels.

## Starting walk

From the pad, turn about 14° left and follow the light centre of the track
to (8, 48). The bend and width come from the cross-sections in `trail.ts`.
The near tile owns one transparent mesh matched to the ground triangles.
The edges fade into the existing sand. Only the stones beside it collide.
Check the walk in both directions with `tests/e2e/trail.spec.ts` after edits.

## Northern ground cover

`shelf-sites.ts` holds two plant patches and a rock group for each
northern tile. Each patch has one form and follows the same art residency
as the basin. The six tiles share four model leases. The northern pair
load no models. The two rock batches supply near collision only.
Keep the central swim, both ends of each passage and the seven vertical
approaches clear. Recheck the ground pivots after any terrain change.

## Story route

`makeBearings` follows the worn walk, turns up the coast, then crosses
the channel and descends between the two banks. Each fork bends over
the open side. Contact uses the surveyed shell. The raised faces in `stonework.ts` load in 16 m groups within 46 m of their nearest edge. They stay resident until eviction and draw out to 52 m on departure. Leave the middle open
to surface and keep both approaches to the controls clear.

The broken arcs in `courts.ts` share that batch. Their centres follow
the live discovery positions. Keep the gaps facing the approaches.
Each block samples its own terrain triangle, even across the seam.

`mountDivide` spans the shared edge. Its centre follows the saved
basin latch on interaction and restore. Both wings stay solid. The
14 m swim and the 8 m opening for the deck both allow return travel.

At the lower overlook, paired buttresses anchor the drop and leave
the centre open. Their inlays and the lower terraces follow the
physical state on interaction and save load without a frame callback.

The return cradle becomes usable at the far end. It shares the saved
physical state. Use prepares the original spawn tile with movement held,
restores a standing pose, then requests a checkpoint. The route remains
open in both directions. No discovery or journal check is involved.
