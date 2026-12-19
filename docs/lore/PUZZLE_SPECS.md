> ⚠️ **SPOILERS.** This file specifies puzzle mechanisms, solutions and stable IDs across the game.
> Creative director: stop reading here unless you want puzzles spoiled.

# Puzzle specifications & ID coordination brief (`@A5`)

Agents-only brief for **T-M3-A3-02** (D-028). Coordinates permanent `PuzzleId` values, physical
interaction models, solved conditions, save-state shapes and feedback expectations for Agent 5's
content-driven puzzle framework (`T-M3-A5-02`) and second-region mechanisms (`T-M4-A5-02`).

Every puzzle obeys **D-005** (permanent lowercase `snake_case` IDs), **D-006 / AGENTS.md rule 8**
(mechanisms respond to the correct physical action from minute one; never call `hasInsight()`),
and **D-019** (no combat or failure states). All definitions use the existing
`puzzleDefinitionSchema` in `src/contracts/content.ts` with zero contract changes.

---

## 1. Chain 1 vertical-slice puzzles (M3 / M4 — `[CANON]`)

### 1.1 `puz_basin_upper_conduit` (`arrival_basin`, Tier 0 — live in JSON via T-M2-A3-21)

- **Content JSON:** `content/puzzles/arrival_basin.json`
- **Anchor:** `[-26, 1.13, -56]` (beside `basin_sealed_aperture` and `basin_coastal_glyphs`)
- **Controls:** 3 interactive pillars (`basin_control_1`, `basin_control_2`, `basin_control_3`),
  verb `use`, each cycling integers `1 → 2 → 3 → 4 → 1`.
- **Solved condition:** `[1, 2, 3]` (matching the 1:2:3 interval carved on `basin_coastal_glyphs`).
- **Save state (`puzzles` section):** `[number, number, number]` (already implemented in
  `src/gameplay/mechanism.ts`).
- **Feedback on solve:**
  - Physical: recessed floor hatch drops cleanly into its pocket; luminous lock bar illuminates
    (readable in monochrome).
  - Audio & caption: sustained triad chord + neutral caption (`Mechanism engaged.`).
  - Events: `puzzle:state-changed` (`'solved'`), `discovery.notifyPuzzleSolved('puz_basin_upper_conduit')`,
    `save:requested` (`'checkpoint'`).
- **Explained by (author-only, non-gating):** `ins_harmonic_grammar`.

### 1.2 `puz_ruins_resonance_sluice` (`submerged_ruins`, Tier 1 — staged when region JSON lands)

- **Planned content JSON:** `content/puzzles/submerged_ruins.json`
- **Anchor:** `[-18, -26, -224]` (Bench 2 western edge overlooking the `−52 m` off-axis abyssal
  cut, beside `ruins_flooded_sluice_gate`).
- **Physical layout:** An air-locked acoustic chamber behind a shuttered seawater intake sluice
  with **two** physical controls (`ruins_sluice_valve_outer`, `ruins_sluice_valve_inner`), verb
  `use`, each toggling `0` (closed) / `1` (open).
- **Solved condition:** `[1, 1]` (both outer intake and inner chamber sluice opened so seawater
  floods the dry chamber and couples the seabed sub-harmonic).
- **Save state (`puzzles` section):** `[0 | 1, 0 | 1]` (or boolean pair).
- **Feedback on solve:**
  - Physical: rushing water cue fills the inner chamber; western shutter slides aside to open the
    panoramic view down into the `−52 m` abyssal cut (`[-30, -52, -220]`) and upward along the
    submerged ribs.
  - Audio & caption: muffled rasp clears into a pure sustained deep harmonic chord + caption
    (`Chamber flooded; deep resonance coupled.`).
  - Events: `puzzle:state-changed` (`'solved'`),
    `discovery.notifyPuzzleSolved('puz_ruins_resonance_sluice')`, `save:requested` (`'checkpoint'`).
- **Explained by (author-only, non-gating):** `ins_built_for_water`.

---

## 2. Reserved planet-wide `PuzzleId` registry (M5 / M6 — `[PROVISIONAL]`)

Reserved so Agent 5's content-driven puzzle framework (`T-M3-A5-02`) can support reusable control
primitives (`cycler`, `valve_toggle`, `coupler_bank`) without future ID collisions:

| Puzzle ID                       | Region            | Primitive archetype                  | Controls & solution                | Explained by (non-gating)     | Tier |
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

## 3. Coordination notes for `@A5`

1. **Zero schema changes needed now:** Every puzzle above fits `puzzleDefinitionSchema` (`id`,
   `region`, `mechanism`, `explainedBy`, `spoilerTier`) cleanly.
2. **Save compatibility (D-007):** Keeping each puzzle's saved state keyed by `PuzzleId` inside
   the `puzzles` save section lets `T-M3-A5-02` migrate from `BasinMechanism` to a data-driven
   registry without breaking existing `arrival_basin` saves.
3. **Ending parity (D-023):** `puz_hollow_calibration_bridge` and `puz_hollow_release_conduit`
   are mutually exclusive once latched, both openable from minute one by physical alignment alone,
   and neither checks `hasInsight()`.
