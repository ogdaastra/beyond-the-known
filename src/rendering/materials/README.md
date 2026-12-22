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

## Waterline

The current basin has one sea level at world Y = 0. For each resident ground
tile, project only triangles touching the first 58 cm of water onto that plane.
Signed depth interpolates across each face, matching the original waterline
even at a tile seam. Transparent borders hide the rest of each projected face.
A shared 256 × 64 texture puts broken white foam over a pale green wash.
The texture stays anchored to the bank while A1's sea moves below it. A
darker band shades wet sand up to 1.15 m. No wave simulation or collision
changes. Revisit the datum if new regions have water at other elevations.

## Arrival Basin terrain

The composition root creates one `createCoastFinishes` per basin and passes its
`finish` function to the terrain view and art subscriber. D-026 holds five KTX2
textures for the basin lifetime. Teardown disposes shared sampler clones and
releases even late leases. A missing map leaves the existing
vertex colour visible. No runtime calls to the source library are needed.

The worn approach carries a 2.7 m diagonal gravel repeat over its original fading
edges. Elsewhere, the outer walks from the world survey use only dry slope tint.
The brush samples world coordinates at tile installation, before contact shade.

Ground uses world XZ in a rotated eight-metre grid. Ledges get a separate face-projected
rock material, released on removal. The stream still owns the shared ground material
and geometries. Plant UVs follow the fold at both levels. The renderer draws the
whole sky, clouds included.

Use upright, unscaled tiles with halo-derived unit normals. Height is local Y plus tile Y,
in metres from sea datum. Exposed slopes darken from 20° to 50°. Level ground shifts from
a cool bed through wet sand and a pale salt rim to sandstone and high salt shelves. This
colours the ground even with water rendering off. It never changes water or physics queries.
Full and low detail use the same field. RGB8 and float UVs cost 46,475 bytes per full
tile, prepared once on add. Full tiles also carry deterministic patches of scree and low growth from `scree.ts`.
The scatter uses the same two triangles per cell as the full terrain worker.
Their colours follow water depth. Patches share two geometries and materials per
tile, disappear beyond 27 metres and release their instance buffers on eviction.
`coast-relief.ts` adds wind ripples, grit and mineral bands in world coordinates.

## Underwater grading targets for T-M2-A1-10

Use eye depth in metres from `player:dive-changed` to grade the overhead light.
Use distance travelled through water for visibility along a ray. At the same
eye depth a close plant should stay sharper than a far bank. Keep the bank
hazy even when swimming just below the surface.

These sRGB references come from `water.ts` before exposure or surface blending.
The first column measures the vertical water path for an overhead view. For
the horizontal colour reference it measures the sight path to the subject.

| Metres | Horizontal tint | Overhead tint | Target distance to half contrast |
| -----: | --------------- | ------------- | -------------------------------: |
|    0–2 | `#80BDB2`       | `#93CCC1`     |                             12 m |
|      5 | `#70A9A3`       | `#8AC1B8`     |                             11 m |
|     12 | `#326474`       | `#6F9D9D`     |                              9 m |
|     35 | `#142D43`       | `#3C575F`     |                              6 m |
|    50+ | `#0B182A`       | `#152330`     |                              5 m |

The last column is an art target for A1 at each **eye depth**. Preserve the
current shallow 12 m setting. For exponential squared fog, divide √ln(2) by
the interpolated half-contrast distance to get density before height correction.
Use deep blue as the fog destination. Applying the overhead colour as fog would
make horizontal silhouettes disappear into a bright wall.

- Reuse `underwaterTint(depth, 1, target)` for the vertical reference. Interpolate
  in linear light. Keep a faint upward gradient at the darkest stop.
- Depth events arrive in bands. Ease changes across a band without flashing
  on breath updates. Keep the same tint while ascending through the same depth.
- Let `player:medium-changed` restore current air weather on exit, including
  dusk. Ignore any remaining breath recovery events in air.
- For low quality, one fog density and a static upward gradient suffice. Check
  that the nearest shoreline forms remain distinct at 2 m, that a 12 m horizontal
  view loses contrast in deeper water and that the exit stays legible without motion.

These targets describe the requested renderer pass. The current renderer uses
a fixed underwater fog density.

## Rock contacts

The terrain view bevels the plain box fallback and preserves any authored subdivisions.
Climb centres and top elevations remain flush. Cut rock batches use the same mineral
bands. Baked ground shade follows each rock footprint, with a small offset away from
the key light. Only tile or prop residency changes rebuild the colour field. Every
resident ground keeps a copy of its original RGB8 and one float per vertex, 29,575
extra bytes per full tile. Recomputing from that copy prevents compounding on reload.
Authored landmark feet and upward deposits are baked offline in the shared model.

## Distant profiles

The starting crest uses six instanced faces of the Poly Haven shelf-rock
scan. The lower detail takes over at 48 m. Both levels use the same cliff
sampler as the skyline. The western spires keep a wider gap above the fog.

The two far placements and both climb faces borrow one CC0 cliff sampler.
The photographic layers run across the landscape at large scale. The landings
retain six distinct UV islands through the bevels and a pale upper lip.
Tint and UV work happens at installation, before the first GPU upload.
Their taper, offset shoulders and angled cuts carry the contrast through the haze.
Keep the right crown split above the ridge from the initial camera, including
at the smaller viewport in the horizon test. The two levels retain identical
high points. Only the nearer level carries the thin metal band and extra rib.

## Story carvings

The shared Poly Haven rock and cliff maps cover the three action silhouettes.
Each near socket borrows the smaller shelf-rock mesh. The far cut loses the
skirt and bevels at 12 m and the whole assembly drops out past 42 m. The
inlay follows focus, journal entries and save restoration. The kit consumes
existing discovery anchors and never registers an interaction or collider.

## Lower gallery

The frame uses the shared CC0 cliff map and the bay light colour reference.
It follows the existing reduced-motion and save callbacks. Each of the two
detail levels has one stone batch and one inlay batch. The profiles leave
the moving parts and the central swim clear.

The three outer cuts carry thin luminous edges that widen in the far mesh.
At sites with a motif, three of the existing lights sit above the carving in
the same low-to-high pattern as the notes in the reader. The three lights
stay in the first eight layers on low and face the viewer on either approach.
