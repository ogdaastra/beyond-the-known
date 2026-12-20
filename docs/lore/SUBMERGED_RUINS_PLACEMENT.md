> ⚠️ **SPOILERS.** This file names discoveries, puzzles and the first revelation in Submerged
> Ruins. Creative director: stop reading here unless you want the second region spoiled.

# Submerged Ruins boundary confirmation & Chain 1 placement brief

Agents-only brief covering **T-M3-A3-01** (confirming `@A2`'s #96 shelf study boundary) and
**T-M3-A3-04** (placement data for Chain 1's second and third locations, labelled per D-028), plus
spatial staging for the M4 First Revelation moment (`ins_rev1_downward_instrument`).

_Status: v1 (M3/M4 prep). Grounded in `tools/world-editor/blockout/shelf.ts` (#96),
`docs/design/world/SHELF.md`, `docs/lore/FOCUS_AREA_BRIEF.md` and `docs/lore/MYSTERY_GRAPH.md`._

---

## 1. Candidate boundary confirmation for `@A2` (`T-M3-A3-01`)

**Confirmed.** Agent 2's offline shelf study (`tools/world-editor/blockout/shelf.ts`, tiles `(-1, -2)`
and `(0, -2)`) is approved as the canonical terrain envelope for **`submerged_ruins`**:

- **Region ID:** `submerged_ruins` (display name: `Submerged Ruins`, biome: `submerged_ruins`).
- **Confirmed bounds:** `min: [-128, -64, -256]`, `max: [128, 48, -128]`.
- **Reciprocal adjacency:** `arrival_basin.adjacent` adds `"submerged_ruins"`;
  `submerged_ruins.adjacent` lists `["arrival_basin"]`. Keep Arrival Basin's world origin and spawn
  `[16, 8, 80]` fixed.
- **Seam continuity note (D-032 sea integration):** The #96 study keeps a dry perimeter at
  `Z = -130 m` (`at(0, -130) > 0`). When `T-M2-A2-21` opens the western/northern Arrival Basin sea
  and `T-M3-A2-04` activates `submerged_ruins`, carve a **continuous submerged channel** across
  `Z = -128 m` along `X ∈ [-88, -32] m` (`Y ≈ -12 m` to `-20 m`) so the player can swim seamlessly
  from Arrival Basin POI 6 (`Deep Seabed Resonator`, `[-68, -20, -44]`) north onto Bench 1 without
  hitting a dry wall, while keeping the eastern shoreline dry (`X > -16 m`) for coastal framing.
- **Depth bands confirmed from #96 (`shelf.test.ts`):**
  - **Bench 1 (Upper Flooded Terrace):** `Y = -12 m` around `[0, -12, -176]`.
  - **Bench 2 (Resonance Chamber Floor):** `Y = -26 m` around `[0, -26, -224]`.
  - **Off-Axis Abyssal Cut (Overlook Drop):** `Y < -50 m` centred at `[-30, -52, -220]`.

---

## 2. Chain 1 Location 2 & Location 3 placement tables (`T-M3-A3-04`)

### Location 2 — Arrival Basin: Tidal Shelf, Coastal Aperture & Sea Shelf (`arrival_basin`)

All dry/shore entries remain anchored to `BASIN_PLACEMENT.md` / `FOCUS_AREA_BRIEF.md` (existing
IDs unchanged per D-005):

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

Coordinates are sampled directly onto the #96 shelf benches (`X ∈ [-128, 128]`, `Z ∈ [-256, -128]`):

| #   | Discovery ID                 | Shelf `[X, Y, Z]` (m) | Radius (m) | Trigger    | Physical prop / architecture (`@A2` / `@A4`)                                                                               | Gameplay hook (`@A5`)                                                                              |
| --- | ---------------------------- | --------------------- | ---------: | ---------- | -------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| 1   | `ruins_submerged_ribs`       | `[0, -12, -176]`      |          7 | `scan`     | Colossal slate-grey stone ribs descending unbroken from Bench 1 into the deeper wall                                       | `ScannerSystem` target on Bench 1 approach                                                         |
| 2   | `ruins_acoustic_flutes`      | `[18, -13, -184]`     |          6 | `listen`   | Fluted stone wall apertures on Bench 1's eastern flank (with a dry reference aperture above `Y = +1 m` on the rim)         | `InteractionSystem` (`listen`) + pure underwater harmonic cue                                      |
| 3   | `ruins_submerged_alloy_seam` | `[-16, -15, -192]`    |          5 | `scan`     | Brushed matte alloy seam (`#B78962`) joining Bench 1 and Bench 2, completely free of silt or wear                          | `ScannerSystem` target on descent slope                                                            |
| 4   | `ruins_phase_drifters`       | `[0, -20, -206]`      |          8 | `scan`     | Pod of slow, hollow-spindle bioluminescent swimmers drifting above Bench 2 in 12 s pulse sync                              | Non-combat underwater wildlife (`ScannerSystem`)                                                   |
| 5   | `ruins_deep_signal_clarity`  | `[0, -26, -224]`      |          8 | `listen`   | Central floor resonance dish on Bench 2 (`prereq: basin_subterranean_hum`)                                                 | Primary `submerged_ruins` `SignalReceiver` anchor (`2.0×` submerged clarity)                       |
| 6   | `ruins_liquid_wave_glyphs`   | `[14, -24, -218]`     |          5 | `read`     | Carved stone gallery tablet on Bench 2's eastern alcove depicting wave arcs expanding cleanly in water vs narrowing in air | `InteractionSystem` (`read`)                                                                       |
| 7   | `ruins_flooded_sluice_gate`  | `[-18, -26, -224]`    |          5 | `interact` | Air-locked inner acoustic chamber and seawater intake sluice overlooking the `−52.74 m` cut (`puz_ruins_resonance_sluice`) | Knowledge-free physical sluice (`#230`); flooding couples the chord and opens the abyssal overlook |

---

## 3. Sightlines & M4 First Revelation staging (`ins_rev1_downward_instrument`, verified on `#216`/`#220`)

Checked directly against `public/streamed/shelf-w.bin` and `public/streamed/shelf-e.bin` (`T-M4-A3-04`):

1. **Bench 1 arrival view (`[0, -12, -176]`):** Looking north-downward between `#216`'s three
   staggered buttress pairs, the player sees the giant stone ribs descending smoothly into
   teal-indigo depth, with light shafts from `Y = 0` grazing the upper ribs and the 3-member
   `FieldPod` (`#232`) pulsing pale citron over Bench 2 below. Flanking passages `shelf-west`
   (`[-32, -12, -178]`, `lift: 4 m`) and `shelf-east` (`[24, -19, -198]`, `lift: 6 m`) stay clear of
   all core placements.
2. **Bench 2 revelation frame (`[-18, -26, -224]`):** Operating `puz_ruins_resonance_sluice`
   (`ShelfControl`, `#230`, valves on the east face at `X = -17.54`) retracts `shelf-panel`
   (`-3.16 m`) straight into the sill, opening an unobstructed due-west view across the flat shelf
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
     sub-harmonic chord (`@A6`); shafts of surface light meet deep citron conduit luminance
     (`@A1` / `@A4`).
   - **Journal payoff:** Connecting the basin arches/channels with the submerged ribs and deep
     clarity earns **`ins_rev1_downward_instrument`**, appending 5 recontextualisation annotations
     to earlier `arrival_basin` journal entries (Pillar 3).

---

## 4. Live JSON status (merged on `main`)

All Chain 1 second-region JSON files and gameplay hooks are live on `main`:

- `content/discoveries/submerged_ruins.json` (`7` core discoveries, grounded `< 0.001 m` on `#216`/`#220`)
- `content/puzzles/submerged_ruins.json` (`puz_ruins_resonance_sluice`, wired by `#230`)
- `content/insights/submerged_ruins.json` (`ins_built_for_water`) and
  `content/insights/chain1_revelation.json` (`ins_rev1_downward_instrument`, 5 annotations)
- `content/structures/submerged_ruins.json` (`4` grounded structures) and
  `content/creatures/ruins_phase_drifter.json` (wired by `#232`)
