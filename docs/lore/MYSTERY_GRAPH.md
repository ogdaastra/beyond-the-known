> ⚠️ **SPOILERS.** The intended reasoning paths through the mystery. Creative director: do not read.

# Mystery graph

**Status: v2 — Complete Planet-Wide Graph (M2, T-M2-A3-05, reconciled with D-023 and completed under
D-025).** Designed against [UNIVERSE_BIBLE.md](UNIVERSE_BIBLE.md) (v3) and
[src/contracts/content.ts](../../src/contracts/content.ts). Per D-025, every layer (`A → B → D → C`),
every region's discovery chain, all four major revelations, optional cross-region mysteries, all
cross-region `recontextualizes` annotations, and the two-way physical ending decision are specified
here. Content JSON in `content/` stays staged region by region so the M4 vertical-slice gate can
revise `[PROVISIONAL]` expansion specifics before M5 authoring.

---

## Vocabulary

- **Discovery**: a piece of neutral, sensory evidence the player observes and records
  (`content/discoveries`). Present-tense British English; describes only what is perceived, never
  what it means.
- **Pattern**: a recurring observable feature shared by several discoveries (`content/patterns`).
  Author-facing only: patterns are never shown as text; the player must notice them.
- **Insight**: understanding the player demonstrates by connecting discoveries in the journal or by
  solving a physical mechanism (`content/insights`).
- **Puzzle**: a physical mechanism in the world that responds to the correct action from minute one
  regardless of insights (`content/puzzles`, D-006 / AGENTS.md rule 8).
- **Revelation**: a major insight whose `recontextualizes` annotations rewrite the meaning of
  earlier journal entries across one or more previous regions.

---

## Planet-wide structural summary (D-023 depth order: A → B → D → C)

| Chain | Region(s)                           | Layer             | Sub-locations | Core discoveries | Puzzles | Core insights (+ Revelation)                    | Canon status                           |
| ----- | ----------------------------------- | ----------------- | ------------: | ---------------: | ------: | ----------------------------------------------- | -------------------------------------- |
| 1     | `arrival_basin` + `submerged_ruins` | **A → B (pt 1)**  |             3 |               20 |       2 | 4 (`ins_rev1_downward_instrument`)              | `[CANON]` spine (M3/M4 vertical slice) |
| 2     | `silent_city`                       | **B (pt 2)**      |             3 |               18 |       2 | 4 (bridges Layer B to Layer D)                  | `[PROVISIONAL]` (M5, post-M4 gate)     |
| 3     | `drowned_expanse`                   | **D (pt 1)**      |             3 |               18 |       2 | 4 (`ins_rev2_braced_shell`)                     | `[PROVISIONAL]` (M5, post-M4 gate)     |
| 4     | `the_fracture`                      | **D (pt 2) → C**  |             3 |               18 |       2 | 4 (`ins_rev3_living_sustain`)                   | `[PROVISIONAL]` (M5, post-M4 gate)     |
| 5     | `the_hollow`                        | **C (climax)**    |             3 |               16 |       2 | 4 (`ins_rev4_maintained_chord` + 2-way ending)  | `[PROVISIONAL]` (M5/M6, post-M4 gate)  |
| Opt.  | Cross-region synthesis              | **A / B / D / C** |             — |   _(uses above)_ |       0 | 3 optional synthesis insights                   | `[PROVISIONAL]` (M6)                   |
| **Σ** | **6 regions**                       | **All 4 layers**  |        **15** |           **90** |  **10** | **23 insights (4 revelations, 30 annotations)** | **12 patterns, 0 validator warnings**  |

_M6 density note:_ `[PROVISIONAL]` The 90 discoveries below define every load-bearing reasoning node
across all six regions. During M6 (`150–250` target, quality over quota), regional environmental
discoveries attach to these 12 patterns and 23 insights without altering the core deduction spine.

---

## Master pattern table (12 author-facing patterns)

Every pattern is revealed by 7 to 21 discoveries across the full graph (4 to 6 inside Chain 1
alone), guaranteeing zero `unused-pattern` or `lonely-pattern` warnings at every milestone stage.

| Pattern ID                     | Chain 1 count | Full-game count | Author description                                                                                                   | Tier | Canon           |
| ------------------------------ | ------------: | --------------: | -------------------------------------------------------------------------------------------------------------------- | ---: | --------------- |
| `pat_downward_orientation`     |             5 |              13 | Surface arches, channels, ratio-glyphs, submerged ribs, city spires and abyssal pylons all load downward into crust. |    1 | `[CANON]`       |
| `pat_hollow_mass_anomaly`      |             5 |              15 | Hollow sounding, ~1g gravity, tight horizon, radial wells, cavity echoes and thin trench bed contradict solid mass.  |    1 | `[CANON]`       |
| `pat_radial_pulse_sync`        |             6 |              21 | Subterranean hum, radial tides, coastal flora/fauna, deep signals, craft deflection and Hollow chord share one wave. |    1 | `[CANON]`       |
| `pat_selective_persistence`    |             4 |              12 | Matte resonant alloy joints resist all corrosion, erosion and silt while adjacent basalt weathers over eons.         |    1 | `[CANON]`       |
| `pat_liquid_coupling`          |             5 |              11 | Deep acoustics, wall flutes, drifters, wave glyphs, sluices and trench gates transmit cleanly only underwater.       |    2 | `[CANON]`       |
| `pat_absence_of_dwellings`     |             0 |               7 | Across monumental plazas, archives and minimal steward alcoves, zero dwellings, kitchens, markets or graves exist.   |    2 | `[PROVISIONAL]` |
| `pat_crust_bracing_strata`     |             0 |              10 | Multi-era masonry blankets, counterweight spires and tension pylons show ages spent thickening a thin shell.         |    2 | `[PROVISIONAL]` |
| `pat_pre_accretion_age`        |             0 |               8 | Stratigraphic cores and abyssal root vaults prove volcanic rock condensed around an older core lattice.              |    2 | `[PROVISIONAL]` |
| `pat_distant_star_drift`       |             0 |              11 | Celestial ratio-tables, veiled starlight refraction and beacon arrays contrast drifting stars with Orelis's lock.    |    2 | `[PROVISIONAL]` |
| `pat_nodal_phase_interference` |             0 |              13 | Shattered boosters, suspended water sheets, hovering stone and still-motes map standing-wave nodal interference.     |    2 | `[PROVISIONAL]` |
| `pat_orderly_descent_trace`    |             0 |              13 | Calmly closed vaults, stowed tools, downward temporal echoes and Chorus filaments trace an unhurried descent.        |    3 | `[PROVISIONAL]` |
| `pat_dual_coupler_symmetry`    |             0 |              12 | Paired constructive-lock (`1:2:3:4`) and counter-phase release diagrams culminate on the Hollow's central ring.      |    3 | `[PROVISIONAL]` |

---

## Chain 1: Arrival Basin & Submerged Ruins (M3/M4 vertical slice — 20 discoveries, `[CANON]`)

Spans **Arrival Basin** (`arrival_basin`) and **Submerged Ruins** (`submerged_ruins`), taking the
player from **Layer A** (first-hour ground-level physics anomalies) to **Revelation 1 (Layer B,
part 1)**: overturning the "flooded coastal settlement" theory and reframing Arrival Basin as the
dry upper collar of a downward-oriented, fluid-coupled instrument.

### Chain 1 flow

```
Location 1: Upper Rim & Arrival Ridge (7 discoveries, Layer A)
Location 2: Tidal Shelf & Coastal Aperture (6 discoveries, Layer A -> B bridge)
Location 3: Flooded Resonance Chamber (7 discoveries, Layer B)
      |
      +--> 5 shared patterns (4-6 discoveries each; zero lonely patterns)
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

#### Location 1 — Arrival Basin: Upper Rim & Arrival Ridge (`arrival_basin`, 7 discoveries)

| Planned ID                 | Type         | Trigger     | Neutral observation summary (player sees/hears)                                                                              | Reveals patterns           | Tier |
| -------------------------- | ------------ | ----------- | ---------------------------------------------------------------------------------------------------------------------------- | -------------------------- | ---: |
| `basin_silent_craft`       | `artifact`   | `scan`      | Intact survey craft; drive inert without damage; nav log records course deflection toward a pure periodic signal below.      | `pat_radial_pulse_sync`    |    0 |
| `basin_compact_horizon`    | `phenomenon` | `proximity` | From the upper ridge, distant stone spires and a pale split highland sit unusually close; horizon curvature feels tight.     | `pat_hollow_mass_anomaly`  |    0 |
| `basin_split_blade_arches` | `structure`  | `scan`      | Leaning split-blade stone piers arranged in concentric arcs, spaced in clean whole-number intervals (1:2, 2:3) sloping down. | `pat_downward_orientation` |    0 |
| `basin_dry_channels`       | `structure`  | `scan`      | Stepped stone sluice channels cut directly down the slope toward the sea, smoothed by long water flow yet completely dry.    | `pat_downward_orientation` |    0 |
| `basin_subterranean_hum`   | `signal`     | `listen`    | Low, steady tone rising from beneath the basin floor; receiver detects a slow, repeating beat-frequency wobble.              | `pat_radial_pulse_sync`    |    0 |
| `basin_hollow_sounding`    | `phenomenon` | `scan`      | Downward acoustic scanner ping returns a clean reflection from an empty void kilometres wide beneath a thin basalt shell.    | `pat_hollow_mass_anomaly`  |    1 |
| `basin_gravity_reading`    | `phenomenon` | `scan`      | Local gravimeter reads a steady ~1g downward pull despite the shallow void detected directly underneath the crust.           | `pat_hollow_mass_anomaly`  |    1 |

#### Location 2 — Arrival Basin: Tidal Shelf & Coastal Aperture (`arrival_basin`, 6 discoveries)

| Planned ID                | Type         | Trigger     | Neutral observation summary (player sees/hears)                                                                                                               | Reveals patterns                                        | Tier |
| ------------------------- | ------------ | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- | ---: |
| `basin_radial_tide_pools` | `phenomenon` | `proximity` | Coastal pools rise and fall rhythmically without a moon; water wells straight up from vertical floor vents rather than washing laterally.                     | `pat_radial_pulse_sync`, `pat_hollow_mass_anomaly`      |    0 |
| `basin_tide_glass_fronds` | `organism`   | `scan`      | Translucent coastal stalks sway in lockstep with the rising pool pulse rather than surface wind; pale citron undersides open near humming joints.             | `pat_radial_pulse_sync`                                 |    0 |
| `basin_chime_shell_echo`  | `organism`   | `listen`    | Mineral-shelled grazers on the terrace emit a clear overtone when approached; the echo lingers longer above the northern floor than solid rock.               | `pat_hollow_mass_anomaly`                               |    0 |
| `basin_uncorroded_alloy`  | `artifact`   | `scan`      | Salt-worn basalt stone holds inlaid matte metallic lips that show zero pitting, rust or mineral wear despite ancient erosion around them.                     | `pat_selective_persistence`                             |    1 |
| `basin_coastal_glyphs`    | `symbol`     | `read`      | Notched bars and nested arcs carved beside the aperture depict 1:2 and 2:3 intervals with directional chevrons pointing straight down.                        | `pat_downward_orientation`                              |    1 |
| `basin_sealed_aperture`   | `structure`  | `interact`  | Three waist-high stone-and-alloy pillars flank a recessed hatch; toggling each shifts its pitch and notch alignment. _(Linked to `puz_basin_upper_conduit`.)_ | `pat_downward_orientation`, `pat_selective_persistence` |    0 |

#### Location 3 — Submerged Ruins: Flooded Resonance Chamber (`submerged_ruins`, 7 discoveries)

| Planned ID                   | Type        | Trigger    | Neutral observation summary (player sees/hears)                                                                                                                                             | Reveals patterns                                   | Tier |
| ---------------------------- | ----------- | ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------- | ---: |
| `ruins_submerged_ribs`       | `structure` | `scan`     | Massive suspended stone ribs descend unbroken from the coastal shelf straight into deep bedrock, bracing the seabed downward.                                                               | `pat_downward_orientation`                         |    1 |
| `ruins_acoustic_flutes`      | `structure` | `listen`   | Fluted wall apertures emit a pure, sustained harmonic note underwater; identical dry apertures above water produce only a muffled rasp.                                                     | `pat_liquid_coupling`                              |    1 |
| `ruins_submerged_alloy_seam` | `artifact`  | `scan`     | Underwater alloy joints are completely free of corrosion, silt buildup or flood breakage—unlike the worn stone beside them.                                                                 | `pat_selective_persistence`                        |    1 |
| `ruins_phase_drifters`       | `organism`  | `scan`     | Slow, hollow-spindle swimmers gather along active underwater conduits, pulsing pale citron light at the exact seabed tone interval.                                                         | `pat_radial_pulse_sync`, `pat_liquid_coupling`     |    1 |
| `ruins_deep_signal_clarity`  | `signal`    | `listen`   | Receiver readings of the subterranean hum grow sharply stronger and cleaner the deeper you dive below the surface. _(Prereq: `basin_subterranean_hum`.)_                                    | `pat_liquid_coupling`, `pat_radial_pulse_sync`     |    1 |
| `ruins_liquid_wave_glyphs`   | `symbol`    | `read`     | Carved diagrams show wave arcs expanding cleanly through wavy-line medium bands (water) from below, narrowing in open-air bands above.                                                      | `pat_liquid_coupling`, `pat_downward_orientation`  |    2 |
| `ruins_flooded_sluice_gate`  | `structure` | `interact` | A dry inner acoustic chamber sits silent behind a closed intake sluice; flooding the chamber couples the tone and unseals the abyssal overlook. _(Linked to `puz_ruins_resonance_sluice`.)_ | `pat_liquid_coupling`, `pat_selective_persistence` |    1 |

#### Chain 1 puzzles & insights

- **Puzzles:**
  - `puz_basin_upper_conduit` (`arrival_basin`, Tier 0): Three tuning pillars beside `basin_sealed_aperture`; setting `1:2:3` unseals the direct descent shaft into `submerged_ruins`. Openable minute one; explained by `ins_harmonic_grammar`.
  - `puz_ruins_resonance_sluice` (`submerged_ruins`, Tier 1): Seawater intake sluice on `ruins_flooded_sluice_gate`; flooding the air-locked chamber couples the seabed sub-harmonic and opens the abyssal overlook. Openable minute one; explained by `ins_built_for_water`.
- **Insights:**
  1. `ins_hollow_world` (Tier 1): _"Beneath this thin shell lies a vast hollow cavity, yet gravity and the radial tides behave as though something immense pulses below."_
     - `supportedBy`: `basin_hollow_sounding`, `basin_gravity_reading`, `basin_radial_tide_pools`, `basin_compact_horizon`.
     - `earnedBy`: Connection (`basin_hollow_sounding` + `basin_gravity_reading`) OR Connection (`basin_hollow_sounding` + `basin_radial_tide_pools`).
  2. `ins_harmonic_grammar` (Tier 1): _"The notches and arches mark whole-number harmonic ratios; matching those intervals physically tunes the conduits."_
     - `supportedBy`: `basin_split_blade_arches`, `basin_coastal_glyphs`, `basin_sealed_aperture`.
     - `earnedBy`: Connection (`basin_split_blade_arches` + `basin_coastal_glyphs`) OR Solution (`puz_basin_upper_conduit`).
  3. `ins_built_for_water` (Tier 2): _"These lower halls were never drowned by a flood—they were built underwater from the start so seawater would conduct the deep tone."_
     - `supportedBy`: `ruins_acoustic_flutes`, `ruins_deep_signal_clarity`, `ruins_liquid_wave_glyphs`, `ruins_submerged_alloy_seam`, `ruins_flooded_sluice_gate`.
     - `earnedBy`: Connection (`ruins_acoustic_flutes` + `ruins_deep_signal_clarity`) OR Connection (`ruins_acoustic_flutes` + `ruins_liquid_wave_glyphs`) OR Solution (`puz_ruins_resonance_sluice`).
  4. `ins_rev1_downward_instrument` (**Revelation 1**, Tier 2): _"Nothing here was a coastal settlement. Arrival Basin is the dry upper rim of a single load-bearing instrument aimed straight down into the planet."_
     - `supportedBy`: `basin_split_blade_arches`, `basin_dry_channels`, `basin_subterranean_hum`, `ruins_submerged_ribs`, `ruins_acoustic_flutes`, `ruins_deep_signal_clarity`, `ruins_liquid_wave_glyphs`.
     - `earnedBy`: Connection (`basin_split_blade_arches` + `ruins_submerged_ribs` + `ruins_deep_signal_clarity`) OR Connection (`basin_dry_channels` + `ruins_submerged_ribs` + `ruins_liquid_wave_glyphs`).
     - `recontextualizes` (5 `arrival_basin` entries): `basin_split_blade_arches`, `basin_dry_channels`, `basin_radial_tide_pools`, `basin_subterranean_hum`, `basin_uncorroded_alloy` (full texts in the Master Recontextualisation Matrix below).

---

## Chain 2: Silent City (M5 expansion — 18 discoveries, Layer B part 2, `[PROVISIONAL]`)

Completes the **Layer B architectural twist** and opens the bridge into **Layer D**: shattering the
"vanished residential metropolis" misconception by proving zero people lived here as civilians,
every spire is a downward-loaded counterweight bolt thickening a thin shell, and the builders
arrived from distant drifting stars to steady Orelis's older reference pulse.

#### Location 4 — Silent City: Ballast Spire Plaza (`silent_city`, 6 discoveries) `[PROVISIONAL]`

| Planned ID                   | Type         | Trigger     | Neutral observation summary (player sees/hears)                                                                                                | Reveals patterns                                        | Tier |
| ---------------------------- | ------------ | ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- | ---: |
| `city_ballast_spires`        | `structure`  | `scan`      | Towering indigo-slate fins have solid basalt cores anchored 40 m deep into bedrock, with zero windows, rooms or upper floors.                  | `pat_downward_orientation`, `pat_crust_bracing_strata`  |    1 |
| `city_empty_plazas`          | `location`   | `proximity` | Broad geometry of courts and walkways contains no dwellings, hearths, storage bins, markets, shrines or burial markers.                        | `pat_absence_of_dwellings`                              |    1 |
| `city_transit_alcoves`       | `structure`  | `scan`      | Identical narrow wall niches hold only a single stone rest bench and acoustic tuning cradle—built for brief watch shifts, never habitation.    | `pat_absence_of_dwellings`, `pat_orderly_descent_trace` |    1 |
| `city_load_vector_glyphs`    | `symbol`     | `read`      | Spire plinth carvings depict 2:3:4 mass bars driving downward compression arrows into a thin curved arc representing the crust.                | `pat_downward_orientation`, `pat_crust_bracing_strata`  |    2 |
| `city_reflecting_pool_nodes` | `phenomenon` | `scan`      | Still rectangular plaza pools form crisp standing-wave ripples every twelve seconds without wind, matching the basin beat cycle.               | `pat_radial_pulse_sync`                                 |    1 |
| `city_counterweight_lock`    | `structure`  | `interact`  | Four sliding ballast collars ring a vertical shaft; setting their mass ratios balances the collar and opens the deep shaft. _(Puzzle linked.)_ | `pat_downward_orientation`, `pat_selective_persistence` |    1 |

#### Location 5 — Silent City: Stratigraphic Core Archive (`silent_city`, 6 discoveries) `[PROVISIONAL]`

| Planned ID                     | Type         | Trigger | Neutral observation summary (player sees/hears)                                                                                          | Reveals patterns                                         | Tier |
| ------------------------------ | ------------ | ------- | ---------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- | ---: |
| `city_shallow_basalt_cores`    | `artifact`   | `scan`  | Racked cylindrical rock cores from early surveys measure a natural basalt crust far thinner than an ordinary rocky planet's mantle.      | `pat_crust_bracing_strata`                               |    1 |
| `city_layered_masonry_blanket` | `structure`  | `scan`  | Cutaway shaft walls expose five successive eras of fitted stone strata laid deliberately atop bedrock to double local shell thickness.   | `pat_crust_bracing_strata`, `pat_absence_of_dwellings`   |    2 |
| `city_deep_void_sounding`      | `phenomenon` | `scan`  | Archive seismograph spire records the same kilometres-wide hollow interior reflection beneath Silent City as beneath Arrival Basin.      | `pat_hollow_mass_anomaly`                                |    2 |
| `city_pre_basalt_crystal_core` | `artifact`   | `scan`  | The deepest archived drill core ends in pale, warm translucent lattice radiometrically billions of years older than the basalt above it. | `pat_pre_accretion_age`                                  |    2 |
| `city_archive_closure_seal`    | `symbol`     | `read`  | A pristine alloy seal across the inner vault pairs a locked concentric circle with an inverted release arc and downward footsteps.       | `pat_orderly_descent_trace`, `pat_dual_coupler_symmetry` |    2 |
| `city_shaft_kite_updraft`      | `organism`   | `scan`  | Paper-thin translucent gliders circle effortlessly on warm, low-frequency air rising out of the vertical ballast shafts.                 | `pat_downward_orientation`, `pat_hollow_mass_anomaly`    |    1 |

#### Location 6 — Silent City: Star-Drift Observatory & Threshold Array (`silent_city`, 6 discoveries) `[PROVISIONAL]`

| Planned ID                     | Type         | Trigger    | Neutral observation summary (player sees/hears)                                                                                                                             | Reveals patterns                                        | Tier |
| ------------------------------ | ------------ | ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- | ---: |
| `city_meridian_shutter`        | `structure`  | `interact` | Dual sky-slit shutters align an overhead starlight prism with a subterranean acoustic tube when tuned. _(Linked to `puz_city_observatory_shutter`.)_                        | `pat_distant_star_drift`, `pat_selective_persistence`   |    2 |
| `city_star_drift_tables`       | `record`     | `read`     | Wall-sized ratio tables plot dozens of distant star markers curving progressively off harmonic lines while one central vertical line stays straight.                        | `pat_distant_star_drift`                                |    2 |
| `city_steady_fundamental_bar`  | `artifact`   | `listen`   | A suspended alloy reference bar in the observatory rings at the exact base pitch of the subterranean hum, minus its slow beat wobble. _(Prereq: `basin_subterranean_hum`.)_ | `pat_radial_pulse_sync`, `pat_distant_star_drift`       |    2 |
| `city_veiled_sky_prism`        | `phenomenon` | `scan`     | Optical focus through the observatory lens shows incoming starlight bending sharply at a high spherical boundary enveloping the entire planet.                              | `pat_distant_star_drift`                                |    2 |
| `city_contingency_transmitter` | `structure`  | `scan`     | An upward-aimed dish on the highest terrace broadcasts a repeating pure-interval pulse whenever the beat-offset meter crosses a marked notch.                               | `pat_distant_star_drift`, `pat_radial_pulse_sync`       |    2 |
| `city_unhurried_tool_racks`    | `artifact`   | `scan`     | Calibration calipers and lenses sit neatly aligned in locked alloy cradles beneath dust-free covers, with zero toppled furniture or haste.                                  | `pat_absence_of_dwellings`, `pat_orderly_descent_trace` |    2 |

#### Chain 2 puzzles & insights `[PROVISIONAL]`

- **Puzzles:**
  - `puz_city_counterweight_shaft` (`silent_city`, Tier 1): Four ballast collars on `city_counterweight_lock`; aligning `2:3:4` mass damping unseals the deep vertical transit shaft toward `drowned_expanse`. Openable minute one; explained by `ins_city_structural_harness`.
  - `puz_city_observatory_shutter` (`silent_city`, Tier 2): Dual meridian shutters on `city_meridian_shutter`; matching the sky prism aperture to the ground tube opens the inner star-drift record vault. Openable minute one; explained by `ins_external_constant_drift`.
- **Insights:** 5. `ins_no_one_lived_here` (Tier 2): _"This skyline was never a home. Across every plaza and hall there are no dwellings, no markets and no graves—only workstations for a rotating watch."_
  - `supportedBy`: `city_empty_plazas`, `city_transit_alcoves`, `city_unhurried_tool_racks`.
  - `earnedBy`: Connection (`city_empty_plazas` + `city_transit_alcoves`) OR Connection (`city_empty_plazas` + `city_unhurried_tool_racks`).
  6. `ins_city_structural_harness` (Tier 2): _"Every spire in Silent City is a solid structural bolt pinning the planet's thin crust downward."_
     - `supportedBy`: `city_ballast_spires`, `city_load_vector_glyphs`, `city_counterweight_lock`, `city_shaft_kite_updraft`.
     - `earnedBy`: Connection (`city_ballast_spires` + `city_load_vector_glyphs`) OR Solution (`puz_city_counterweight_shaft`).
     - `recontextualizes`: `basin_compact_horizon` (the distant skyline of towers seen from Arrival Basin is a field of structural ballast pins, not a capital city).
  7. `ins_crust_thickening_eras` (Tier 2): _"Generation after generation, the builders laid new stone over old to thicken a planetary shell that was dangerously thin—above something older than the rock itself."_
     - `supportedBy`: `city_shallow_basalt_cores`, `city_layered_masonry_blanket`, `city_pre_basalt_crystal_core`, `city_deep_void_sounding`.
     - `earnedBy`: Connection (`city_shallow_basalt_cores` + `city_layered_masonry_blanket`) OR Connection (`city_layered_masonry_blanket` + `city_pre_basalt_crystal_core`).
  8. `ins_external_constant_drift` (Tier 2): _"The builders came here from distant stars whose physical rhythms were drifting apart, drawn by the only steady harmonic reference left in reach."_
     - `supportedBy`: `city_star_drift_tables`, `city_steady_fundamental_bar`, `city_veiled_sky_prism`, `city_meridian_shutter`.
     - `earnedBy`: Connection (`city_star_drift_tables` + `city_steady_fundamental_bar`) OR Solution (`puz_city_observatory_shutter`).

---

## Chain 3: Drowned Expanse (M5 expansion — 18 discoveries, Layer D part 1 & Revelation 2, `[PROVISIONAL]`)

Descends into the abyssal ocean trench where the crust is thinnest, delivering **Revelation 2
(`ins_rev2_braced_shell`)**: Orelis was not mined or hollowed out by the builders; volcanic rock
and ocean condensed _around_ an unimaginably ancient luminous body hanging in the central void.

#### Location 7 — Drowned Expanse: Upper Trench Drop-Off (`drowned_expanse`, 6 discoveries) `[PROVISIONAL]`

| Planned ID                      | Type         | Trigger     | Neutral observation summary (player sees/hears)                                                                                                                                  | Reveals patterns                                       | Tier |
| ------------------------------- | ------------ | ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ | ---: |
| `expanse_abyssal_pylon_heads`   | `structure`  | `scan`      | Colossal dark-alloy tension pylons emerge from the coastal drop-off and plunge hundreds of metres straight down into abyssal darkness.                                           | `pat_downward_orientation`, `pat_crust_bracing_strata` |    2 |
| `expanse_abyssal_looms`         | `organism`   | `scan`      | Thirty-metre translucent filter feeders glide peacefully along a fixed depth band, turning whenever the deep twelve-second pulse peaks.                                          | `pat_liquid_coupling`, `pat_radial_pulse_sync`         |    1 |
| `expanse_trench_signal_surge`   | `signal`     | `listen`    | Below 100 m depth, the subterranean chord fills the entire water column with crystal clarity, originating directly beneath the trench bed. _(Prereq: `basin_subterranean_hum`.)_ | `pat_liquid_coupling`, `pat_radial_pulse_sync`         |    2 |
| `expanse_silt_weaver_rims`      | `organism`   | `scan`      | Thick calcareous reef crusts coat weathered trench basalt but terminate in a razor-clean line where matte alloy conduits begin.                                                  | `pat_selective_persistence`, `pat_liquid_coupling`     |    1 |
| `expanse_upward_radial_current` | `phenomenon` | `proximity` | Warm, slow vertical water swells rise rhythmically out of the trench floor in exact sync with Arrival Basin's coastal tide-pools.                                                | `pat_radial_pulse_sync`, `pat_hollow_mass_anomaly`     |    1 |
| `expanse_steward_diving_alcove` | `structure`  | `scan`      | Pressurised air-pocket niches cut into pylon shoulders contain the same spare, single-bench watch layout found in Silent City.                                                   | `pat_absence_of_dwellings`, `pat_liquid_coupling`      |    2 |

#### Location 8 — Drowned Expanse: Abyssal Tension Pylons & Pressure Bells (`drowned_expanse`, 6 discoveries) `[PROVISIONAL]`

| Planned ID                        | Type         | Trigger    | Neutral observation summary (player sees/hears)                                                                                                      | Reveals patterns                                       | Tier |
| --------------------------------- | ------------ | ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ | ---: |
| `expanse_pressure_bell_valves`    | `structure`  | `interact` | Three water-column trim valves adjust air-bell levels along a pylon until the pylon's vertical hum locks. _(Linked to `puz_expanse_pressure_bell`.)_ | `pat_liquid_coupling`, `pat_crust_bracing_strata`      |    2 |
| `expanse_tension_anchor_collars`  | `structure`  | `scan`     | Flanged alloy collars at the pylon bases are stressed in _tension_ rather than compression, holding the trench floor from splitting outward.         | `pat_crust_bracing_strata`, `pat_downward_orientation` |    2 |
| `expanse_thin_floor_sonar`        | `phenomenon` | `scan`     | Downward acoustic ping at the trench floor echoes back after less than 600 metres of rock, opening into an enormous air-filled spherical cavity.     | `pat_hollow_mass_anomaly`                              |    2 |
| `expanse_seabed_gravity_hold`     | `phenomenon` | `scan`     | Even 600 m above an empty central void, downward gravitational pull remains an unwavering ~1g toward the cavity centre.                              | `pat_hollow_mass_anomaly`                              |    2 |
| `expanse_shell_curvature_glyphs`  | `symbol`     | `read`     | Carved cross-sections depict a thin stone ring held together by radial pins around a suspended multi-ringed core symbol.                             | `pat_crust_bracing_strata`, `pat_pre_accretion_age`    |    2 |
| `expanse_pristine_trench_conduit` | `artifact`   | `scan`     | High-pressure seawater vents roar across inlaid alloy vanes without leaving a micron of cavitation, rust or mineral scale.                           | `pat_selective_persistence`                            |    2 |

#### Location 9 — Drowned Expanse: Pre-Basalt Root Vault (`drowned_expanse`, 6 discoveries) `[PROVISIONAL]`

| Planned ID                         | Type         | Trigger     | Neutral observation summary (player sees/hears)                                                                                                                                     | Reveals patterns                                    | Tier |
| ---------------------------------- | ------------ | ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- | ---: |
| `expanse_fused_pillow_basalt`      | `phenomenon` | `scan`      | Natural volcanic pillow lava at the vault floor cooled and moulded smoothly _around_ pre-existing crystalline struts, with zero quarry toolmarks.                                   | `pat_pre_accretion_age`                             |    2 |
| `expanse_crystalline_core_roots`   | `structure`  | `scan`      | Vast, half-mineral, half-organic golden-citron struts rise from beneath the seabed; builder alloy clamps merely collar them from the outside.                                       | `pat_pre_accretion_age`, `pat_radial_pulse_sync`    |    3 |
| `expanse_accretion_sequence_table` | `record`     | `read`      | Four-panel stone relief shows a lone geometric star-lattice in empty space, dust condensing into a shell around it, seas filling, then spires added last.                           | `pat_pre_accretion_age`, `pat_crust_bracing_strata` |    3 |
| `expanse_warm_vent_luminance`      | `phenomenon` | `proximity` | Pale golden-citron light breathes upward through translucent seams in the trench bed—brightest in the deep where no sunlight reaches.                                               | `pat_hollow_mass_anomaly`, `pat_radial_pulse_sync`  |    2 |
| `expanse_root_beat_offset`         | `signal`     | `listen`    | Touching the receiver to the crystalline root reveals two slightly offset pitches: a steady outer-pylon tone and a drifting inner-core chord. _(Prereq: `basin_subterranean_hum`.)_ | `pat_radial_pulse_sync`                             |    2 |
| `expanse_abyssal_harmonic_gate`    | `structure`  | `interact`  | A three-octave submerged ring frames a dry airlock lock descending through the thin trench floor. _(Linked to `puz_expanse_abyssal_gate`.)_                                         | `pat_liquid_coupling`, `pat_dual_coupler_symmetry`  |    2 |

#### Chain 3 puzzles & insights `[PROVISIONAL]`

- **Puzzles:**
  - `puz_expanse_pressure_bell` (`drowned_expanse`, Tier 2): Trim valves on `expanse_pressure_bell_valves`; setting `3:4` water-column heights equalises pylon resonance and opens the deep root vault current lock. Openable minute one; explained by `ins_abyssal_tension_anchors`.
  - `puz_expanse_abyssal_gate` (`drowned_expanse`, Tier 2): Three-octave ring on `expanse_abyssal_harmonic_gate`; matching the `1:2` / `2:3` / `3:4` fluid intervals opens the wet-to-dry airlock passage directly into `the_hollow`. Openable minute one; explained by `ins_older_than_the_rock`.
- **Insights:** 9. `ins_abyssal_tension_anchors` (Tier 2): _"The abyssal pylons are stressed in tension—stitching the planet's thinnest seafloor together from above so the shell cannot part."_
  - `supportedBy`: `expanse_abyssal_pylon_heads`, `expanse_tension_anchor_collars`, `expanse_pressure_bell_valves`, `expanse_shell_curvature_glyphs`.
  - `earnedBy`: Connection (`expanse_abyssal_pylon_heads` + `expanse_tension_anchor_collars`) OR Solution (`puz_expanse_pressure_bell`).
  10. `ins_older_than_the_rock` (Tier 2): _"The builders did not excavate this core. Volcanic rock condensed around struts that were already hanging in space before the planet existed."_
      - `supportedBy`: `expanse_fused_pillow_basalt`, `expanse_crystalline_core_roots`, `expanse_accretion_sequence_table`, `city_pre_basalt_crystal_core`.
      - `earnedBy`: Connection (`expanse_fused_pillow_basalt` + `expanse_crystalline_core_roots`) OR Connection (`expanse_accretion_sequence_table` + `city_pre_basalt_crystal_core`) OR Solution (`puz_expanse_abyssal_gate`).
  11. `ins_luminous_core_presence` (Tier 2): _"Less than a kilometre beneath the trench floor hangs a vast, luminous body whose breathing drives the radial tides and holds ~1g gravity across empty space."_
      - `supportedBy`: `expanse_thin_floor_sonar`, `expanse_seabed_gravity_hold`, `expanse_warm_vent_luminance`, `expanse_upward_radial_current`.
      - `earnedBy`: Connection (`expanse_thin_floor_sonar` + `expanse_seabed_gravity_hold`) OR Connection (`expanse_thin_floor_sonar` + `expanse_warm_vent_luminance`).
  12. `ins_rev2_braced_shell` (**Revelation 2**, Tier 3): _"This planet is an accreted shell grown around something far older than its builders. Every spire on land and every pylon in the abyss exists only to brace the crust around what hangs inside."_
      - `supportedBy`: `expanse_crystalline_core_roots`, `expanse_accretion_sequence_table`, `expanse_thin_floor_sonar`, `expanse_tension_anchor_collars`, `city_ballast_spires`, `basin_hollow_sounding`.
      - `earnedBy`: Connection (`expanse_accretion_sequence_table` + `expanse_thin_floor_sonar` + `expanse_tension_anchor_collars`) OR Connection (`expanse_crystalline_core_roots` + `city_ballast_spires` + `basin_hollow_sounding`).
      - `recontextualizes` (6 entries across `arrival_basin`, `submerged_ruins`, `silent_city`): `basin_hollow_sounding`, `basin_gravity_reading`, `ruins_submerged_ribs`, `city_ballast_spires`, `city_shallow_basalt_cores`, `city_empty_plazas`.

---

## Chain 4: The Fracture (M5 expansion — 18 discoveries, Layer D part 2 → C preview & Revelation 3, `[PROVISIONAL]`)

Ascends and descends through the sheared highland cleft of Era 7, giving the player their first
tangible preview of loosened physical constants (hovering water and stone along standing-wave nodal
planes) and delivering **Revelation 3 (`ins_rev3_living_sustain`)**: the Fracture did not kill the
builders; when lifeless machinery proved incapable of locking phase, they walked calmly down into
the Hollow to become the Anchor's living Chorus.

#### Location 10 — The Fracture: Sheared Amplifier Ridge (`the_fracture`, 6 discoveries) `[PROVISIONAL]`

| Planned ID                       | Type         | Trigger     | Neutral observation summary (player sees/hears)                                                                                                              | Reveals patterns                                            | Tier |
| -------------------------------- | ------------ | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------- | ---: |
| `fracture_split_booster_coils`   | `structure`  | `scan`      | Massive alloy amplifier rings lie cleanly parted along a razor-straight diagonal plane—no scorch marks, shrapnel, rubble or blast craters.                   | `pat_nodal_phase_interference`, `pat_crust_bracing_strata`  |    2 |
| `fracture_runaway_phase_glyphs`  | `symbol`     | `read`      | Diagnostic carvings beside the coils show two steepened waveforms crossing out of phase and cancelling into a flat nodal line.                               | `pat_nodal_phase_interference`                              |    2 |
| `fracture_unburnt_shear_planes`  | `phenomenon` | `scan`      | Sheared iron-rust rock faces mirror each other to atomic smoothness while inlaid alloy conductors across the gap still hum intact.                           | `pat_nodal_phase_interference`, `pat_selective_persistence` |    2 |
| `fracture_ridge_steward_alcove`  | `structure`  | `scan`      | A watch alcove thirty metres from the cleft stands undamaged, its shutters latched from the outside after the shear occurred.                                | `pat_absence_of_dwellings`, `pat_orderly_descent_trace`     |    2 |
| `fracture_beat_interference_hum` | `signal`     | `listen`    | Receiver audio splits into two audible counter-tones along the cleft, cancelling to dead silence every twelve seconds. _(Prereq: `basin_subterranean_hum`.)_ | `pat_nodal_phase_interference`, `pat_radial_pulse_sync`     |    2 |
| `fracture_horizon_refraction`    | `phenomenon` | `proximity` | Looking across the cleft seam, distant ridge silhouettes shimmer subtly in apparent depth in time with the twelve-second silence node.                       | `pat_distant_star_drift`, `pat_nodal_phase_interference`    |    2 |

#### Location 11 — The Fracture: Nodal Stasis Terrace (`the_fracture`, 6 discoveries) `[PROVISIONAL]`

| Planned ID                        | Type         | Trigger    | Neutral observation summary (player sees/hears)                                                                                                          | Reveals patterns                                            | Tier |
| --------------------------------- | ------------ | ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- | ---: |
| `fracture_suspended_water_sheets` | `phenomenon` | `scan`     | Thin, glassy sheets of runoff water hang completely motionless in mid-air along a crisp horizontal plane, rippling only when touched.                    | `pat_nodal_phase_interference`                              |    2 |
| `fracture_hovering_stone_slabs`   | `phenomenon` | `scan`     | Flat fractured rock slabs rest weightlessly along evenly spaced vertical height intervals, supporting a walker's weight without sinking.                 | `pat_nodal_phase_interference`, `pat_hollow_mass_anomaly`   |    2 |
| `fracture_still_motes`            | `organism`   | `scan`     | Pale crystalline micro-organisms drift downward until they touch a horizontal stasis plane, settling into luminous flat carpets.                         | `pat_nodal_phase_interference`                              |    2 |
| `fracture_nodal_trim_vanes`       | `structure`  | `interact` | Rotating three alloy damping vanes shifts the elevation of the horizontal stasis plane in 4:5 harmonic steps. _(Linked to `puz_fracture_nodal_bridge`.)_ | `pat_nodal_phase_interference`, `pat_selective_persistence` |    2 |
| `fracture_zero_gradient_reading`  | `phenomenon` | `scan`     | Gravimeter drops smoothly from ~1g to 0.00g at the exact millimetre of the suspended water plane, returning to ~1g one metre below.                      | `pat_nodal_phase_interference`, `pat_hollow_mass_anomaly`   |    2 |
| `fracture_standing_wave_diagram`  | `symbol`     | `read`     | Wall relief equates downward pull arrows directly to wave amplitude crests, marking zero-pull flat lines wherever two opposing waves cross.              | `pat_nodal_phase_interference`, `pat_dual_coupler_symmetry` |    3 |

#### Location 12 — The Fracture: Procession Seam & Deep Threshold (`the_fracture`, 6 discoveries) `[PROVISIONAL]`

| Planned ID                         | Type        | Trigger    | Neutral observation summary (player sees/hears)                                                                                                                                          | Reveals patterns                                            | Tier |
| ---------------------------------- | ----------- | ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- | ---: |
| `fracture_mechanical_limit_tablet` | `record`    | `read`     | Carved post-shear log contrasts a drifting mechanical pendulum symbol against a steady eye/listener symbol coupled directly to the core rings.                                           | `pat_orderly_descent_trace`, `pat_nodal_phase_interference` |    3 |
| `fracture_observer_circuit_glyphs` | `symbol`    | `read`     | Diagrams show dozens of slender listener figures joining hands around the core lattice so its drifting wave locks into a closed concentric ring.                                         | `pat_orderly_descent_trace`, `pat_dual_coupler_symmetry`    |    3 |
| `fracture_stowed_tuning_staves`    | `artifact`  | `scan`     | Rows of long alloy tuning staves stand racked upright beside the lower seam doorway, placed sequentially from outer stations inward.                                                     | `pat_orderly_descent_trace`, `pat_absence_of_dwellings`     |    2 |
| `fracture_procession_phase_echo`   | `signal`    | `listen`   | Standing on the lower stasis node plays a repeating acoustic echo: calm, measured footsteps and a quiet vocal harmony descending into the seam.                                          | `pat_orderly_descent_trace`                                 |    3 |
| `fracture_threshold_closure_glyph` | `symbol`    | `read`     | Above the inner threshold, a carved message pairs the outer beacon star-call with two equal inner ring symbols: lock and release.                                                        | `pat_orderly_descent_trace`, `pat_dual_coupler_symmetry`    |    3 |
| `fracture_damper_descent_lock`     | `structure` | `interact` | An unpowered phase-damper gate remains jammed while booster vanes hum; zeroing all four dampers stills the shear and opens the descent stair. _(Linked to `puz_fracture_seam_descent`.)_ | `pat_orderly_descent_trace`, `pat_dual_coupler_symmetry`    |    3 |

#### Chain 4 puzzles & insights `[PROVISIONAL]`

- **Puzzles:**
  - `puz_fracture_nodal_bridge` (`the_fracture`, Tier 2): Alloy damping vanes on `fracture_nodal_trim_vanes`; setting `4:5` phase trim aligns the hovering stone slabs into a continuous walkable bridge across the chasm. Openable minute one; explained by `ins_standing_wave_nodes`.
  - `puz_fracture_seam_descent` (`the_fracture`, Tier 3): Four booster dampers on `fracture_damper_descent_lock`; setting all four to counter-phase quiet (zero mechanical forcing) stills the local shear and opens the dry descent stair into `the_hollow`. Openable minute one; explained by `ins_mechanical_limit`.
- **Insights:** 13. `ins_standing_wave_nodes` (Tier 2): _"Gravity here cancels along exact standing-wave nodes. Downward pull on this world behaves like a wave amplitude rather than fixed rock mass."_ - `supportedBy`: `fracture_suspended_water_sheets`, `fracture_hovering_stone_slabs`, `fracture_zero_gradient_reading`, `fracture_standing_wave_diagram`, `fracture_nodal_trim_vanes`. - `earnedBy`: Connection (`fracture_suspended_water_sheets` + `fracture_zero_gradient_reading`) OR Connection (`fracture_hovering_stone_slabs` + `fracture_standing_wave_diagram`) OR Solution (`puz_fracture_nodal_bridge`). 14. `ins_mechanical_limit` (Tier 3): _"The Fracture was an attempt to force-lock the core with machinery alone—and it proved lifeless matter cannot hold the phase without shearing it."_ - `supportedBy`: `fracture_split_booster_coils`, `fracture_runaway_phase_glyphs`, `fracture_mechanical_limit_tablet`, `fracture_damper_descent_lock`. - `earnedBy`: Connection (`fracture_split_booster_coils` + `fracture_mechanical_limit_tablet`) OR Connection (`fracture_runaway_phase_glyphs` + `fracture_mechanical_limit_tablet`) OR Solution (`puz_fracture_seam_descent`). 15. `ins_orderly_pilgrimage` (Tier 3): _"No one died in the Fracture. After the shear, the builders calmly latched their stations, racked their tools and walked single-file down into the core."_ - `supportedBy`: `fracture_ridge_steward_alcove`, `fracture_stowed_tuning_staves`, `fracture_procession_phase_echo`, `city_unhurried_tool_racks`. - `earnedBy`: Connection (`fracture_stowed_tuning_staves` + `fracture_procession_phase_echo`) OR Connection (`fracture_ridge_steward_alcove` + `fracture_procession_phase_echo`). 16. `ins_rev3_living_sustain` (**Revelation 3**, Tier 3): _"The builders never vanished and never left. When machines failed, they descended alive into the Hollow and wove their own awareness into the core to hold its chord."_ - `supportedBy`: `fracture_mechanical_limit_tablet`, `fracture_observer_circuit_glyphs`, `fracture_procession_phase_echo`, `city_archive_closure_seal`, `city_unhurried_tool_racks`. - `earnedBy`: Connection (`fracture_mechanical_limit_tablet` + `fracture_observer_circuit_glyphs` + `fracture_procession_phase_echo`) OR Connection (`fracture_observer_circuit_glyphs` + `fracture_procession_phase_echo` + `city_archive_closure_seal`). - `recontextualizes` (6 entries across `arrival_basin`, `silent_city`, `drowned_expanse`): `basin_subterranean_hum`, `city_empty_plazas`, `city_unhurried_tool_racks`, `city_archive_closure_seal`, `expanse_steward_diving_alcove`, `expanse_root_beat_offset`.

---

## Chain 5: The Hollow (M5/M6 climax — 16 discoveries, Layer C & Revelation 4 + Ending Decision, `[PROVISIONAL]`)

Lands on **Layer C** at the planetary centre—never invalidating the physical reality of the world,
resolving every opening anomaly from Arrival Basin, delivering **Revelation 4
(`ins_rev4_maintained_chord`)**, and presenting the knowledge-free physical decision between the
**Calibration Bridge (Harmonise)** and the **Release Conduit (Unbind)**.

#### Location 13 — The Hollow: Outer Shell Overlook (`the_hollow`, 5 discoveries) `[PROVISIONAL]`

| Planned ID                       | Type         | Trigger     | Neutral observation summary (player sees/hears)                                                                                                   | Reveals patterns                                    | Tier |
| -------------------------------- | ------------ | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- | ---: |
| `hollow_inner_shell_horizon`     | `location`   | `proximity` | The passage opens onto the concave inner ceiling of the planet; kilometres across warm mist, basalt archways curve overhead like an inverted sky. | `pat_hollow_mass_anomaly`, `pat_pre_accretion_age`  |    3 |
| `hollow_anchor_first_sight`      | `structure`  | `scan`      | Suspended at the void's centre hangs an immense crystalline-organic polyhedron kilometres wide, breathing slow waves of golden-citron light.      | `pat_pre_accretion_age`, `pat_radial_pulse_sync`    |    3 |
| `hollow_radial_gravity_gradient` | `phenomenon` | `scan`      | Along the suspended ring causeway, ~1g pull aligns cleanly perpendicular to the Anchor's harmonic shells regardless of overhead rock mass.        | `pat_hollow_mass_anomaly`                           |    3 |
| `hollow_chorus_blooms`           | `organism`   | `scan`      | Delicate mineral-organic filaments along the balcony sway in twelve-second beats, brightening whenever a wave crest crosses from the centre.      | `pat_radial_pulse_sync`                             |    2 |
| `hollow_accreted_ceiling_roots`  | `structure`  | `scan`      | From inside the shell, dozens of primary Anchor struts reach outward into the basalt ceiling where the planet's earliest rock condensed on them.  | `pat_pre_accretion_age`, `pat_downward_orientation` |    3 |

#### Location 14 — The Hollow: Chorus Filament Gallery (`the_hollow`, 5 discoveries) `[PROVISIONAL]`

| Planned ID                      | Type         | Trigger  | Neutral observation summary (player sees/hears)                                                                                                                                          | Reveals patterns                                         | Tier |
| ------------------------------- | ------------ | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- | ---: |
| `hollow_chorus_filaments`       | `phenomenon` | `listen` | Thousands of luminous gossamer threads bridge the inner ring to the Anchor, humming with layered, breathing harmonic overtones like a vast choir.                                        | `pat_orderly_descent_trace`, `pat_radial_pulse_sync`     |    3 |
| `hollow_internal_drift_meter`   | `artifact`   | `scan`   | A dual-needle phase gauge compares the Chorus's internal chord against the surface-mast reference: their offset matches the 12-second beat wobble. _(Prereq: `basin_subterranean_hum`.)_ | `pat_radial_pulse_sync`, `pat_distant_star_drift`        |    3 |
| `hollow_binding_harmonic_table` | `record`     | `read`   | Four coupled wave equations in ratio notation link the Anchor's four octaves directly to gravitational pull, atomic lattice stability, light bend and pulse rate.                        | `pat_selective_persistence`, `pat_distant_star_drift`    |    3 |
| `hollow_metric_veil_projection` | `phenomenon` | `scan`   | A suspended spherical lens maps Orelis's outer metric boundary holding coherent standing waves inside while external space beyond slowly flattens.                                       | `pat_distant_star_drift`                                 |    3 |
| `hollow_vigil_harmony_glyphs`   | `symbol`     | `read`   | Relief panels show the Chorus inside the wave unable to see the outer datum line, waiting for an un-locked hand outside the circle to re-index it.                                       | `pat_orderly_descent_trace`, `pat_dual_coupler_symmetry` |    3 |

#### Location 15 — The Hollow: Central Coupler Ring (`the_hollow`, 6 discoveries) `[PROVISIONAL]`

| Planned ID                         | Type        | Trigger    | Neutral observation summary (player sees/hears)                                                                                                                         | Reveals patterns                                            | Tier |
| ---------------------------------- | ----------- | ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- | ---: |
| `hollow_external_reference_mast`   | `structure` | `scan`     | A continuous alloy spine descends straight from the northern surface dish to the central ring, carrying the un-drifted outer reference tone.                            | `pat_distant_star_drift`, `pat_radial_pulse_sync`           |    3 |
| `hollow_external_reference_port`   | `artifact`  | `scan`     | Telemetry notches on the mast log the exact cycle when Silent City's beacon fired—and the moment a small craft crossed the outer veil into Arrival Basin.               | `pat_distant_star_drift`, `pat_dual_coupler_symmetry`       |    3 |
| `hollow_dual_choice_diagram`       | `symbol`    | `read`     | Central plinth carving sets two complete four-ratio circuits side by side: ascending `1:2:3:4` constructive lock and descending `4:3:2:1` release.                      | `pat_dual_coupler_symmetry`                                 |    3 |
| `hollow_counterweight_inscription` | `record`    | `read`     | Final builder relief depicts two outcomes without judging either: a held luminous shell with the Chorus inside, or an open sky of sharp stars as the Chorus lifts free. | `pat_dual_coupler_symmetry`, `pat_orderly_descent_trace`    |    3 |
| `hollow_calibration_bridge`        | `structure` | `interact` | Four resonant couplers and a master bridge latch link the external reference mast into constructive phase lock with the Anchor. _(Ending puzzle A.)_                    | `pat_dual_coupler_symmetry`, `pat_selective_persistence`    |    3 |
| `hollow_release_conduit`           | `structure` | `interact` | Four opposing counter-phase couplers and a damped release sluice stand ready to unwind the standing wave octave by octave. _(Ending puzzle B.)_                         | `pat_dual_coupler_symmetry`, `pat_nodal_phase_interference` |    3 |

#### Chain 5 puzzles (the two-way physical ending decision — D-006 & D-023) `[PROVISIONAL]`

- **`puz_hollow_calibration_bridge`** (`the_hollow`, Tier 3 — **Ending A: Harmonise**):
  - _Mechanism:_ Four physical phase couplers on `hollow_calibration_bridge` plus a deliberate engagement latch. Setting ascending constructive lock (`1:2:3:4`) feeds the external reference mast back into the Anchor, stilling the 12-second beat drift into one pure chord and preserving Orelis, its seas and the Chorus's vigil for another age.
  - _Knowledge-free rule:_ Responds solely to physical `1:2:3:4` coupler alignment + latch; zero `hasInsight()` checks.
  - _Explained by:_ `ins_rev4_maintained_chord`.
- **`puz_hollow_release_conduit`** (`the_hollow`, Tier 3 — **Ending B: Unbind**):
  - _Mechanism:_ Four opposing counter-phase couplers on `hollow_release_conduit` plus a damped release sluice. Setting descending counter-phase attenuation (`4:3:2:1`) unwinds the standing wave gently without shear, releasing the Chorus after eons of duty and clearing Orelis's veiled sky into an open, un-refracted cosmos.
  - _Knowledge-free rule:_ Responds solely to physical `4:3:2:1` coupler alignment + sluice; zero `hasInsight()` checks.
  - _Explained by:_ `ins_rev4_maintained_chord`.

#### Chain 5 insights `[PROVISIONAL]`

17. `ins_chorus_phase_drift` (Tier 3): _"Because the Chorus lives inside the wave they sustain, they have no outside reference bar—the slow beat wobble on the surface is their chord drifting out of phase."_
    - `supportedBy`: `hollow_chorus_filaments`, `hollow_internal_drift_meter`, `hollow_vigil_harmony_glyphs`, `hollow_external_reference_mast`.
    - `earnedBy`: Connection (`hollow_chorus_filaments` + `hollow_internal_drift_meter`) OR Connection (`hollow_internal_drift_meter` + `hollow_vigil_harmony_glyphs`).
18. `ins_constants_as_chord` (Tier 3): _"Gravity, uncorroded alloy and the refraction of starlight are not separate quirks—local physical constants are the Anchor's maintained standing wave."_
    - `supportedBy`: `hollow_binding_harmonic_table`, `hollow_metric_veil_projection`, `hollow_radial_gravity_gradient`, `hollow_anchor_first_sight`.
    - `earnedBy`: Connection (`hollow_binding_harmonic_table` + `hollow_metric_veil_projection`) OR Connection (`hollow_binding_harmonic_table` + `hollow_radial_gravity_gradient`).
19. `ins_two_counterweights` (Tier 3): _"Before entering the Chorus, the builders left two equal instruments on the ring: a bridge to re-lock the chord from an outside reference, and a damped conduit to release it gently."_
    - `supportedBy`: `hollow_dual_choice_diagram`, `hollow_counterweight_inscription`, `hollow_calibration_bridge`, `hollow_release_conduit`, `fracture_threshold_closure_glyph`.
    - `earnedBy`: Connection (`hollow_dual_choice_diagram` + `hollow_counterweight_inscription`) OR Connection (`hollow_calibration_bridge` + `hollow_release_conduit`).
20. `ins_rev4_maintained_chord` (**Revelation 4 — Climax**, Tier 3): _"Physical laws in this pocket of space are a living chord held against cosmic drift. An outside observer was called here to choose what the Chorus inside no longer can: harmonise the wave for another age, or unbind it and set them free."_
    - `supportedBy`: `hollow_anchor_first_sight`, `hollow_internal_drift_meter`, `hollow_binding_harmonic_table`, `hollow_metric_veil_projection`, `hollow_counterweight_inscription`, `hollow_external_reference_mast`.
    - `earnedBy`: Connection (`hollow_internal_drift_meter` + `hollow_binding_harmonic_table` + `hollow_counterweight_inscription`) OR Solution (`puz_hollow_calibration_bridge`) OR Solution (`puz_hollow_release_conduit`).
    - `recontextualizes` (7 entries across `arrival_basin`, `silent_city`, `the_fracture`): `basin_gravity_reading`, `basin_uncorroded_alloy`, `basin_silent_craft`, `city_star_drift_tables`, `city_veiled_sky_prism`, `fracture_suspended_water_sheets`, `fracture_threshold_closure_glyph`.

---

## Optional cross-region synthesis insights (Pillar 5 — `[PROVISIONAL]`)

Never required to reach or operate the ending; reward attentive players who connect clues spanning
three or four regions:

21. **`ins_opt_beacon_invitation`** (Tier 3): _"Our arrival was never a shipwreck. Crossing the drift threshold triggered Silent City's beacon, drawing an external reference craft gently across the metric veil into Arrival Basin."_
    - `supportedBy`: `basin_silent_craft`, `city_contingency_transmitter`, `hollow_external_reference_port`.
    - `earnedBy`: Connection (`basin_silent_craft` + `city_contingency_transmitter` + `hollow_external_reference_port`).
    - `recontextualizes`: `basin_silent_craft`, `city_contingency_transmitter`.
22. **`ins_opt_steward_vigil`** (Tier 2): _"Identical single-bench alcoves from the plateau to the abyssal trench trace a quiet monastic watch rotated across centuries without a single private home."_
    - `supportedBy`: `city_transit_alcoves`, `expanse_steward_diving_alcove`, `fracture_ridge_steward_alcove`.
    - `earnedBy`: Connection (`city_transit_alcoves` + `expanse_steward_diving_alcove` + `fracture_ridge_steward_alcove`).
    - `recontextualizes`: `city_transit_alcoves`.
23. **`ins_opt_living_instruments`** (Tier 2): _"Every native species on this world evolved tuned to the standing wave—swaying with its radial breath, ringing over its hollow shell, and resting on its zero-gravity nodes."_
    - `supportedBy`: `basin_tide_glass_fronds`, `basin_chime_shell_echo`, `ruins_phase_drifters`, `expanse_abyssal_looms`, `fracture_still_motes`.
    - `earnedBy`: Connection (`basin_tide_glass_fronds` + `ruins_phase_drifters` + `fracture_still_motes`) OR Connection (`basin_chime_shell_echo` + `expanse_abyssal_looms` + `fracture_still_motes`).
    - `recontextualizes`: `basin_tide_glass_fronds`, `basin_chime_shell_echo`.

---

## Master cross-region recontextualisation matrix (30 annotations)

Demonstrates Pillar 3 (_"Revelations change the past"_): every major turn rewrites earlier journal
entries so revisiting `arrival_basin` and mid-game regions continually reveals new meaning.

| Source insight                 | Target earlier discovery           | Target region     | Appended journal annotation (British English)                                                                                  |
| ------------------------------ | ---------------------------------- | ----------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `ins_rev1_downward_instrument` | `basin_split_blade_arches`         | `arrival_basin`   | _"Not ceremonial plazas—these concentric piers are the dry upper tuning collar of a downward-aimed instrument."_               |
| `ins_rev1_downward_instrument` | `basin_dry_channels`               | `arrival_basin`   | _"Not storm drains or ruined aqueducts—calibration channels feeding seawater down into the acoustic chambers."_                |
| `ins_rev1_downward_instrument` | `basin_radial_tide_pools`          | `arrival_basin`   | _"The pools well upward from beneath because the entire coastal dish sits directly over a deep resonant conduit."_             |
| `ins_rev1_downward_instrument` | `basin_subterranean_hum`           | `arrival_basin`   | _"Not ambient geology—the instrument beneath the basin is still active and listening to a drifting pulse below."_              |
| `ins_rev1_downward_instrument` | `basin_uncorroded_alloy`           | `arrival_basin`   | _"The alloy joints stayed untouched because the basin's conduits still carry the same stabilising resonance below."_           |
| `ins_city_structural_harness`  | `basin_compact_horizon`            | `arrival_basin`   | _"Those close horizon towers are not a distant capital—they are solid ballast pins bolting the northern shell down."_          |
| `ins_rev2_braced_shell`        | `basin_hollow_sounding`            | `arrival_basin`   | _"The void beneath the basin is not a cavern or mine—it is the planet's hollow interior around an older core."_                |
| `ins_rev2_braced_shell`        | `basin_gravity_reading`            | `arrival_basin`   | _"Surface pull holds at ~1g without a rocky mantle because the suspended body inside the hollow shell generates it."_          |
| `ins_rev2_braced_shell`        | `ruins_submerged_ribs`             | `submerged_ruins` | _"These ribs brace the coastal shelf downward against the buoyant harmonic swell rising from the thin trench floor."_          |
| `ins_rev2_braced_shell`        | `city_ballast_spires`              | `silent_city`     | _"Counterweights added over generations to keep an accreted stone shell steady around a pre-existing core."_                   |
| `ins_rev2_braced_shell`        | `city_shallow_basalt_cores`        | `silent_city`     | _"The natural crust was thin because the planet condensed as a shell around the core lattice rather than forming solid."_      |
| `ins_rev2_braced_shell`        | `city_empty_plazas`                | `silent_city`     | _"Never a homeland—an engineering deck built atop a planetary shell by travellers trying to steady what lay inside."_          |
| `ins_rev3_living_sustain`      | `basin_subterranean_hum`           | `arrival_basin`   | _"The tone beneath your feet since minute one is not a machine running unattended—it is the builders' folded Chorus."_         |
| `ins_rev3_living_sustain`      | `city_empty_plazas`                | `silent_city`     | _"Empty not from extinction or flight, but because every steward walked down into the Hollow together."_                       |
| `ins_rev3_living_sustain`      | `city_unhurried_tool_racks`        | `silent_city`     | _"They stowed their instruments neatly because mechanical tuning was finished and their living vigil was beginning."_          |
| `ins_rev3_living_sustain`      | `city_archive_closure_seal`        | `silent_city`     | _"A farewell seal marking the day surface stewardship ended and the procession into the Hollow began."_                        |
| `ins_rev3_living_sustain`      | `expanse_steward_diving_alcove`    | `drowned_expanse` | _"Left calm and intact when the trench watch rose to join the final descent into the core."_                                   |
| `ins_rev3_living_sustain`      | `expanse_root_beat_offset`         | `drowned_expanse` | _"The offset between pylon and root is the living Chorus slowly drifting out of phase with the outer shell."_                  |
| `ins_rev4_maintained_chord`    | `basin_gravity_reading`            | `arrival_basin`   | _"~1g above empty space is the Anchor's gravitational octave—a physical constant held steady as a standing wave."_             |
| `ins_rev4_maintained_chord`    | `basin_uncorroded_alloy`           | `arrival_basin`   | _"Tuned alloy never corrodes because the Anchor's standing wave directly reinforces atomic binding along its frequency."_      |
| `ins_rev4_maintained_chord`    | `basin_silent_craft`               | `arrival_basin`   | _"Your drive went inert crossing into the Anchor's stabilised metric pocket—drawn here as an un-drifted outside reference."_   |
| `ins_rev4_maintained_chord`    | `city_star_drift_tables`           | `silent_city`     | _"Distant stars drifted off-curve because physical constants outside the Anchor's pocket are slowly unwinding."_               |
| `ins_rev4_maintained_chord`    | `city_veiled_sky_prism`            | `silent_city`     | _"The blurred night sky is light refracting across the metric boundary separating Orelis's held chord from wider space."_      |
| `ins_rev4_maintained_chord`    | `fracture_suspended_water_sheets`  | `the_fracture`    | _"Where the wave interferes with itself, local gravitational constant cancels to zero—proving physics here is harmonic."_      |
| `ins_rev4_maintained_chord`    | `fracture_threshold_closure_glyph` | `the_fracture`    | _"The builders foresaw internal drift and left both the bridge and the release conduit for an outside traveller to decide."_   |
| `ins_opt_beacon_invitation`    | `basin_silent_craft`               | `arrival_basin`   | _"Telemetry matches Silent City's threshold pulse to the second: your craft answered an automated call millennia in waiting."_ |
| `ins_opt_beacon_invitation`    | `city_contingency_transmitter`     | `silent_city`     | _"This dish deflected your survey craft the moment internal beat drift crossed the builders' safety notch."_                   |
| `ins_opt_steward_vigil`        | `city_transit_alcoves`             | `silent_city`     | _"One standardized watch-niche design repeated from highland ridge to ocean trench—centuries of service without ego."_         |
| `ins_opt_living_instruments`   | `basin_tide_glass_fronds`          | `arrival_basin`   | _"Part of a planet-wide biosphere evolved inside the standing wave, opening wherever local phase stays locked."_               |
| `ins_opt_living_instruments`   | `basin_chime_shell_echo`           | `arrival_basin`   | _"Even the smallest coastal grazers ring at harmonics of the core chord, sounding the hollow shell beneath them."_             |

---

## Content-graph validator pre-check (`tools/validators/content-graph.ts`)

Verified across both staged subsets (Arrival Basin M2 draft; Chain 1 M3 vertical slice) and the
complete 90-discovery, 12-pattern, 10-puzzle, 23-insight planet-wide bundle:

- **0 errors:**
  - All 141 IDs (`6` regions + `90` discoveries + `12` patterns + `10` puzzles + `23` insights) are
    globally unique lowercase `snake_case` (`<= 64` chars).
  - All 6 prerequisite edges (`ruins_deep_signal_clarity`, `city_steady_fundamental_bar`,
    `expanse_trench_signal_surge`, `expanse_root_beat_offset`, `fracture_beat_interference_hum`,
    `hollow_internal_drift_meter` → `basin_subterranean_hum`) are depth-1, acyclic and 100%
    reachable from `basin_subterranean_hum` (0 prerequisites).
  - All 23 insights have `>= 1` reachable `connection` or `solution` trigger (zero duplicate
    connection members, zero missing references).
- **0 warnings (`--strict` clean):**
  - `0` `told-not-deduced` warnings: zero `observation`-only insights anywhere in the game.
  - `0` `unused-pattern` and `0` `lonely-pattern` warnings: every pattern has `4–6` supporting
    discoveries in Chain 1 and `7–21` across the full game.
  - `0` `isolated-discovery` warnings: every one of the 90 discoveries reveals `>= 1` pattern and
    integrates into the regional reasoning network.
