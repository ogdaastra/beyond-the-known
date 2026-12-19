> ⚠️ **SPOILERS (agents only, D-028).** These briefs describe mechanisms and creature behaviour.
> Creative director: stop reading here.

# Briefs for A2, A4 and A5

For agents only (coordinator relabel under D-028). Provides working region names,
stable IDs, spatial relationships, atmosphere and palette moods, and physical mechanism concepts
without revealing lore answers or solutions.

_Status: v1 (M1, T-M1-A3-05). Aligned with `docs/design/ART_DIRECTION.md`,
`docs/design/world/WORLD_SPEC.md`, and DECISIONS.md (D-006, D-017, D-019, D-020, D-023)._

---

## 1. Region working names, IDs and spatial briefs (for Agent 2)

Stable region IDs are permanent once merged into `content/regions/`. Working display names may be
refined in M2/M3 without changing IDs. All six regions form a continuous vertical descent from
sunlit surface to deep interior, so elevation and sightlines carry the player's sense of scale.

| Working name    | Stable ID         | Milestone | Elevation band (indicative)         | Primary physical links                                                                           | Spatial character & landmarks                                                                                                                                       |
| --------------- | ----------------- | --------- | ----------------------------------- | ------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Arrival Basin   | `arrival_basin`   | M4 slice  | Surface (+0 m to +60 m)             | Slopes directly into `submerged_ruins`; viaduct to `silent_city`                                 | Wide, terraced coastal dish curving down to shallow tide-pools and sea datum (Y = 0). Calm walking slopes; distant skyline frames `silent_city` and `the_fracture`. |
| Submerged Ruins | `submerged_ruins` | M4 slice  | Shallow to mid-depth (0 m to −55 m) | Continuous shelf from `arrival_basin`; deep drop to `drowned_expanse`                            | Terraced underwater shelves stepping down into vertical flooded shafts and open-water vaulted corridors. Clear vertical sightlines toward the surface light above.  |
| Silent City     | `silent_city`     | M5        | Coastal plateau (+15 m to +140 m)   | Viaduct from `arrival_basin`; causeway to `the_fracture`; shafts to `drowned_expanse`            | Monumental grid of tall, staggered stone spires and still reflecting pools. Vast, uncluttered plazas with strong downward verticality and deep dry shafts.          |
| Drowned Expanse | `drowned_expanse` | M5        | Abyssal (−50 m to −300 m+)          | Deep shelf from `submerged_ruins`; transit shafts from `silent_city`; lower gate to `the_hollow` | Immense open-water drop-off with colossal vertical pylons vanishing into dark water and broad terraced abyssal ledges. Emphasises openness and depth.               |
| The Fracture    | `the_fracture`    | M5        | Highland cleft (+30 m to −120 m)    | High ridge from `arrival_basin`; sheared causeway from `silent_city`; deep seam to `the_hollow`  | Stark, split highland canyon of opposed diagonal stone planes, terraced ledges and quiet suspended-water pockets descending into a narrow deep chasm.               |
| The Hollow      | `the_hollow`      | M5        | Deep interior (below crust)         | Abyssal gate from `drowned_expanse`; deep seam from `the_fracture`                               | Enormous spherical cavern beneath the planetary shell with a walkable outer ring and central overlook facing a vast luminous focal structure.                       |

### Key layout notes for Agent 2 (M1/M2 Arrival Basin & Submerged Ruins blockout)

- **Continuous shore transition:** Arrival Basin should slope naturally into Submerged Ruins without
  a loading screen or artificial wall—the player sees dry terraced stonework continuing unbroken
  below the water surface (Y = 0).
- **Distant horizon silhouettes:** Per `WORLD_SPEC.md`, keep distant landmark silhouettes separate
  and resident. From Arrival Basin's upper rim, the player should be able to spot:
  1. The tall, staggered fin-cluster of `silent_city` on one horizon.
  2. The pale, split ridge of `the_fracture` on another.
  3. At least a third of the horizon left open sea and quiet sky (matching `ART_DIRECTION.md`).
- **Tidal and water-level feel:** Coastal pools in Arrival Basin should sit near sea datum (Y = 0)
  with clear vertical channels connecting them to the deeper shelf, so water movement feels linked
  to the seabed rather than surface surf alone.
- **No invisible walls or arbitrary gates:** Physical terrain (steep cliffs, deep water pressure
  or closed physical mechanisms) shapes early exploration naturally; any mechanism can be operated
  immediately if the player knows how.

---

## 2. Region mood and atmosphere briefs (for Agent 4 — palette pass)

These briefs answer `@A4`'s request for spoiler-free region moods to lock the palette pass in
`docs/design/ART_DIRECTION.md`. A4's existing working colour studies already fit the tone well;
notes below confirm what each region should _feel_ like and highlight key visual contrasts.

### General visual principles across all six regions

- **Register:** Awe and quiet wonder first; melancholy and hushed unease in deeper regions; zero
  gore, horror clichés or visual clutter.
- **Material contrast (subtle clue):** Native basalt/sedimentary stone should show honest, ancient
  erosion (salt-pale edges, water smoothing, sediment gather), while inlaid brushed resonant alloy
  lips and recesses remain **remarkably crisp and uncorroded**, even underwater.
- **Architectural posture:** Clean, austere, load-bearing monumentalism—no domestic clutter,
  barricades, blast marks or battle damage. Structures feel engineered, patient and calmly vacated.
- **Light & air:** One pale, hazy sun with a broad soft halo; distant stars slightly veiled/soft at
  night. Never harsh high-saturation sci-fi neon; emissive accents stay quiet, steady and purposeful.

### Per-region mood briefs

1. **Arrival Basin** _(M4 vertical slice)_
   - **Mood:** Open, sunlit, serene and deceptively legible. A quiet threshold that invites the
     player to slow down, look closely and trust their senses.
   - **Palette & light check:** A4's warm sandstone/salt-pale ground (`#BFA987`), cool slate built
     mass (`#56616A`), muted plum-rust coastal growth (`#80535D`) and broad apricot key light
     (`#FFE1B2`) hit the exact tone—welcoming without feeling cosy or domestic.
   - **Atmosphere & detail:** Soft coastal haze softening distant silhouettes (~50% contrast at
     150 m); crisp raking sunlight across weathered flutes and thin brushed-alloy lips; translucent
     coastal fronds swaying gently in sheltered cracks.

2. **Submerged Ruins** _(M4 vertical slice)_
   - **Mood:** Hushed, cool, weightless and quietly awe-inspiring. The gentle tension of diving into
     clear-to-deep water where monumental forms feel intact and purposeful rather than wrecked.
   - **Palette & light check:** A4's deep teal-slate stone (`#213A49`), muted sea-floor silt
     (`#355A62`), warm coral-ochre growth (`#B58167`) and cool turquoise-mint shafts (`#91E3D2`)
     match well. Keep the upper exit surface noticeably lighter than the depths below.
   - **Atmosphere & detail:** Strong vertical axis—cool light shafts grazing the undersides of
     suspended ribs and bridges; subtle pale meniscus where stonework breaks the surface; calm
     bioluminescent pale-citron (`#DADC8D`) accents on slow swimmers and fronds.

3. **Silent City** _(M5 expansion)_
   - **Mood:** Vast, orderly, austere and hauntingly still. Deep melancholy without tragedy or
     violence—a monumental place that feels deliberately, calmly closed and left behind.
   - **Palette & light check:** A4's cool grey-lavender stone (`#837985`), deep indigo-charcoal
     spires (`#383448`), pale lichen/dust accents (`#B69981`) and cool pale-lilac daylight
     (`#E8D6FC`) convey the right monastic stillness.
   - **Atmosphere & detail:** Long, crisp shadows across still reflecting pools; towering staggered
     fins framing slivers of sky; zero clutter, zero rubble piles.

4. **Drowned Expanse** _(M5 expansion)_
   - **Mood:** Abyssal, immense and humbling. Scale does the heavy lifting—the player feels very
     small in open, quiet dark water punctuated by distant vertical giants and soft living light.
   - **Palette & light check:** A4's deep oceanic slate (`#2D4354`), muted abyssal ground
     (`#48767E`), pale sea-green bioluminescence (`#B6C78E`) and cold pale-cyan overhead falloff
     (`#CEE8ED`) fit cleanly. Keep distant abyssal vents hinting at a very faint, warm deep glow
     far below.
   - **Atmosphere & detail:** Broad distance fog in water (fading smoothly toward `#0B182A` past
     35 m); colossal dark silhouettes emerging gradually from the murk; rare, tranquil clusters of
     bioluminescent life.

5. **The Fracture** _(M5 expansion)_
   - **Mood:** Stark, uncanny and delicately strained. Peak unease in the game—achieved through
     stillness, sheared geometry and subtle wrongness rather than threat or darkness.
   - **Palette & light check:** A4's iron-rust fractured rock (`#95594C`), dark bruised stone
     (`#432F37`), dry ochre growth (`#C49763`) and low amber-peach raking light (`#FFBC82`) give a
     strong, memorable break from the cool blues and neutrals of the other regions.
   - **Atmosphere & detail:** Opposed diagonal planes; glassy, motionless sheets of water and fine
     suspended dust catching raking light along flat horizontal planes; minimal wind motion
     (strictly respecting reduced-motion settings).

6. **The Hollow** _(M5 expansion)_
   - **Mood:** Pure, breathless awe—the emotional crescendo where wonder, melancholy and clarity
     converge. Cathedral-scale openness lit from within rather than from a sky.
   - **Palette & light check:** A4's dark mineral shell (`#4C4944`), deep charcoal framing mass
     (`#25272F`), muted sage highlights (`#899C68`) and luminous warm-gold/pale-citron key light
     (`#DAD691`) work beautifully—ensure the central luminous light feels serene and ancient rather
     than harsh or fiery.
   - **Atmosphere & detail:** Vast atmospheric depth inside a curved cavern; slow, gentle ripples of
     light across suspended mist; crisp architectural walkways framing an enormous central void.

---

## 3. Mechanism and wildlife concepts (for Agent 5)

All mechanisms follow **D-006 (knowledge never gates mechanisms)**: every mechanism is a purely
physical system that responds to the right action from the first minute of play, with zero checks
against journal insights or story flags. All feedback must work visually and audibly (and without
relying on hue alone, per `GAME_DESIGN.md` accessibility baseline).

### Core mechanism families

| Concept                   | First appears          | Player verb(s)                    | Physical rule (spoiler-free)                                                                                                                                                                  | Observable feedback (visual + audio + accessibility)                                                                                        |
| ------------------------- | ---------------------- | --------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| **Harmonic Tuning Array** | Arrival Basin (M4)     | Focus, interact / cycle state     | A set of 2–4 physical resonators (pillars or inset plates) that unlock a conduit or gate when set to a matching whole-number interval pattern (e.g., 1:2, 2:3, 3:4).                          | Distinct musical pitch per state + recessed physical notch position + steady luminous inset bar (readable in monochrome and with captions). |
| **Fluid-Coupled Conduit** | Submerged Ruins (M4)   | Swim/dive, interact / open sluice | Acoustic/resonant channels that only transmit cleanly when filled with water (or submerged). Opening a sluice floods a dry chamber or bridges a submerged acoustic path.                      | Audible pitch clarifies from muffled rattle to pure sustained tone; visible meniscus/ripple and calm luminous trace along the alloy joint.  |
| **Signal Receiver**       | Arrival Basin (M4)     | Equip/hold, aim, tune frequency   | Passive directional receiver that detects low-frequency pulses and subtle beat-frequency wobbles. Signal clarity and amplitude vary with direction and depth.                                 | Directional meter / waveform readout with tabular numerals + gentle stereo tone + caption text for frequency/beat state.                    |
| **Acoustic Echo Probe**   | Arrival Basin / Ruins  | Scanner pulse / listen            | Emitting a short scanner ping (or triggering a natural chime) returns a delayed echo indicating hollow cavities behind rock or beneath the floor.                                             | Scanner range/depth readout (tabular numerals) + crisp echo pulse + subtle visual ring ripple on the scanned surface.                       |
| **Phase Coupler Ring**    | Fracture / Hollow (M5) | Interact, align couplers          | Multi-point physical alignment ring supporting two distinct stable configurations (constructive lock vs. inverted release). Either configuration can be executed directly by physical action. | Clear geometric alignment markers, distinct sustained harmonic chord per configuration, and physical mechanical shift of the ring.          |

### Non-combat wildlife behaviour concepts (for M2 A5 + A4 collaboration)

Per **D-019**, no creature attacks, chases or deals damage. Each species acts as a living,
observable environmental instrument:

1. **Coastal fronds** _(Arrival Basin, Submerged Ruins)_: Flexible grounded stalks that sway in
   phase with the slow subterranean tidal cycle rather than wind; retract when a nearby resonator is
   misaligned and open to reveal a pale luminous underside when aligned.
2. **Pelagic swimmers** _(Submerged Ruins, Drowned Expanse)_: Slow, peaceful hollow-spindle
   swimmers that gather near active underwater conduits and pulse rhythmically at the conduit's
   local interval—acting as a natural visual guide for attentive divers.
3. **Mineral grazers** _(Arrival Basin, Silent City)_: Small shelled creatures clinging to
   stonework; emit a brief, clear chime when approached or when the tide shifts, echoing differently
   over hollow chambers than solid rock.
4. **Deep-trench filter feeders** _(Drowned Expanse)_: Colossal, slow-gliding abyssal silhouettes
   following deep currents; purely peaceful scale landmarks.
5. **Nodal motes** _(The Fracture)_: Quiet, slow-drifting crystalline particles that cluster strictly
   along stable horizontal surfaces/planes, helping the player read safe footing visually.
