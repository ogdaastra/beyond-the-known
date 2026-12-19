> ⚠️ **SPOILERS.** The intended reasoning paths through the mystery. Creative director: do not read.

# Mystery graph

**Status: v1 outline (M1, T-M1-A3-04).** Designed against [UNIVERSE_BIBLE.md](UNIVERSE_BIBLE.md)
(v2, reconciled with D-023) and [src/contracts/content.ts](../../src/contracts/content.ts). Agent 3
implements the first chain as JSON in `content/` in M3; the JSON is authoritative for what exists,
and this document explains the reasoning architecture.

---

## Vocabulary

- **Discovery**: a piece of neutral, sensory evidence the player observes and records
  (`content/discoveries`).
- **Pattern**: a recurring observable feature shared by several discoveries (`content/patterns`).
  Author-facing only: patterns are never shown as text; the player must notice them.
- **Insight**: understanding the player demonstrates by connecting discoveries in the journal or by
  solving a physical mechanism (`content/insights`).
- **Puzzle**: a physical mechanism in the world that responds to the correct action regardless of
  insights (`content/puzzles`, D-006).
- **Revelation**: a major insight that recontextualises earlier discoveries (`recontextualizes`
  annotations in `content/insights`).

---

## First mystery chain (M3/M4 vertical slice: 20 discoveries, 3 locations, 1 revelation)

The vertical slice spans **Arrival Basin** (`arrival_basin`) and **Submerged Ruins**
(`submerged_ruins`), taking the player from **Layer A** (measurable ground-level anomalies in the
first hour) to **Revelation 1 (Layer B, part 1)**: overturning the "flooded coastal settlement"
theory and reframing Arrival Basin as the dry upper collar of a downward-oriented, fluid-coupled
instrument.

### Chain overview

```
Location 1: Upper Rim & Arrival Ridge (7 discoveries, Layer A)
Location 2: Tidal Shelf & Coastal Aperture (6 discoveries, Layer A -> B bridge)
Location 3: Flooded Resonance Chamber (7 discoveries, Layer B)
      |
      +--> 5 shared patterns (3-5 discoveries each; zero lonely patterns)
      +--> 2 physical puzzles (openable minute one; zero insight gates)
      |
      v
  ins_hollow_world            (Layer A: hollow crust vs. ~1g gravity & radial tides)
  ins_harmonic_grammar        (Practical: whole-number ratios operate conduits)
  ins_built_for_water         (Layer B setup: lower chambers engineered for seawater)
      |
      v
  ins_rev1_downward_instrument  [REVELATION 1 — recontextualises 5 Arrival Basin discoveries]
```

### Locations and planned discoveries (20 total)

All discovery observations are written in neutral, sensory, present-tense British English (never
stating conclusions). Planned IDs follow `CANON_RULES.md` (`snake_case`, region-prefixed) and lock
when JSON lands in M3.

#### Location 1 — Arrival Basin: Upper Rim & Arrival Ridge (`arrival_basin`, 7 discoveries)

| Planned ID                 | Type         | Trigger     | Neutral observation summary (player sees/hears)                                                                              | Reveals patterns           | Tier |
| -------------------------- | ------------ | ----------- | ---------------------------------------------------------------------------------------------------------------------------- | -------------------------- | ---- |
| `basin_silent_craft`       | `artifact`   | `scan`      | Intact survey craft; drive inert without damage; nav log records course deflection toward a pure periodic signal below.      | `pat_radial_pulse_sync`    | 0    |
| `basin_compact_horizon`    | `phenomenon` | `proximity` | From the upper ridge, distant stone spires and a pale split highland sit unusually close; horizon curvature feels tight.     | `pat_hollow_mass_anomaly`  | 0    |
| `basin_split_blade_arches` | `structure`  | `scan`      | Leaning split-blade stone piers arranged in concentric arcs, spaced in clean whole-number intervals (1:2, 2:3) sloping down. | `pat_downward_orientation` | 0    |
| `basin_dry_channels`       | `structure`  | `scan`      | Stepped stone sluice channels cut directly down the slope toward the sea, smoothed by long water flow yet completely dry.    | `pat_downward_orientation` | 0    |
| `basin_subterranean_hum`   | `signal`     | `listen`    | Low, steady tone rising from beneath the basin floor; receiver detects a slow, repeating beat-frequency wobble.              | `pat_radial_pulse_sync`    | 0    |
| `basin_hollow_sounding`    | `phenomenon` | `scan`      | Downward acoustic scanner ping returns a clean reflection from an empty void kilometres wide beneath a thin basalt shell.    | `pat_hollow_mass_anomaly`  | 1    |
| `basin_gravity_reading`    | `phenomenon` | `scan`      | Local gravimeter reads a steady ~1g downward pull despite the shallow void detected directly underneath the crust.           | `pat_hollow_mass_anomaly`  | 1    |

#### Location 2 — Arrival Basin: Tidal Shelf & Coastal Aperture (`arrival_basin`, 6 discoveries)

| Planned ID                | Type         | Trigger     | Neutral observation summary (player sees/hears)                                                                                                               | Reveals patterns                                        | Tier |
| ------------------------- | ------------ | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- | ---- |
| `basin_radial_tide_pools` | `phenomenon` | `proximity` | Coastal pools rise and fall rhythmically without a moon; water wells straight up from vertical floor vents rather than washing laterally.                     | `pat_radial_pulse_sync`, `pat_hollow_mass_anomaly`      | 0    |
| `basin_tide_glass_fronds` | `organism`   | `scan`      | Translucent coastal stalks sway in lockstep with the rising pool pulse rather than surface wind; pale citron undersides open near humming joints.             | `pat_radial_pulse_sync`                                 | 0    |
| `basin_chime_shell_echo`  | `organism`   | `listen`    | Mineral-shelled grazers on the terrace emit a clear overtone when approached; the echo lingers longer above the northern floor than solid rock.               | `pat_hollow_mass_anomaly`                               | 0    |
| `basin_uncorroded_alloy`  | `artifact`   | `scan`      | Salt-worn basalt stone holds inlaid matte metallic lips that show zero pitting, rust or mineral wear despite ancient erosion around them.                     | `pat_selective_persistence`                             | 1    |
| `basin_coastal_glyphs`    | `symbol`     | `read`      | Notched bars and nested arcs carved beside the aperture depict 1:2 and 2:3 intervals with directional chevrons pointing straight down.                        | `pat_downward_orientation`                              | 1    |
| `basin_sealed_aperture`   | `structure`  | `interact`  | Three waist-high stone-and-alloy pillars flank a recessed hatch; toggling each shifts its pitch and notch alignment. _(Linked to `puz_basin_upper_conduit`.)_ | `pat_downward_orientation`, `pat_selective_persistence` | 0    |

#### Location 3 — Submerged Ruins: Flooded Resonance Chamber (`submerged_ruins`, 7 discoveries)

| Planned ID                   | Type        | Trigger    | Neutral observation summary (player sees/hears)                                                                                                                                             | Reveals patterns                                   | Tier |
| ---------------------------- | ----------- | ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------- | ---- |
| `ruins_submerged_ribs`       | `structure` | `scan`     | Massive suspended stone ribs descend unbroken from the coastal shelf straight into deep bedrock, bracing the seabed downward.                                                               | `pat_downward_orientation`                         | 1    |
| `ruins_acoustic_flutes`      | `structure` | `listen`   | Fluted wall apertures emit a pure, sustained harmonic note underwater; identical dry apertures above water produce only a muffled rasp.                                                     | `pat_liquid_coupling`                              | 1    |
| `ruins_submerged_alloy_seam` | `artifact`  | `scan`     | Underwater alloy joints are completely free of corrosion, silt buildup or flood breakage—unlike the worn stone beside them.                                                                 | `pat_selective_persistence`                        | 1    |
| `ruins_phase_drifters`       | `organism`  | `scan`     | Slow, hollow-spindle swimmers gather along active underwater conduits, pulsing pale citron light at the exact seabed tone interval.                                                         | `pat_radial_pulse_sync`, `pat_liquid_coupling`     | 1    |
| `ruins_deep_signal_clarity`  | `signal`    | `listen`   | Receiver readings of the subterranean hum grow sharply stronger and cleaner the deeper you dive below the surface. _(Prereq: `basin_subterranean_hum`.)_                                    | `pat_liquid_coupling`, `pat_radial_pulse_sync`     | 1    |
| `ruins_liquid_wave_glyphs`   | `symbol`    | `read`     | Carved diagrams show wave arcs expanding cleanly through wavy-line medium bands (water) from below, narrowing in open-air bands above.                                                      | `pat_liquid_coupling`, `pat_downward_orientation`  | 2    |
| `ruins_flooded_sluice_gate`  | `structure` | `interact` | A dry inner acoustic chamber sits silent behind a closed intake sluice; flooding the chamber couples the tone and unseals the abyssal overlook. _(Linked to `puz_ruins_resonance_sluice`.)_ | `pat_liquid_coupling`, `pat_selective_persistence` | 1    |

### Patterns (5 author-facing tags)

| Planned ID                  | Supporting count | Author description                                                                                           | Tier |
| --------------------------- | ---------------- | ------------------------------------------------------------------------------------------------------------ | ---- |
| `pat_downward_orientation`  | 5 discoveries    | Surface arches, channels, ratio-glyphs and submerged ribs all orient and load downward into bedrock.         | 1    |
| `pat_hollow_mass_anomaly`   | 5 discoveries    | Hollow sounding, ~1g gravity, tight horizon, radial wells and cavity echoes contradict solid-planet physics. | 1    |
| `pat_radial_pulse_sync`     | 6 discoveries    | Subterranean hum, radial tides, fronds, drifters, deep signal and craft deflection share one pulse.          | 1    |
| `pat_selective_persistence` | 4 discoveries    | Matte alloy joints resist all erosion and corrosion while surrounding stone wears down over eons.            | 1    |
| `pat_liquid_coupling`       | 5 discoveries    | Deep acoustics, flutes, drifters, wave glyphs and sluices operate cleanly only when submerged.               | 2    |

### Physical puzzles (2 vertical-slice mechanisms — D-006 compliant)

1. **`puz_basin_upper_conduit`** (`arrival_basin`, `spoilerTier: 0`)
   - **Mechanism:** Three physical tuning pillars flanking the coastal aperture (`basin_sealed_aperture`). Setting them to the 1:2:3 interval carved on `basin_coastal_glyphs` (and echoed by `basin_split_blade_arches`) unseals the direct descent shaft into Submerged Ruins.
   - **Knowledge-free rule:** Responds immediately in minute one to any player who inputs 1:2:3; never checks `ins_harmonic_grammar`.
   - **Explained by:** `ins_harmonic_grammar`.
2. **`puz_ruins_resonance_sluice`** (`submerged_ruins`, `spoilerTier: 1`)
   - **Mechanism:** An air-locked acoustic chamber whose resonant lock cannot ring in air. Opening the seawater intake sluice floods the chamber, coupling the seabed sub-harmonic through water and opening the inner chamber overlooking the Drowned Expanse drop-off.
   - **Knowledge-free rule:** Responds immediately to opening the sluice; never checks `ins_built_for_water`.
   - **Explained by:** `ins_built_for_water`.

### Reasoning paths (4 insights)

1. **`ins_hollow_world`** _(Layer A — `spoilerTier: 1`)_
   - **Statement:** _"Beneath this thin shell lies a vast hollow cavity, yet gravity and the radial tides behave as though something immense pulses below."_
   - **Supported by:** `basin_hollow_sounding`, `basin_gravity_reading`, `basin_radial_tide_pools`, `basin_compact_horizon`.
   - **Earned by:** Connection (`basin_hollow_sounding` + `basin_gravity_reading`) **or** Connection (`basin_hollow_sounding` + `basin_radial_tide_pools`).
   - **Wrong theory disproved:** "This is an ordinary rocky alien planet with normal tidal oceans."

2. **`ins_harmonic_grammar`** _(Practical — `spoilerTier: 1`)_
   - **Statement:** _"The notches and arches mark whole-number harmonic ratios; matching those intervals physically tunes the conduits."_
   - **Supported by:** `basin_split_blade_arches`, `basin_coastal_glyphs`, `basin_sealed_aperture`.
   - **Earned by:** Connection (`basin_split_blade_arches` + `basin_coastal_glyphs`) **or** Solution (`puz_basin_upper_conduit`).
   - **Wrong theory disproved:** "The carvings are decorative religious writing or language needing a translator."

3. **`ins_built_for_water`** _(Layer B setup — `spoilerTier: 2`)_
   - **Statement:** _"These lower halls were never drowned by a flood—they were built underwater from the start so seawater would conduct the deep tone."_
   - **Supported by:** `ruins_acoustic_flutes`, `ruins_deep_signal_clarity`, `ruins_liquid_wave_glyphs`, `ruins_submerged_alloy_seam`, `ruins_flooded_sluice_gate`.
   - **Earned by:** Connection (`ruins_acoustic_flutes` + `ruins_deep_signal_clarity`) **or** Connection (`ruins_acoustic_flutes` + `ruins_liquid_wave_glyphs`) **or** Solution (`puz_ruins_resonance_sluice`).
   - **Wrong theory disproved:** "Rising sea levels flooded a coastal alien town."

4. **`ins_rev1_downward_instrument`** _(**Revelation 1 — Layer B** — `spoilerTier: 2`)_
   - **Statement:** _"Nothing here was a coastal settlement. Arrival Basin is the dry upper rim of a single load-bearing instrument aimed straight down into the planet."_
   - **Supported by:** `basin_split_blade_arches`, `basin_dry_channels`, `basin_subterranean_hum`, `ruins_submerged_ribs`, `ruins_acoustic_flutes`, `ruins_deep_signal_clarity`, `ruins_liquid_wave_glyphs`.
   - **Earned by:** Connection (`basin_split_blade_arches` + `ruins_submerged_ribs` + `ruins_deep_signal_clarity`) **or** Connection (`basin_dry_channels` + `ruins_submerged_ribs` + `ruins_liquid_wave_glyphs`).
   - **Wrong theory disproved:** "An ancient coastal civilisation lived here and abandoned their ruined plazas when the sea rose."

### The first revelation (what changes & recontextualisations)

When `ins_rev1_downward_instrument` is earned, the journal appends amber recontextualisation
annotations to five earlier Arrival Basin discoveries—making the walk back up through Arrival
Basin feel like seeing the starting area for the first time:

| Recontextualised discovery | New annotation appended in journal                                                                                   |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `basin_split_blade_arches` | _"Not ceremonial plazas—these concentric piers are the dry upper tuning collar of a downward-aimed instrument."_     |
| `basin_dry_channels`       | _"Not storm drains or ruined aqueducts—calibration channels feeding seawater down into the acoustic chambers."_      |
| `basin_radial_tide_pools`  | _"The pools well upward from beneath because the entire coastal dish sits directly over a deep resonant conduit."_   |
| `basin_subterranean_hum`   | _"Not ambient geology—the instrument beneath the basin is still active and listening to a drifting pulse below."_    |
| `basin_uncorroded_alloy`   | _"The alloy joints stayed untouched because the basin's conduits still carry the same stabilising resonance below."_ |

### Content-graph validator pre-check (`tools/validators/content-graph.ts`)

When implemented as JSON in M3, this outline guarantees:

- **0 errors:** globally unique `snake_case` IDs; single prerequisite edge (`ruins_deep_signal_clarity` → `basin_subterranean_hum`) is acyclic and reachable; every insight has ≥ 1 reachable connection or puzzle-solution trigger.
- **0 warnings:** no `told-not-deduced` insights (zero `observation`-only insights); no `lonely-pattern` or `unused-pattern` warnings (all 5 patterns have 4–6 supporting discoveries); no `isolated-discovery` warnings (every discovery reveals ≥ 1 pattern and/or supports ≥ 1 insight).

---

## Later chains (M5+ outline per region — D-023 order: A → B → D → C)

| Region              | Layer                    | Target discoveries | Core insights & revelation                                                                                                                                                                                                       | Recontextualises                                                                                 |
| ------------------- | ------------------------ | ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| **Silent City**     | **B** (part 2)           | ~30–40             | Complete absence of dwellings; downward load diagrams on every spire; crust-thickening strata; distant star-drift tables. Bridges directly into **Revelation 2**.                                                                | Arrival Basin's distant skyline; confirms the builders never lived here as a civilian city.      |
| **Drowned Expanse** | **D** (part 1)           | ~30–40             | Deep abyssal tension pylons; core roots fused into accreted rock (age paradox); kilometers-wide void under ~1g gravity; warm light through sealed deep vents. Delivers **Revelation 2 (The braced shell)**.                      | Silent City spires as counterweights; Arrival Basin's hollow sounding and uncorroded alloy.      |
| **The Fracture**    | **D** (part 2 → C setup) | ~30–40             | Shattered mechanical crustal amplifier; hovering water along crisp nodal planes; calm post-Fracture phase echoes of an orderly downward procession. Delivers **Revelation 3 (The living sustain)**.                              | Silent City's immaculate emptiness; the steady subterranean hum heard since minute one.          |
| **The Hollow**      | **C** (climax)           | ~20–30             | Direct sight of the Anchor and folded Chorus; surface beat-frequency matched to Chorus drift; dual coupler ring (**Calibration Bridge** vs. **Release Conduit**). Delivers **Revelation 4 (The maintained chord & the choice)**. | Arrival Basin's opening gravity/tide anomalies, veiled starfield, and the player's silent craft. |
