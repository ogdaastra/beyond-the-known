> ⚠️ **Spoilers.** Puzzle mechanisms, solutions and stable IDs across the game.

# Puzzles

Every mechanism responds to the right physical action from the first minute, whatever the journal says.
None can be failed.

---

## 1. The first two regions (`[CANON]`)

### 1.1 `puz_basin_upper_conduit` (`arrival_basin`, Tier 0)

- **Anchor:** `[-26, 1.13, -56]` (beside `basin_sealed_aperture` and `basin_coastal_glyphs`)
- **Controls:** 3 interactive pillars (`basin_control_1`, `basin_control_2`, `basin_control_3`),
  verb `use`, each cycling integers `1 → 2 → 3 → 4 → 1`.
- **Solved condition:** `[1, 2, 3]` (matching the 1:2:3 interval carved on `basin_coastal_glyphs`).
- **Feedback on solve:**
  - Physical: recessed floor hatch drops cleanly into its pocket; luminous lock bar illuminates
    (readable in monochrome).
  - Audio & caption: sustained triad chord + neutral caption (`Mechanism engaged.`).
- **Explained by:** `ins_harmonic_grammar`.

### 1.2 `puz_ruins_resonance_sluice` (`submerged_ruins`, Tier 1)

- **Anchor:** `[-18, -26, -224]` (Bench 2 western edge overlooking the `−52 m` off-axis abyssal
  cut, beside `ruins_flooded_sluice_gate`).
- **Physical layout:** An air-locked acoustic chamber behind a shuttered seawater intake sluice
  with **two** physical controls (`ruins_sluice_valve_outer`, `ruins_sluice_valve_inner`), verb
  `use`, each toggling `0` (closed) / `1` (open).
- **Solved condition:** `[1, 1]` (both outer intake and inner chamber sluice opened so seawater
  floods the dry chamber and couples the seabed sub-harmonic).
- **Feedback on solve:**
  - Physical: rushing water cue fills the inner chamber; western shutter slides aside to open the
    panoramic view down into the `−52 m` abyssal cut (`[-30, -52, -220]`) and upward along the
    submerged ribs.
  - Audio & caption: muffled rasp clears into a pure sustained deep harmonic chord + caption
    (`Chamber flooded; deep resonance coupled.`).
- **Explained by:** `ins_built_for_water`.

---

## 2. Every puzzle (`[PROVISIONAL]` beyond the first two)

| Puzzle ID                       | Region            | Kind                                 | Controls & solution                | Explained by                  | Tier |
| ------------------------------- | ----------------- | ------------------------------------ | ---------------------------------- | ----------------------------- | ---: |
| `puz_basin_upper_conduit`       | `arrival_basin`   | `cycler` (3 × `1..4`)                | `[1, 2, 3]`                        | `ins_harmonic_grammar`        |    0 |
| `puz_ruins_resonance_sluice`    | `submerged_ruins` | `valve_toggle` (2 × `0..1`)          | `[1, 1]`                           | `ins_built_for_water`         |    1 |
| `puz_city_counterweight_shaft`  | `silent_city`     | `cycler` (3 × `1..4`)                | `[2, 3, 4]`                        | `ins_city_structural_harness` |    1 |
| `puz_city_observatory_shutter`  | `silent_city`     | `cycler` (2 × `1..4`)                | `[2, 2]` (meridian alignment)      | `ins_external_constant_drift` |    2 |
| `puz_expanse_pressure_bell`     | `drowned_expanse` | `cycler` (2 × `1..4`)                | `[3, 4]`                           | `ins_abyssal_tension_anchors` |    2 |
| `puz_expanse_abyssal_gate`      | `drowned_expanse` | `cycler` (3 × `1..4`)                | `[2, 3, 4]` (fluid octave lock)    | `ins_older_than_the_rock`     |    2 |
| `puz_fracture_nodal_bridge`     | `the_fracture`    | `cycler` (2 × `1..5`)                | `[4, 5]`                           | `ins_standing_wave_nodes`     |    2 |
| `puz_fracture_seam_descent`     | `the_fracture`    | `valve_toggle` (4 × `0..1`)          | `[0, 0, 0, 0]` (zero forcing)      | `ins_mechanical_limit`        |    3 |
| `puz_hollow_calibration_bridge` | `the_hollow`      | `coupler_bank` (4 × `1..4` + latch)  | `[1, 2, 3, 4]` + latch (Ending A)  | `ins_rev4_maintained_chord`   |    3 |
| `puz_hollow_release_conduit`    | `the_hollow`      | `coupler_bank` (4 × `1..4` + sluice) | `[4, 3, 2, 1]` + sluice (Ending B) | `ins_rev4_maintained_chord`   |    3 |

---

The two endings, `puz_hollow_calibration_bridge` and `puz_hollow_release_conduit`, exclude each other
once latched. Both can be opened by physical alignment alone.
