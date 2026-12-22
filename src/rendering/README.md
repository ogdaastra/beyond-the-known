# src/rendering

Renderer, camera, sky, water and terrain shading, shadows, post-processing, quality scaling.
Implements `RenderService`.

| File                      | Status                                               |
| ------------------------- | ---------------------------------------------------- |
| `three-render-service.ts` | WebGL 2, ACES, sRGB, DPR and quality switching       |
| `atmosphere.ts`           | Day sky and height fog on standard meshes            |
| `test-environment.ts`     | Placeholder scene (replace with the proving grounds) |
| `debug-orbit-camera.ts`   | Orbit camera until `player:spawned`                  |
| `materials/`              | Agent 4: material library (to be created)            |

The day study uses a camera-relative sky box at the far depth. Use `render.add` to set the
layer and apply height fog to standard mesh materials. Custom shaders and existing material
compile hooks retain control of their fog. Low disables the halo and shadow maps. The render
system connects the service to the bus for `engine:quality-changed` events.

## Drawing buffer on low

Apply the existing resolution scale to at most 1920 × 1080 physical pixels
of viewport area. Low therefore shades at most 1,166,400 pixels per frame
(1440 × 810 at 16:9). Scale both dimensions equally. Keep the native camera
aspect and CSS size. Smaller screens and the other presets retain their DPR
behaviour. See the [focus run](../../tests/perf/README.md#low-preset-at-the-focus-area).

## Terrain draw ranges

The basin terrain view uses `terrain-ranges.ts` for rigid indexed ground. Each tile
stores local bounds for consecutive groups of 128 triangles at installation. The
renderer checks both ends against the current camera frustum and draws the remaining
contiguous range in the original order. It keeps the 1 mm margin at tile edges.
This works at every preset and leaves the index buffer and collision data intact.
The draw range resets after each camera. Unloading a tile releases its hooks.

Keep vertex-displaced and animated geometry outside this view. Existing custom
hooks, partial draws, material groups and instanced meshes pass through unchanged.

For the coast, `route-detail.ts` packs visible rocks, flakes and plant clumps for each
world draw and restores the original instance buffers afterwards. Medium and High
keep every visible instance. Low also rejects subpixel fragments.
After building, run
`npx playwright test -c tests/perf/studies.config.ts terrain.study.spec.ts`
to compare full and trimmed frames at spawn. Set `TERRAIN_IMAGE` to a JPEG path
to save the default view.

## Engine tools

Open a dev build or add `?debug` to the deployed URL. Press Backquote to open or close
the panel. Change the quality preset, temporarily override scene materials with wireframe,
or toggle the HUD readout (F3). Changes last for this session. Teleport takes feet in metres.
Use spawn fills the coordinates from the current world.

In the orbit preview, teleport moves the streaming focus and holds the camera facing north
at 1.65 m above the specified point. Reload to resume orbit. After `player:spawned` the
controller owns movement and must handle `debug:teleport-requested`. The menu never moves
a spawned body directly. Normal production boot skips the panel and its event handlers.

## Sea and immersion

The renderer listens for `player:medium-changed` from the interpolated camera. Underwater
it swaps the sun and sky for a dim overhead gradient and shortens the fog range. Returning
to air restores the current weather and the original exposure. The render system
in the normal boot uses the camera event for instant entry and exit, then follows
eye depth from `player:dive-changed`. The overhead gradient follows the material library's
vertical tint. At 6 m, exposure is 64% of its air value. Fog half-contrast distance
holds at 12 m through the first 2 m of depth, then reaches 11, 9, 6 and 5 m at
depths of 5, 12, 35 and 50 m respectively. Low applies each sample immediately. Medium and high ease
between metre bands while playing. No position polling or extra render pass.

At render system initialisation the renderer reads `world.waterSurfaces` once (D-027).
The optional list is stable for the lifetime of a world. Missing or empty means no
surface meshes. The renderer never fetches the layout. Gameplay uses `sampleWater`.
Each rectangle has `min` and `max` in world XZ metres and a `surfaceY` elevation.
The [perf fixtures](../../tests/perf/README.md) exercise both sides independently of boot.

Opaque ground masks the transparent planes. Keep the bounds inside loaded terrain and
avoid overlapping water. The two-sided shader uses the material library's palette,
a grazing-angle horizon reflection, sun glints and a light window overhead. Long views
stop transmitting the seabed between 12 and 55 m. The sea fades into the air horizon
from 65 to 255 m at normal fog density. A change to air fog scales both distances
inversely. Even at half density, the sea reaches the sky colour by 510 m, before
the 600 m low far plane. The sun halo fades out at the horizon. Surface meshes
still stop at the authored bounds. Keep offshore edges beyond the sightline and
avoid overlaps.

After building, run
`npx playwright test -c tests/perf/studies.config.ts horizon.study.spec.ts`.
The test checks the normal shoreline and rim views, then isolates the same sky
and sea along the sun azimuth to measure their colour difference on every preset.
Set `HORIZON_IMAGE=coast` to save `coast-shore.jpg` and `coast-rim.jpg` from the
full scene.

The height fog hook also shades submerged standard meshes in world coordinates. Warm
wavelengths attenuate fastest. The first eight footprints receive this treatment.
Shelf caustics fade by 26 m depth and 30 m range. They and the wave normals share a
phase that stops on pause or Reduce motion. Low keeps absorption, horizon and broad
glare, skipping caustics and fine waves. No extra pass, texture or terrain queries.
Materials with custom compile hooks keep control. Exercise the actual seabed with
`npx playwright test -c tests/perf/studies.config.ts sea.study.spec.ts` after building.

## The hours and the weather

`followSky` reads the `SkyService` once a frame. `SkyLook` (`daylight.ts`) joins the sky studies
of ART_DIRECTION.md into a morning and an evening, and turns the hour and weather into the
horizon, zenith, key, fill, sea and fog that every material already shares. The landing is one
of its stops, so the arrival keeps its composition.

- `atmosphere.ts` draws the whole sky in one pass: gradient, sun, one sheet of cloud from the
  relief grain, the edge of an approaching front, and the night. `night-sky.ts` adds the stars.
- `rain.ts` is streaks and rings around the camera in two draws, stopped by a roof. `visor.ts` is
  water on the glass, kept to the edges of the view. `coast-relief.ts` darkens wet ground and
  leaves water standing in its hollows.
- Low draws fewer stars, streaks and rings, and one octave less of cloud. It keeps every hour,
  every front and the same light, so nothing that matters is only visible on High.
- Reduce motion removes the lightning, the rings and the drifting particles. Brighter nights and
  storms raises the fill and the sky after dark.

Wind carries 48 points on medium and 96 on high. Low and Reduce motion omit the particle draw.

The concrete renderer has a manual study hook. In a debug build use

```js
window.__BTK__.render.setWeather({ dusk: 0.8, fogScale: 1.3, wind: [1, -0.4], particles: 0.8 });
```

Pass `{}` to restore clear day. Every call replaces the previous settings. The
day-to-dusk blend and particle amount range from 0 to 1. The fog density multiplier
is limited to 0.5–4. Wind is XZ metres per second. A sky that keeps its own hours takes over from this hook. Dusk changes the sky study and
air fog, leaving scene lights and authored materials under their owners' control.
Underwater fog takes precedence until surfacing, including changes made while submerged.

Manual settings default to zero particles. Pass `reducedMotion: true` to suppress them. Low skips them,
medium draws up to 96 and high up to 192 in one call. Their drift pauses with the
game. Changing Reduce motion reapplies the basin defaults.

## First-person layer

Use `render.add(root, 'viewmodel')` for the hands and tools. Author the root in metres
relative to the eye (+Y up, −Z forward), with a vertical FOV of 58° and depth range
0.01–3 m. Do not copy the world camera transform. Keep body, physics and interaction
in the world. Remove the root before releasing the caller's resources. A separate
lit scene draws after a depth clear. Frame statistics accumulate both passes.
An empty layer costs no pass. The registered kit owns both roots. The hand
hierarchy belongs exclusively to `view.scene` and the suit stays in the world.
The foreground is independent of camera movement, world fog and depth.

## Basin sky

The default basin blends a 2:1 linear HDR panorama into the sky above five degrees.
The horizon, sun, water and immersion response retain the weather palette. Low uses
the gradient alone. To replace the built-in 64 × 32
light study, supply `assets/textures/basin-sky.ktx2` (linear HDR, top row at zenith,
+X at centre and −Z at one quarter). Use a seamless, sunless, cloudless source. Vite
resolves the URL at build time. The renderer holds one D-026 lease and keeps the
gradient during load or on failure.

The panorama holds the sun of the landing, so it fades out as the sun moves away from there.
The clouds are drawn over it by the sky itself.

After building, run `npx playwright test -c tests/perf/studies.config.ts view.study.spec.ts`
to check both passes, visible pixels through a world zoom and low sky fallback.
Run `npx playwright test -c tests/perf/studies.config.ts kit.study.spec.ts`
to count the actual submissions at rest and looking down. The two legs and
suit draw with the world camera, and the held tool and gloves draw with the
foreground camera. Set `KIT_IMAGE=kit.jpg` to save the resting view.

## Coastal relief

The default basin wraps the art finish with `withRelief`. Stone and ground retain
their leased colour maps. One renderer-owned 128 × 128 RGBA8 field supplies
mipmapped normals and mineral variation, about 85 KiB including mip levels.
Medium and high blend projections in world metres. Low samples the top plane
only. Detail fades out by 38 m. Plants, collision and the mock range are unchanged.
Run `npx playwright test -c tests/perf/studies.config.ts coast.study.spec.ts`
after building to compare actual ground and stone pixels at spawn.

## Spawn lighting

The basin key follows the sky disc in azimuth, with cool hemispheric fill.
At basin setup, static stone and ledge placements bake short soft shadows into
one 1024² R8 contact mask (1.33 MiB with mip levels). It shades ground in
world metres on all presets, independently of streaming and the shadow map
switch. Outer texels stay clear for the neighbouring region. The renderer
disposes the mask alongside the relief texture.

## Shelf lighting

The camera immersion, sky, underside and solid receivers share one animation
phase and eye depth. A short integral through refracted light stops at the
nearer of the receiver or 14 m. Medium and high take three samples, low takes
one stationary sample. The shafts fade with depth and reduced motion freezes
their phase. Less absorption in the middle depths preserves green and blue
surface detail. The existing fog distance, exposure curve, water bounds and
swim physics are unchanged.

## Ridge and spire haze

Beyond the near relief, a broader projection of the same field picks out
weathered beds on exposed high ground and the cliff finish. The colour texture
and UVs still come from A4. In air, distant height fog uses part of the slant
distance to avoid clearing the haze when turning towards a screen edge.
Exposed tips retain more contrast than their feet. The adjustment fades out
at sea level, preserving the underwater visibility curve.

## Covered water

Bind the two ten-metre passages from the composition root alongside the
static stone footprints. Their mouth positions and roof lifts shape a local
field that suppresses shafts and caustics under cover and adds reflected
light near either opening. The same field reaches the walls, plants, bed
and water column. No extra light, draw or collision geometry is required.

## Deep swim

The second region blends in over the first 10 m inside its bounds. Shafts
weaken as depth increases. The carried light comes up between 10 and 17 m
of eye depth and reaches submerged surfaces within 16 m of the camera.
It shares the existing fog pass and adds no light object or textures.
The optional local accent follows physical state over 2.5 seconds of
unpaused weather time. Restore and reduced motion apply it immediately.
The lamp works independently of that accent.

## Site lighting

The default game lights every placed, active discovery. The terrain and
coast kit share a 192 KiB field of light intensity and elevation. One
depth-tested batch catches the light in the air or water out to 44 m.
Low keeps eight layers per site and freezes the drift. At submerged moments
deeper than seven metres, three existing motes scatter light up the water
column. The glow broadens from mint to blue and ends at least 30 cm below
the surface. Each band has its own depth test and fades as the swimmer
approaches either the source or the band itself. A new record or
replay lifts the light locally for two seconds. Reduced motion keeps it
steady. The effect has no input, interaction or save state.

## Local staging

The bound physical transition and the presentation event share one envelope.
A wash crosses the receivers and shafts while the world lens eases in, holds
for 1.75 seconds and releases. The original projection returns before the
foreground draw. Look and movement stay live. Outside 25 m there is no lift.
Restore and reduced motion go straight to steady light.

## Route detail on low

The first-person world draw submits only in-view members of the coastal
plant and outcrop batches. Colours follow their transforms and the full
arrays are restored after the draw. The submerged far plane keeps the
overhead surface and the full reach of the site lights. Above water the
normal preset range applies. Low uses one stationary sample of the shared
relief texture for sun glints and ripples, with no extra texture lease.

## The glass

`frost.ts` draws ice, fogged breath and strain on the inside of the visor from `survival:changed`.
It grows inwards from the frame and leaves the middle of the view clear at any level. Nothing is
drawn while the explorer is well. Reduce motion holds the breath and the beat still.
