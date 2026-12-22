# Art direction v1

Mood references (games and real places, never copied): [REFERENCES.md](REFERENCES.md).

**The sky fits inside the stone.** Stand at the foot of a massive, almost black pier.
A sliver of white sky cuts through its shoulder. Through that cut, a far larger silhouette
repeats the gesture. Wind turns the wet underside of a leaf silver for a second. The pier stays
still. Build the contrast between these three scales into every vista.

## Composing a view

- At eye height, stage a hand-sized edge or frond within 2 m, a traversable opening across
  8–30 m and one interrupted skyline beyond 100 m. Offset the openings to reward moving sideways.
  Leave at least a third of the horizon quiet. Avoid centred corridors of repeated lights.
- Work in three value groups. Squint at a 160 px greyscale thumbnail. A dark silhouette should
  separate from a middle-distance bank and a pale horizon. Keep the darkest joint and sharpest
  edge near the observer. Judge the same view from the reverse approach and below the water.
- In the Basin, broad apricot light grazes fluted, salt-pale shelves. A broken blade stands
  across the wind. Below the surface, switch the dominant axis to vertical. Cool shafts of light
  pick out the undersides of bridges and hanging growth. Keep open water between layers.

## Colour script

Hex values are sRGB inputs. Convert once to linear for lighting and interpolation. Use ground
and mass for roughly 70% of solid surfaces, growth and weathering for most of the rest. Keep
the brightest natural colour to small moving edges. These are working studies pending A3 moods.

| Working region  | Ground    | Built mass | Growth    | Dominant light | Silhouette cue                       |
| --------------- | --------- | ---------- | --------- | -------------- | ------------------------------------ |
| Arrival Basin   | `#BFA987` | `#56616A`  | `#80535D` | `#FFE1B2`      | leaning blades above low shelves     |
| Submerged Ruins | `#355A62` | `#213A49`  | `#B58167` | `#91E3D2`      | suspended ribs over long drops       |
| Silent City     | `#837985` | `#383448`  | `#B69981` | `#E8D6FC`      | tight clusters of staggered fins     |
| Drowned Expanse | `#48767E` | `#2D4354`  | `#B6C78E` | `#CEE8ED`      | long low interrupted bands           |
| The Fracture    | `#95594C` | `#432F37`  | `#C49763` | `#FFBC82`      | diagonal planes in opposition        |
| The Hollow      | `#4C4944` | `#25272F`  | `#899C68` | `#DAD691`      | heavy overhangs and narrow skylights |

## Sky and air

| Study | Zenith    | Horizon and distant haze | Key       | Shadow fill |
| ----- | --------- | ------------------------ | --------- | ----------- |
| Dawn  | `#465379` | `#FAC1A5`                | `#FFD0A1` | `#767DA0`   |
| Day   | `#396884` | `#DFE8DD`                | `#FFE1B2` | `#86A7BB`   |
| Dusk  | `#393554` | `#DC8779`                | `#FFA064` | `#645981`   |
| Night | `#0B1026` | `#394558`                | `#A8C0DB` | `#354064`   |

For A1's first gradient, hold the horizon colour through the lowest 5°, then ease to zenith
by 70°. One small, hard sun with a broad faint halo. Fade stars into haze before the skyline.
Use raking light across the joints. Leave ambient detail in shadow, even on low with shadows off.
Aim for about half contrast at 150 m in the Basin, with denser air in hollows. Fade distant
geometry into the same horizon colour before the preset cut. `src/rendering/daylight.ts` joins
these studies into a day (D-055).

Observations behind the moving sky (two game frames, two photographs, studied and not traced):

- _No Man's Sky_, Origins skies: cloud in long cool sheets that thin towards a pale, luminous
  horizon. Far landmarks lose detail before they lose their outline.
- _Subnautica_, dawn at the surface: warm rims on the side of the sun against a colder zenith, and
  the same warmth broken up on the water.
- NASA, a shelf cloud over open country: a bright rounded edge on top, a dark ragged base, and a
  pale clear strip under it. The strip is what makes the front look as if it is moving.
- NPS, Acadia at night: a dense river of stars that fades into haze, a green glow low down, and a
  cool foreground that can still be read.

## Building grammar

Work on a 0.5 m grid, in 4 m bays. Base centre at the origin, +Y up, front faces +Z, ascent
toward −Z. Apply scale. Steps are a subdivision of the bay. Keep sockets, feet and landings
fixed across LODs. Give A2 separate, simple collision dimensions. Do not mirror with negative scale.

- **Split blade.** Begin with a thick rectangular extrusion. Clip a shoulder, divide the crown
  into unequal tines, leave daylight in the cut. A 1 × 4 × 1 m pier reads at four times its
  width. Repeat at landscape scale, keeping human-sized steps near its foot.
- **Spanning cut.** Carry a slab across a void. Cut the inside corners back in long angled
  facets. Vary the shoulders left to right. Preserve a clear rectangle for passage. No
  keystones, columns with capitals, human doors or applied writing.
- **Joints.** Seat a broad foot on a level rock cut, let sediment gather along one side.
  Recess a dark band about 5 cm wide below a change of section. A thin warm alloy lip catches
  light on the opposite edge. Terminate both before a void. Reserve repeated bright lines for
  real signals. Below water, stain along a shared world elevation when placed.
- **Surfaces.** Start with matte stone (roughness 0.82, metalness 0), a pale exposed edge
  (`#B6B9AA`), deep joint (`#233040`) and brushed alloy (`#B78962`, roughness 0.38,
  metalness 0.75). Wet patches lower roughness to 0.32. Keep bevels 2–5 cm at contact distance.
  Use broad vertex tints and one shared surface for blockouts. Remove small seams before
  silhouette cuts at distance. Check every piece in flat light.

### Submerged architecture blockout

The first silhouette test is a gap. From below, leave a single clear wedge of bright
water between two offset stone ribs. From above, let a broken landing cast a broad
shadow across the next bay. Use the same stone cuts as the shore kit, but move the
weight above eye level. A diver should be able to tell up from down in a still frame
with colour disabled.

Use the following fabrication dimensions in metres. X spans the bay, Y is height
above its floor and the long axis follows −Z. Origins sit on the floor plane, even
for suspended pieces. The centreline is X = 0.

| Study        | Width × height × depth | Placement and clearance                                                                                        |
| ------------ | ---------------------- | -------------------------------------------------------------------------------------------------------------- |
| Rib pair     | 8 × 8 × 1              | Feet at X = ±3.5. Keep X = −2 to +2 empty up to Y = 5. Leave a 1 m slot at the crown.                          |
| Half landing | 4 × 0.5 × 4            | Top at Y = 0.5. Snap side edges to adjacent decks. Chamfer only the underside at joins.                        |
| Return       | 4 × 4 × 1              | Seat against an outer rib face. End the short arm 1 m below its high corner. Keep it outside the swim opening. |

Start with a pair, then an empty 4 m bay, then a second pair rotated 180° about Y.
Offset the landing to one side of the route. Leave the other side open to depth.
Use plain side boxes and a lintel above Y = 5 as collision references for A2.
Keep both levels of detail outside the clear volume. Clip trim to its host.

Test the group at 2, 12 and 35 m along the viewing ray using the water study below.
At 2 m check the feet and joins. At 12 m the central gap must survive a 160 px
greyscale reduction with shadows off. At 35 m lose the joints before losing the
opening. If the opening closes, widen the cut before raising contrast. Keep the
regional accent out of this test. Target one vertex-colour batch per repeated piece
and detail level, with no lights or textures added for readability.

## Living forms

Ground growth has three flexible vanes rising from a common low cup. Cluster in sheltered
cracks, 0.15–0.6 m tall. Bend tips in sequence with a long pause between gusts. Anchor the base.
A swimmer is a hollow spindle with a continuous skirt. A wave travels from wide rim to narrow
tail, followed by a glide. Keep its central hole readable in profile. Start with instanced
opaque wedges and simple silhouettes. Avoid faces, limbs and regular architectural spacing.

Use pale citron (`#DADC8D`) on the underside of a living rim. Reveal it by turning or breathing
over 4–8 seconds. A single bright cluster per view is enough. No blinking or cast point lights.
In reduced motion the shape and underside value still distinguish life from a steady, hard-edged
signal. Keep the silhouette distinct in monochrome.

## Water

At grazing angles show a broken reflection of the horizon, looking down show the bottom.
Start with a broad 3 m swell and fine cross-ripples. Keep movement slow enough to inspect a
submerged edge. Outline contacts with a narrow pale meniscus. Avoid a continuous white shore.

| Sight path through water | Composite colour target | What survives                                 |
| ------------------------ | ----------------------- | --------------------------------------------- |
| 0–2 m                    | `#80BDB2`               | warm sand, sharp contact shadows              |
| 2–12 m                   | `#326474`               | red fades first, large joints and silhouettes |
| 12–35 m                  | `#142D43`               | cool rim light and broad masses               |
| beyond 35 m              | `#0B182A`               | faint overhead gradient                       |

Blend by distance through water, including horizontal views. Keep the exit surface lighter
than the depths. Confine soft caustics to sunlit shallows. On low or reduced motion a static
light gradient carries the same information. Avoid full-screen distortion and camera rocking.

### Daylight water palette for A1

Use the reference samplers in `src/rendering/materials/water.ts` with a reusable Three
Color. All mixes are linear. Measure metres along the submerged part of the viewing ray.
A horizontal ray can have a long sight path even just below the surface.

- Above water, `surfaceTint` mixes the path colour toward day haze `#DFE8DD`. Pass the
  clamped cosine between surface normal and direction to the viewer. Reflection rises
  from 2% looking straight down to 88% at grazing angles with a fifth-power falloff.
- Below water, `underwaterTint` keeps the path colour for horizontal and downward views.
  Pass the world Y component of the unit viewing ray. Ease into overhead light
  `#AFE4D8` between 0.58 and 0.90. Fade the maximum mix from 36% at 2 m to 1% at
  50 m, retaining a faint cue in still water.
- These are colour targets. Keep the renderer in charge of depth, contacts and motion.
  Use the Water panel in the review scene to check both sides at the same distance.

### Populated basin colour review (T-M2-A4-07)

Checked the production basin with placement enabled in Chromium, medium, 800 × 450
at 2×. Use the same eye and aim in metres for comparisons. Restore clear day
between passes. Dusk and mist use the renderer's manual weather controls.

| Eye → aim                           | Comparison                         | Result and direction                                                                                                     |
| ----------------------------------- | ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| (16, 9.62, 80) → (8, 5, 48)         | Day, full dusk, 65% dusk at 2× fog | Uprights separate cleanly against the sky. The far ridge softens before the near silhouettes. Keep the current contrast. |
| (−22, 2, 18) → (−20, 0.25, 12)      | Day and full dusk                  | Warm leaves read against sand. Water holds the pale day reflection even under a coral sky.                               |
| (−16, −0.65, −5) → (−16, −0.65, −8) | Day and full dusk at 2× fog        | The plants stay distinct against the blue band. Both images match. Keep airborne particles out of the water.             |
| (−16, −0.65, −5) → (−16, 2, −8)     | Full dusk                          | The exit remains lighter than the horizontal view. Preserve this cue on low and with motion reduced.                     |

At the bank, sampling the frame downscaled to CSS pixels from the top left, sky
(388, 72) changed from RGB (232, 238, 225) to (229, 141, 123). Water (80, 194)
changed only from (143, 167, 155) to (143, 165, 153). Treat these as comparisons
on one renderer, not pixel thresholds across devices.

For A1's next water pass, feed the current air horizon to the grazing reflection
in `water.ts`. Keep the near-normal shelf tint and underwater exit independent.
Check that the dusk reflection warms towards the sky while the bottom stays
visible looking down. Reset to day and verify the pale reflection returns.

## Field journal and HUD

For A6, use an opaque ink panel (`#101C28`), paper text (`#F0F1DF`), secondary text
(`#B1C5CA`), 18 px system sans body at 1.5 line height, 16 px minimum labels, 8 px spacing
and a narrow clipped corner. Use tabular numerals for instrument readings. Keep text at least
4.5:1 against the actual backing. On bright scenery give captions their own ink backing.

Use cyan `#3FD6FF` with an open bracket and verb for focus, amber `#FFD27A` with a double rule
and label for journal annotations. Give keyboard focus a 2 px solid outline. A steady luminous
inset with a physical recess distinguishes an operable surface even without colour. Show
controls only in reach. No floating destinations, pulsing trails or progress badges.
A mechanism's appearance follows its physical state regardless of the journal.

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
  The [offline pipeline](../../tools/asset-pipeline/README.md) uses meshoptimizer 1.1.1 and
  the Basis Universal v1.15 CLI (v1.15_rel2).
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
