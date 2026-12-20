> ⚠️ **SPOILERS (agents only, D-028).** This file describes all four M5 expansion regions, their
> mystery roles, sub-locations, mechanisms, traversal rules and placement coordinates. Creative
> director: stop reading here unless you want post-vertical-slice regions spoiled.

# M5 region briefs: purpose, moods, grid bounds and placement rules

Agents-only brief for **T-M5-A3-01** (D-028). Equips `@A1` (`T-M5-A1-01`), `@A2` (`T-M5-A2-01`,
`T-M5-A2-02`), `@A4` (M5 kits and palettes), `@A5` (`T-M5-A5-01`, `T-M5-A5-02`) and `@A6`
(`T-M5-A6-01`) with concrete, non-overlapping D-020 grid envelopes, sightline rules, moods,
traversal mechanics and sub-location placements for all four M5 regions (`silent_city`,
`drowned_expanse`, `the_fracture`, `the_hollow`).

_Status: v1 (`[PROVISIONAL]` pending M4 vertical-slice gate, D-025). Aligned with
`docs/lore/UNIVERSE_BIBLE.md` (v3), `docs/lore/MYSTERY_GRAPH.md` (v2), `docs/lore/PUZZLE_SPECS.md`,
`docs/design/ART_DIRECTION.md`, `docs/design/world/WORLD_SPEC.md` (D-020), `src/world/horizon.ts`,
and `tools/world-editor/regions.ts`._

---

## 1. Six-region D-020 world grid & face-sharing layout (for `@A2` & `@A1`)

Aligned directly with `@A2`'s live distant silhouettes in `src/world/horizon.ts` (`'fins'` at
`[-204, -2, -156]` → `silent_city` to the west-northwest; `'cleft'` at `[198, -2, -116]` →
`the_fracture` to the east-northeast) and verified mathematically against
`tools/world-editor/regions.ts` (`validateRegions`: zero 3D volume overlap, every adjacent pair
sharing an exact 2D face inside `X, Z ∈ [-768, 768]`, `Y ∈ [-512, 512]`):

| Region ID         | Milestone            | `bounds.min` `[X, Y, Z]` | `bounds.max` `[X, Y, Z]` | 128 m tile span             | Reciprocal `adjacent` links (shared face)                                                    |
| ----------------- | -------------------- | ------------------------ | ------------------------ | --------------------------- | -------------------------------------------------------------------------------------------- |
| `arrival_basin`   | Live (M4)            | `[-128, -40, -128]`      | `[128, 96, 128]`         | `2 × 2` (`-1..0, -1..0`)    | `submerged_ruins` (`Z = -128`), `silent_city` (`X = -128`), `the_fracture` (`X = 128`)       |
| `submerged_ruins` | Live (M4)            | `[-128, -64, -256]`      | `[128, 48, -128]`        | `2 × 1` (`-1..0, -2`)       | `arrival_basin` (`Z = -128`), `silent_city` (`X = -128`), `drowned_expanse` (`Z = -256`)     |
| `silent_city`     | M5 #1 (`T-M5-A2-01`) | `[-384, -64, -256]`      | `[-128, 160, 0]`         | `2 × 2` (`-3..-2, -2..-1`)  | `arrival_basin` (`X = -128`), `submerged_ruins` (`X = -128`), `drowned_expanse` (`Z = -256`) |
| `drowned_expanse` | M5 #2 (`T-M5-A2-02`) | `[-384, -320, -512]`     | `[128, 48, -256]`        | `4 × 2` (`-3..0, -4..-3`)   | `submerged_ruins` (`Z = -256`), `silent_city` (`Z = -256`), `the_hollow` (`Y = -320`)        |
| `the_fracture`    | M5 #3                | `[128, -320, -256]`      | `[384, 160, 0]`          | `2 × 2` (`1..2, -2..-1`)    | `arrival_basin` (`X = 128`), `the_hollow` (`Y = -320`)                                       |
| `the_hollow`      | M5/M6 climax         | `[-384, -512, -512]`     | `[384, -320, 0]`         | `6 × 4` cavern (`Y < -320`) | `drowned_expanse` (`Y = -320`), `the_fracture` (`Y = -320`)                                  |

### Streaming & horizon handoff (`@A1` `T-M5-A1-01`, `@A2` `T-M5-A2-01`/`-02`)

1. **Swap distant silhouettes cleanly:** When `silent_city` tiles `(-3,-2)..(-2,-1)` stream in,
   replace the static `'fins'` horizon stand-in (`[-204, -2, -156]`) with live terrain and spires;
   repeat for `'cleft'` (`[198, -2, -116]`) when `the_fracture` tiles stream in.
2. **Altitude-aware loading for `the_hollow`:** Because `the_hollow` shares the horizontal footprint
   below `Y = -320 m`, `@A1`/`@A2` should treat `the_hollow` as a separate underground volume streamed
   only as the player descends past `Y = -260 m` through `puz_expanse_abyssal_gate` or
   `puz_fracture_seam_descent`, keeping surface draw calls and triangle counts strictly inside
   `WORLD_SPEC.md` budgets.

---

## 2. Region 3 — Silent City (`silent_city` · M5 #1, Layer B part 2)

- **Experiential purpose:** Shatters Misconception 2 (_"a vanished residential metropolis"_). Across
  vast plazas and towering staggered fins there is not a single home, kitchen, market or grave—every
  spire is a solid structural counterweight bolted deep into a dangerously thin shell, paired with
  a stratigraphic archive and a star-drift observatory.
- **Mood & palette (`ART_DIRECTION.md`):** Vast, orderly, austere, monastic stillness; zero rubble
  or combat decay. Ground `#837985`, built mass `#383448`, lichen/growth `#B69981`, cool pale-lilac
  daylight `#E8D6FC`, crisp brushed alloy `#B78962`.
- **Entry links (`@A2`):**
  - _Primary overland entry:_ Broken coastal viaduct crossing `X = -128` along `Z ∈ [-112, -80]`
    from Arrival Basin's northwestern headland onto the southern terrace (`[-156, 18, -96]`).
  - _Coastal swim/climb entry:_ Stepped wet landing on `X = -128`, `Z = -156` rising from
    `submerged_ruins`'s western cove.
  - _Exit down to `drowned_expanse`:_ Vertical ballast transit shaft on the north plaza edge
    (`[-256, 24 → -58, -244]`, opened by knowledge-free `puz_city_counterweight_shaft`, `[2, 3, 4]`).
- **Three sub-locations & placement rules (`18` Chain 2 core discoveries):**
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
- **Sightline rule (`@A2`/`@A4`):** Standing at the viaduct landing (`[-156, 18, -96]`), the player
  must frame the staggered indigo spire cluster directly ahead, the observatory crest high to the
  southwest, and a clear look-back east across the sea toward Arrival Basin's dish.
- **Region transition audio/UI (`@A6` `T-M5-A6-01`):** Crossfade coastal surf into hushed high-stone
  wind + sparse resonant stone harmonic bed; caption `"Wind through tall stone spires."`; Journal
  section header `Silent City`.

---

## 3. Region 4 — Drowned Expanse (`drowned_expanse` · M5 #2, Layer D part 1 & Revelation 2)

- **Experiential purpose:** Delivers **Revelation 2 (`ins_rev2_braced_shell`)**. Scales diving from
  coastal shelves (`-26 m`) to immense abyssal openness (`-50 m` to `-280 m`), proving the builders
  did not hollow out Orelis—volcanic basalt accreted around crystalline struts far older than the
  planet itself.
- **Mood & palette (`ART_DIRECTION.md`):** Abyssal, immense, humbling. Ground `#48767E`, built mass
  `#2D4354`, pale sea-green bioluminescence `#B6C78E`, cold overhead cyan falloff `#CEE8ED` fading
  into `#0B182A` past `35 m`, with faint warm pale-citron luminance (`#DADC8D`) breathing upward
  from the deepest trench seam.
- **Entry links (`@A2`):**
  - _Primary dive entry:_ Open northern drop-off across `Z = -256` directly north of `submerged_ruins`
    Bench 2 (`X ∈ [-64, +32]`, `Y = -52 → -120 m`).
  - _Secondary shaft entry:_ Vertical flooded ballast shaft crossing `Z = -256` from `silent_city`
    (`X = -256`, `Y = -58 → -140 m`).
  - _Exit to `the_hollow`:_ Three-octave submerged harmonic airlock (`puz_expanse_abyssal_gate`,
    `[2, 3, 4]`) descending through the `Y = -320 m` trench floor seam (`[-112, -310, -432]`).
- **Three sub-locations & placement rules (`18` Chain 3 core discoveries):**
  1. **Upper Trench Drop-Off** (`X ∈ [-144, 64]`, `Z ∈ [-340, -264]`, `Y = -58..-110 m`): colossal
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
- **Region transition audio/UI (`@A6` `T-M5-A6-01`):** Deepen low-pass ocean floor bed with distant
  structural tension creaks and pure sub-harmonic swell; caption `"Deep water pressure hum."`;
  Journal header `Drowned Expanse`.

---

## 4. Region 5 — The Fracture (`the_fracture` · M5 #3, Layer D part 2 → C preview & Revelation 3)

- **Experiential purpose:** Delivers **Revelation 3 (`ins_rev3_living_sustain`)** and gives the
  first tangible Layer C preview (local gravity cancelling along crisp standing-wave nodes).
  Overturns Misconception 3 (_"the Fracture catastrophe killed the builders"_): zero gore, zero
  blast craters; when machines failed to hold phase, the builders calmly latched their alcoves,
  racked their tuning staves and walked down alive into the Hollow.
- **Mood & palette (`ART_DIRECTION.md`):** Stark, uncanny, delicately strained—peak unease without
  horror clichés. Iron-rust fractured rock `#95594C`, bruised stone `#432F37`, dry ochre growth
  `#C49763`, low amber-peach raking light `#FFBC82`.
- **Entry links (`@A2`):**
  - _Primary overland entry:_ High eastern ridge path crossing `X = +128` (`Z ∈ [-96, -32]`,
    `Y = +32..+48 m`) from Arrival Basin's eastern overlook rim.
  - _Exit to `the_hollow`:_ Quieted phase-damper stair (`puz_fracture_seam_descent`, `[0, 0, 0, 0]`
    zero mechanical forcing) descending through the deep seam at `[264, -308, -184]` (`Y = -320 m`).
- **Three sub-locations & placement rules (`18` Chain 4 core discoveries):**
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
- **Region transition audio/UI (`@A6` `T-M5-A6-01`):** Replace open coastal wind with eerie dry
  stillness broken every `12 s` by twin detuned tones cancelling into brief dead silence; caption
  `"Twin hums cancel to stillness."`; Journal header `The Fracture`.

---

## 5. Region 6 — The Hollow (`the_hollow` · M5/M6 climax, Layer C & Revelation 4 + Ending)

- **Experiential purpose:** Emotional and intellectual crescendo (**Revelation 4 —
  `ins_rev4_maintained_chord`**) plus the knowledge-free two-way physical ending decision (D-006,
  D-023): **Calibration Bridge (`1:2:3:4` — Harmonise)** vs **Release Conduit (`4:3:2:1` — Unbind)**.
- **Mood & palette (`ART_DIRECTION.md`):** Pure cathedral-scale awe lit serenely from within. Dark
  mineral inner shell `#4C4944`, deep charcoal framing mass `#25272F`, muted sage highlights
  `#899C68`, warm golden-citron central Anchor luminance `#DAD691`.
- **Entry links (`@A2`):** Reached symmetrically via `drowned_expanse` (`[-112, -320, -432]`) or
  `the_fracture` (`[264, -320, -184]`), both opening onto the concave Outer Shell Overlook ring so
  neither arrival order feels secondary.
- **Three sub-locations & placement rules (`16` Chain 5 core discoveries):**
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

## 6. M5 traversal mechanic specification (for `@A5` — `T-M5-A5-01`)

Per `TASK_BOARD.md` (`T-M5-A5-01`: _"One new traversal mechanic for M5 from A3's briefs, proposal if
contracts change"_), the primary M5 traversal mechanic is **Nodal Stasis Surfaces** (introduced in
`the_fracture`, reusable in `the_hollow`), backed by two simple zero-contract-change environmental
supports in `silent_city` and `drowned_expanse`:

1. **Primary new traversal mechanic — Nodal Stasis Planes (`the_fracture`, `puz_fracture_nodal_bridge`):**
   - **Physical rule:** Horizontal standing-wave node volumes (`thickness ~0.4 m`) where vertical
     gravity cancels (`g_y = 0`) and flat stone slabs float cleanly at fixed harmonic height steps.
   - **Player interaction:** Walking onto a hovering slab feels solid and grounded; rotating the
     physical alloy damping vanes (`puz_fracture_nodal_bridge`, `[4, 5]`) smoothly shifts the node
     elevation steps (`reducedMotion`: instant step transition) to align slabs into a continuous
     chasm crossing—openable minute one with zero insight checks (D-006).
   - **Visual & accessibility read:** Motionless glassy water sheets and resting `Still-Motes`
     outline each safe horizontal plane clearly even in monochrome or with `reducedMotion` active.
   - **Contract impact:** Can run purely inside `src/gameplay/` using existing kinematic colliders
     and `player:dive-changed`-style events; only needs a small additive proposal if `@A5`/`@A1`
     want a dedicated low-gravity volume hook on `PhysicsService`.
2. **Breathable Air-Bell Waystations (`drowned_expanse`, zero contract change):** Underwater
   pressurised rock domes where `WorldService.sampleWater()` returns `submerged: false`, naturally
   refilling breath at `-135 m` and `-215 m` via existing diving logic (`T-M2-A5-20`).
3. **Counterweight Ballast Lifts (`silent_city`, zero contract change):** Slow kinematic stone
   platforms riding vertical ballast shafts once `puz_city_counterweight_shaft` (`[2, 3, 4]`) is
   balanced, linking `silent_city` seamlessly down to `drowned_expanse`.
