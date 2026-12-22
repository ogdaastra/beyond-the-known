> ⚠️ **Spoilers.** Names discoveries, puzzles and the first revelation in Submerged Ruins.

# Submerged Ruins placement

---

## 1. The place

- **Bounds:** `min: [-128, -64, -256]`, `max: [128, 48, -128]`, sharing the `Z = -128` face with
  `arrival_basin`.
- **Crossing:** a continuous submerged channel crosses `Z = -128 m` along `X ∈ [-88, -32] m`
  (`Y ≈ -12 m` to `-20 m`), so the player swims from the Deep Seabed Resonator (`[-68, -20, -44]`)
  north onto Bench 1. The eastern shoreline stays dry (`X > -16 m`) and frames the coast.
- **Depth bands:**
  - **Bench 1 (Upper Flooded Terrace):** `Y = -12 m` around `[0, -12, -176]`.
  - **Bench 2 (Resonance Chamber Floor):** `Y = -26 m` around `[0, -26, -224]`.
  - **Abyssal cut (Overlook Drop):** `Y < -50 m` centred at `[-30, -52, -220]`.

---

## 2. Where the first chain sits

### Location 2 — Arrival Basin: Tidal Shelf, Coastal Aperture & Sea Shelf (`arrival_basin`)

| Discovery ID                 | Position `[X, Y, Z]` (m) | Radius (m) | Trigger     | Role                                                     |
| ---------------------------- | ------------------------ | ---------: | ----------- | -------------------------------------------------------- |
| `basin_radial_tide_pools`    | `[-20, 0.19, 12]`        |          6 | `proximity` | Shoreline vertical-vent pools                            |
| `basin_tide_glass_fronds`    | `[-16, -1.5, -8]`        |          4 | `scan`      | Shallow shelf rhythmic flora                             |
| `basin_chime_shell_echo`     | `[-4, 1.5, -24]`         |          5 | `listen`    | Harmless wildlife grazing shelf                          |
| `basin_uncorroded_alloy`     | `[-12, 1.25, -40]`       |          4 | `scan`      | Shoreline alloy seam                                     |
| `basin_coastal_glyphs`       | `[-22, 1.19, -52]`       |          3 | `read`      | Notched ratio plinth beside aperture                     |
| `basin_sealed_aperture`      | `[-26, 1.13, -56]`       |          4 | `interact`  | Three-pillar mechanism (`puz_basin_upper_conduit`)       |
| `basin_sunken_rib_arch`      | `[-46, -10, -14]`        |          6 | `scan`      | Focus-area underwater POI 5                              |
| `basin_submerged_vent_flute` | `[-50, -11.5, -22]`      |          6 | `listen`    | Underwater acoustic vent on POI 5                        |
| `basin_seabed_resonator`     | `[-68, -20, -44]`        |          7 | `scan`      | Focus-area deep POI 6 (leads north to `submerged_ruins`) |

### Location 3 — Submerged Ruins: Flooded Resonance Chamber (`submerged_ruins`, 7 discoveries)

| #   | Discovery ID                 | `[X, Y, Z]` (m)    | Radius (m) | Trigger    | Prop / architecture                                                                                                        |
| --- | ---------------------------- | ------------------ | ---------: | ---------- | -------------------------------------------------------------------------------------------------------------------------- |
| 1   | `ruins_submerged_ribs`       | `[0, -12, -176]`   |          7 | `scan`     | Colossal slate-grey stone ribs descending unbroken from Bench 1 into the deeper wall                                       |
| 2   | `ruins_acoustic_flutes`      | `[18, -13, -184]`  |          6 | `listen`   | Fluted stone wall apertures on Bench 1's eastern flank (with a dry reference aperture above `Y = +1 m` on the rim)         |
| 3   | `ruins_submerged_alloy_seam` | `[-16, -15, -192]` |          5 | `scan`     | Brushed matte alloy seam (`#B78962`) joining Bench 1 and Bench 2, completely free of silt or wear                          |
| 4   | `ruins_phase_drifters`       | `[0, -20, -206]`   |          8 | `scan`     | Pod of slow, hollow-spindle bioluminescent swimmers drifting above Bench 2 in 12 s pulse sync                              |
| 5   | `ruins_deep_signal_clarity`  | `[0, -26, -224]`   |          8 | `listen`   | Central floor resonance dish on Bench 2 (`prereq: basin_subterranean_hum`)                                                 |
| 6   | `ruins_liquid_wave_glyphs`   | `[14, -24, -218]`  |          5 | `read`     | Carved stone gallery tablet on Bench 2's eastern alcove depicting wave arcs expanding cleanly in water vs narrowing in air |
| 7   | `ruins_flooded_sluice_gate`  | `[-18, -26, -224]` |          5 | `interact` | Air-locked inner acoustic chamber and seawater intake sluice overlooking the `−52.74 m` cut (`puz_ruins_resonance_sluice`) |

---

## 3. Sightlines and the first revelation (`ins_rev1_downward_instrument`)

1. **Bench 1 arrival view (`[0, -12, -176]`):** Looking north-downward between three
   staggered buttress pairs, the player sees the giant stone ribs descending smoothly into
   teal-indigo depth, with light shafts from `Y = 0` grazing the upper ribs and a pod of three
   swimmers pulsing pale citron over Bench 2 below. Flanking passages `shelf-west`
   (`[-32, -12, -178]`, `lift: 4 m`) and `shelf-east` (`[24, -19, -198]`, `lift: 6 m`) stay clear of
   every discovery.
2. **Bench 2 revelation frame (`[-18, -26, -224]`):** Operating `puz_ruins_resonance_sluice` (valves on
   the east face at `X = -17.54`) retracts a panel straight into the sill, opening an unobstructed due-west view across the flat shelf
   lip (`X = -20`, `Y = -26.00 m`) straight down into the **`−52.74 m` abyssal cut
   (`[-30, -52.735, -224]`)**.
3. **What the player sees in that moment:**
   - Looking **due west (`−X`)** from the shelf lip (`X = -20`) into the `−52.74 m` cut: the stone
     ribs continue straight downward past the chamber floor into deeper bedrock (`+1.60 m` to
     `+12.41 m` ray clearance across `X ∈ [-20, -30]`), glowing faintly along unbroken alloy seams.
   - Swimming east over the low saddle (`[-8, -15.8, -224]`) into the **central Bench 2 transect
     (`[0, -26, -224]`)** and looking **up-south (`+Z`)**: unobstructed sightline (`+0.81 m` to
     `+1.60 m` clearance at every `2 m` sample) straight back up to Bench 1 (`[0, -12, -176]`) and
     the sunlit `Y = 0` surface.
   - **Audio & lighting mood:** Underwater low-pass hush clears into a single warm, resonant
     sub-harmonic chord; shafts of surface light meet deep citron conduit luminance.
   - **Journal payoff:** Connecting the basin arches/channels with the submerged ribs and deep
     clarity earns **`ins_rev1_downward_instrument`**, appending 5 recontextualisation annotations
     to earlier `arrival_basin` journal entries.
