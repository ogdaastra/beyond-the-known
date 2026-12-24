> ⚠️ **Spoilers.** The four later regions: their part in the mystery, places, mechanisms and levels.

# The four later regions

All four are built. Where this page and the game differ, the game is right: `content/` holds every find,
and `src/world/{city,expanse,fracture,hollow}/plan.ts` hold where things stand.

---

## 1. Where the six regions lie

The Arrival Basin is the calm middle. The others wrap round it in uneven patches that run into each other
(`patches` in `content/regions`, read by `src/world/patches.ts`), so no border is straight and most regions
touch several others. North is towards `-Z`. Everything is within `X, Z ∈ [-768, 768]`.

| Region            | Where it is                                                                                                                                           | Levels               |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------- |
| `arrival_basin`   | The middle, with green points and islets off every shore                                                                                              | `-40 → 60 m`         |
| `submerged_ruins` | The shelf north of the landing, and shoals round it                                                                                                   | `-60 → 0 m`          |
| `silent_city`     | The island in the east                                                                                                                                | `-60 → 110 m`        |
| `drowned_expanse` | A winding deep from the north-east, over the north and down the whole west side, and another by itself in the south-east                              | `-330 → -20 m`       |
| `the_fracture`    | Broken red highland and its cleft along the south, four sunken steps past it, a worn-down dome in the south-east and a bank of sand in the north-east | `-60 → 80 m`         |
| `the_hollow`      | Under the landing. A drowned way in from the deep in the north, another from the west, and a dry way down from the red cleft (`[-172, 3, 408]`)       | `-318 → -96 m`, dark |

`the_hollow` has air and a sea of its own, at `Y = -236 m`.

Little of the Fracture is dry. The arms and islands that used to stand past its cleft are shallows now, most of
them 5 to 26 m down (`tools/terrain/land/sunk.ts`). Rock still hangs in the air over two of them, so they can be
found from far off.

---

## 2. Silent City (`silent_city`, Layer B part 2)

- **Purpose:** Shatters Misconception 2 (_"a vanished residential metropolis"_). Across
  vast plazas and towering staggered fins there is not a single home, kitchen, market or grave—every
  spire is a solid structural counterweight bolted deep into a dangerously thin shell, paired with
  a stratigraphic archive and a star-drift observatory.
- **Mood & palette:** Vast, orderly, austere, monastic stillness; zero rubble
  or combat decay. Ground `#837985`, built mass `#383448`, lichen/growth `#B69981`, cool pale-lilac
  daylight `#E8D6FC`, crisp brushed alloy `#B78962`.
- **Ways in and out:**
  - _Primary overland entry:_ Broken coastal viaduct crossing `X = -128` along `Z ∈ [-112, -80]`
    from Arrival Basin's northwestern headland onto the southern terrace (`[-156, 18, -96]`).
  - _Coastal swim/climb entry:_ Stepped wet landing on `X = -128`, `Z = -156` rising from
    `submerged_ruins`'s western cove.
  - _Exit down to `drowned_expanse`:_ Vertical ballast transit shaft on the north plaza edge
    (`[-256, 24 → -58, -244]`, opened by knowledge-free `puz_city_counterweight_shaft`, `[2, 3, 4]`).
- **Three places (`18` Chain 2 core discoveries):**
  1. **Ballast Spire Plaza** (`X ∈ [-240, -156]`, `Z ∈ [-152, -56]`, `Y = +18..+34 m`): broad
     uncluttered courts, reflecting pools showing 12 s windless standing-wave ripples, solid basalt
     fins (`40–90 m` tall, zero windows), single-bench steward transit alcoves, and the counterweight
     shaft lock (`puz_city_counterweight_shaft`).
  2. **Stratigraphic Core Archive** (`X ∈ [-312, -236]`, `Z ∈ [-228, -148]`, `Y = +6..+22 m`):
     recessed cutaway hall holding cylindrical basalt core racks, five-era layered masonry strata,
     deep void seismograph, pre-basalt crystal core, and orderly closure seal.
  3. **Star-Drift Observatory & Threshold Array** (`X ∈ [-356, -264]`, `Z ∈ [-120, -32]`,
     `Y = +52..+112 m`): elevated western crest with dual meridian shutters
     (`puz_city_observatory_shutter`, `[2, 2]`), star-drift ratio tables, un-drifted alloy reference
     bar, veiled-sky prism lens, stowed tool racks and upward contingency dish.
- **View:** Standing at the viaduct landing (`[-156, 18, -96]`), the player
  sees the staggered indigo spire cluster directly ahead, the observatory crest high to the
  southwest, and a clear look-back east across the sea toward Arrival Basin's dish.
- **Sound:** Coastal surf gives way to hushed high-stone
  wind + sparse resonant stone harmonic bed; caption `"Wind through tall stone spires."`.

---

## 3. Drowned Expanse (`drowned_expanse`, Layer D part 1 & Revelation 2)

- **Purpose:** Delivers **Revelation 2 (`ins_rev2_braced_shell`)**. Scales diving from
  coastal shelves (`-26 m`) to immense abyssal openness (`-50 m` to `-280 m`), proving the builders
  did not hollow out Orelis—volcanic basalt accreted around crystalline struts far older than the
  planet itself.
- **Mood & palette:** Abyssal, immense, humbling. Ground `#48767E`, built mass
  `#2D4354`, pale sea-green bioluminescence `#B6C78E`, cold overhead cyan falloff `#CEE8ED` fading
  into `#0B182A` past `35 m`, with faint warm pale-citron luminance (`#DADC8D`) breathing upward
  from the deepest trench seam.
- **Shape of the bed (2026-12-24, orlando: no huge sharp drops, crevasses and sprawling caves instead):**
  the shelf goes down by long slopes to an open bed at about `-130 m`. Whatever is deeper lies under
  rock: a rift in the north and the halls that it opened (`-318 m`), galleries and wells that water
  once made in the west, cracks where the slope slides in the south-east, and small systems under the
  shelf that lead on into the deep ones. `src/world/deep/halls.ts` has the halls, and
  `tools/terrain/land/{deep,rifts,caves}.ts` cut all of it. Every system has more than one way out.
- **Ways in and out:**
  - _Primary dive entry:_ The slope and the crevasses across `Z = -256` directly north of `submerged_ruins`
    Bench 2 (`X ∈ [-64, +32]`, `Y = -52 → -120 m`).
  - _Secondary shaft entry:_ Vertical flooded ballast shaft crossing `Z = -256` from `silent_city`
    (`X = -256`, `Y = -58 → -140 m`).
  - _Exit to `the_hollow`:_ Three-octave submerged harmonic airlock (`puz_expanse_abyssal_gate`,
    `[2, 3, 4]`) descending through the `Y = -320 m` trench floor seam (`[-112, -310, -432]`).
- **Three places (`18` Chain 3 core discoveries):**
  1. **Upper Slope and its Crevasse** (`X ∈ [-144, 64]`, `Z ∈ [-340, -264]`, `Y = -58..-110 m`): colossal
     tension pylon heads vanishing into darkness, peaceful 30 m `Abyssal Loom` filter feeders,
     trench signal surge, reef-free alloy margins, radial upward current swells, and pressurised
     steward diving alcoves.
  2. **Abyssal Tension Pylons & Pressure Bells** (`X ∈ [-272, -96]`, `Z ∈ [-428, -320]`,
     `Y = -135..-215 m`): breathable air-bell waystations (`puz_expanse_pressure_bell`, `[3, 4]`)
     spaced every `45–60 m` of descent so diving stays tense and fair without grind; tension-loaded
     anchor collars, `< 600 m` thin-floor sonar and steady `~1g` gravimeter readings.
  3. **Pre-Basalt Root Vault** (`X ∈ [-168, -48]`, `Z ∈ [-484, -396]`, `Y = -245..-310 m`): volcanic
     pillow basalt visibly moulded around pre-existing golden-citron crystalline core roots,
     four-panel accretion sequence relief, warm upward seam glow, dual-pitch root beat offset, and
     the abyssal harmonic gate (`puz_expanse_abyssal_gate`).
- **Sound:** A deeper ocean floor bed with distant
  structural tension creaks and pure sub-harmonic swell; caption `"Deep water pressure hum."`.

---

## 4. The Fracture (`the_fracture`, Layer D part 2 → C preview & Revelation 3)

- **Purpose:** Delivers **Revelation 3 (`ins_rev3_living_sustain`)** and gives the
  first tangible Layer C preview (local gravity cancelling along crisp standing-wave nodes).
  Overturns Misconception 3 (_"the Fracture catastrophe killed the builders"_): zero gore, zero
  blast craters; when machines failed to hold phase, the builders calmly latched their alcoves,
  racked their tuning staves and walked down alive into the Hollow.
- **Mood & palette:** Stark, uncanny, delicately strained—peak unease without
  horror clichés. Iron-rust fractured rock `#95594C`, bruised stone `#432F37`, dry ochre growth
  `#C49763`, low amber-peach raking light `#FFBC82`.
- **Ways in and out:**
  - _Primary overland entry:_ High eastern ridge path crossing `X = +128` (`Z ∈ [-96, -32]`,
    `Y = +32..+48 m`) from Arrival Basin's eastern overlook rim.
  - _Exit to `the_hollow`:_ Quieted phase-damper stair (`puz_fracture_seam_descent`, `[0, 0, 0, 0]`
    zero mechanical forcing) descending through the deep seam at `[264, -308, -184]` (`Y = -320 m`).
- **Three places (`18` Chain 4 core discoveries):**
  1. **Sheared Amplifier Ridge** (`X ∈ [148, 240]`, `Z ∈ [-140, -36]`, `Y = +28..+84 m`): cleanly
     parted alloy booster rings with atomically smooth unburnt shear faces, phase-cancellation
     glyphs, undamaged watch alcove latched from outside, counter-tone silence node every `12 s`,
     and shimmering horizon refraction.
  2. **Nodal Stasis Terrace** (`X ∈ [216, 332]`, `Z ∈ [-212, -104]`, `Y = -24..+18 m`): motionless
     suspended runoff water sheets, evenly spaced hovering stone slabs walkable along horizontal
     zero-gradient planes, resting `Still-Motes` marking safe footing visually, `0.00g` gravimeter
     notch, standing-wave relief and alloy damping vanes (`puz_fracture_nodal_bridge`, `[4, 5]`).
  3. **Procession Seam & Deep Threshold** (`X ∈ [228, 320]`, `Z ∈ [-244, -148]`, `Y = -120..-308 m`):
     mechanical-limit diagnostic tablet, observer-circuit relief, neatly racked tuning staves,
     repeating acoustic phase echo of calm descending footsteps, threshold dual-choice glyph, and
     the zero-forcing damper lock (`puz_fracture_seam_descent`).
- **Sound:** Open coastal wind gives way to an eerie dry
  stillness broken every `12 s` by twin detuned tones cancelling into brief dead silence; caption
  `"Twin hums cancel to stillness."`.

---

## 5. The Hollow (`the_hollow`, Layer C & Revelation 4 + Ending)

- **Purpose:** Emotional and intellectual crescendo (**Revelation 4 —
  `ins_rev4_maintained_chord`**) plus the knowledge-free two-way physical ending decision: **Calibration Bridge (`1:2:3:4` — Harmonise)** vs **Release Conduit (`4:3:2:1` — Unbind)**.
- **Mood & palette:** Pure cathedral-scale awe lit serenely from within. Dark
  mineral inner shell `#4C4944`, deep charcoal framing mass `#25272F`, muted sage highlights
  `#899C68`, warm golden-citron central Anchor luminance `#DAD691`.
- **Ways in and out:** Reached symmetrically via `drowned_expanse` (`[-112, -320, -432]`) or
  `the_fracture` (`[264, -320, -184]`), both opening onto the concave Outer Shell Overlook ring so
  neither arrival order feels secondary.
- **Three places (`16` Chain 5 core discoveries):**
  1. **Outer Shell Overlook** (`Y = -336..-368 m`, outer perimeter ring): inverted-sky concave
     basalt horizon, first full-scale sight of the Anchor suspended across warm mist, radial
     ring-normal `~1g` reading, `Chorus Blooms` swaying on the 12 s wave, and ceiling accretion roots.
  2. **Chorus Filament Gallery** (`Y = -396..-424 m`, sweeping mid-void causeway): luminous
     gossamer Chorus filaments humming layered vocal-like harmonics, dual-needle internal drift
     meter, four-octave physical-constant binding table, spherical metric-veil lens, and vigil
     harmony relief.
  3. **Central Coupler Ring** (`[0, -448, -256]`, `radius 42 m`): outer-shell reference mast,
     beacon arrival telemetry port, side-by-side dual-choice diagram, non-judgmental counterweight
     relief, and the two symmetric, mutually exclusive ending instruments
     (`puz_hollow_calibration_bridge` and `puz_hollow_release_conduit`, zero insight gates).

---

## 6. New ways to move

1. **Nodal Stasis Planes (`the_fracture`, later `the_hollow`):**
   - **Physical rule:** Horizontal standing-wave node volumes (`thickness ~0.4 m`) where vertical
     gravity cancels (`g_y = 0`) and flat stone slabs float cleanly at fixed harmonic height steps.
   - **Player interaction:** Walking onto a hovering slab feels solid and grounded; rotating the
     physical alloy damping vanes (`puz_fracture_nodal_bridge`, `[4, 5]`) smoothly shifts the node
     elevation steps to align slabs into a continuous
     chasm crossing.
   - **How it reads:** Motionless glassy water sheets and resting `Still-Motes`
     outline each safe horizontal plane clearly.
2. **Breathable Air-Bell Waystations (`drowned_expanse`):** Pressurised rock domes under water that refill
   breath at `-135 m` and `-215 m`.
3. **Counterweight Ballast Lifts (`silent_city`):** Slow kinematic stone
   platforms riding vertical ballast shafts once `puz_city_counterweight_shaft` (`[2, 3, 4]`) is
   balanced, linking `silent_city` seamlessly down to `drowned_expanse`.
