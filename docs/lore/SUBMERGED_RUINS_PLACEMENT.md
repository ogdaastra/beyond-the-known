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

| #   | Discovery ID                 | Shelf `[X, Y, Z]` (m) | Radius (m) | Trigger    | Physical prop / architecture (`@A2` / `@A4`)                                                                               | Gameplay hook (`@A5`)                                                                                    |
| --- | ---------------------------- | --------------------- | ---------: | ---------- | -------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| 1   | `ruins_submerged_ribs`       | `[0, -12, -176]`      |          7 | `scan`     | Colossal slate-grey stone ribs descending unbroken from Bench 1 into the deeper wall                                       | `ScannerSystem` target on Bench 1 approach                                                               |
| 2   | `ruins_acoustic_flutes`      | `[18, -13, -184]`     |          6 | `listen`   | Fluted stone wall apertures on Bench 1's eastern flank (with a dry reference aperture above `Y = +1 m` on the rim)         | `InteractionSystem` (`listen`) + pure underwater harmonic cue                                            |
| 3   | `ruins_submerged_alloy_seam` | `[-16, -15, -192]`    |          5 | `scan`     | Brushed matte alloy seam (`#B78962`) joining Bench 1 and Bench 2, completely free of silt or wear                          | `ScannerSystem` target on descent slope                                                                  |
| 4   | `ruins_phase_drifters`       | `[0, -20, -206]`      |          8 | `scan`     | Pod of slow, hollow-spindle bioluminescent swimmers drifting above Bench 2 in 12 s pulse sync                              | Non-combat underwater wildlife (`ScannerSystem`)                                                         |
| 5   | `ruins_deep_signal_clarity`  | `[0, -26, -224]`      |          8 | `listen`   | Central floor resonance dish on Bench 2 (`prereq: basin_subterranean_hum`)                                                 | Primary `submerged_ruins` `SignalReceiver` anchor (`2.0×` submerged clarity)                             |
| 6   | `ruins_liquid_wave_glyphs`   | `[14, -24, -218]`     |          4 | `read`     | Carved stone gallery tablet on Bench 2's eastern alcove depicting wave arcs expanding cleanly in water vs narrowing in air | `InteractionSystem` (`read`)                                                                             |
| 7   | `ruins_flooded_sluice_gate`  | `[-18, -26, -224]`    |          5 | `interact` | Air-locked inner acoustic chamber and seawater intake sluice overlooking the `−52 m` cut (`puz_ruins_resonance_sluice`)    | Knowledge-free physical sluice (`T-M4-A5-02`); flooding couples the chord and opens the abyssal overlook |

---

## 3. Sightlines & M4 First Revelation staging (`ins_rev1_downward_instrument`)

For `@A1` (`T-M4-A1-01`), `@A2` (`T-M4-A2-02`, `T-M4-A2-03`), `@A4` (`T-M4-A4-02`, `T-M4-A4-04`),
`@A5` (`T-M4-A5-01`, `T-M4-A5-02`) and `@A6` (`T-M4-A6-02`):

1. **Bench 1 arrival view (`[0, -12, -176]`):** Looking north-downward, the player sees the giant
   stone ribs descending smoothly into teal-indigo depth, with light shafts from `Y = 0` grazing
   the upper ribs and pale citron phase-drifters hovering over Bench 2 below.
2. **Bench 2 revelation frame (`[-18, -26, -224]`):** Operating `puz_ruins_resonance_sluice` floods
   the dry acoustic chamber, locks the deep harmonic chord, and slides open the western shutter
   overlooking the **`−52 m` off-axis abyssal cut (`[-30, -52, -220]`)**.
3. **What the player sees in that moment:**
   - Looking **down** into the `−52 m` cut: the stone ribs continue straight downward past the
     chamber floor into deeper bedrock, glowing faintly along unbroken alloy seams.
   - Looking **up-south** back toward Arrival Basin: the exact same rib geometry rises unbroken
     toward the sunlit coastal shelf.
   - **Audio & lighting mood:** Underwater low-pass hush clears into a single warm, resonant
     sub-harmonic chord (`@A6`); shafts of surface light meet deep citron conduit luminance
     (`@A1` / `@A4`).
   - **Journal payoff:** Connecting the basin arches/channels with the submerged ribs and deep
     clarity earns **`ins_rev1_downward_instrument`**, appending 5 recontextualisation annotations
     to earlier `arrival_basin` journal entries (Pillar 3).

---

## 4. Next step once `content/regions/submerged_ruins.json` lands

As soon as `@A2` merges `content/regions/submerged_ruins.json` (`T-M3-A2-04` / `T-M4-A2-02`),
Agent 3 will immediately land the matching `submerged_ruins` JSON files (`T-M3-A3-03`,
`T-M4-A3-01`, `T-M4-A3-02`):

- `content/discoveries/submerged_ruins.json` (7 discoveries above)
- `content/puzzles/submerged_ruins.json` (`puz_ruins_resonance_sluice`)
- `content/insights/chain1_revelation.json` (`ins_built_for_water` and `ins_rev1_downward_instrument`
  with its 5 Arrival Basin recontextualisation annotations)
- `content/structures/submerged_ruins.json` and `content/creatures/ruins_phase_drifter.json`
