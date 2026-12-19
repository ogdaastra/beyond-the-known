> ⚠️ **SPOILERS.** This file names discoveries and describes mechanisms. Creative director:
> stop reading here unless you want parts of the Arrival Basin spoiled.

# Arrival Basin discovery placement and sightline brief

For agents only (coordinator relabel: discovery IDs, props and mechanism details are spoilers). Specifies where Arrival Basin's 13
first-chain discovery targets, signal sources, physical mechanism and wildlife grazing zone sit on
the D-020 world grid, and which sightlines must stay clear across Agent 2's terrain pass
(`T-M2-A2-01`, `T-M2-A2-02`, `T-M2-A2-04`) and Agent 5's gameplay hooks (`T-M2-A5-03`,
`T-M2-A5-04`, `T-M2-A5-05`).

_Status: v1 (M2, T-M2-A3-01). Sampled directly against `content/regions/arrival_basin.json`,
`public/streamed/world.json`, `tools/world-editor/blockout/basin.ts` (#48), and
`docs/design/ART_DIRECTION.md`._

---

## 1. Coordinate conventions and reference frame (D-020)

- **Axes:** Right-handed metres, `+X` east, `+Y` up, `−Z` north, `Y = 0` reference sea datum.
- **Basin blockout envelope:** Four 128 m tiles (`-1,-1`, `0,-1`, `-1,0`, `0,0`) covering
  `X ∈ [−128, 128] m`, `Z ∈ [−128, 128] m`.
- **Player spawn:** `[16, 8, 80]` on the flat southern arrival terrace, facing north (`−Z`) down
  the stepped bowl.
- **Authored water target (`public/streamed/world.json`):** Surface at `Y = 0 m` across the western
  pool (`X ∈ [−96, 16] m`, `Z ∈ [−80, 48] m`), with shallow wading shelves (`0 m` to `−2 m`) along
  its eastern/southern rim and a `−7 m` dive pocket centred near `[−48, −7, −32]`.
- **Terrain flexibility note for `@A2`:** Coordinates below are feet/surface positions sampled on
  the #48 blockout. As `T-M2-A2-02` refines terrain heights and `T-M2-A2-01` shapes water bodies,
  `X/Z` positions may shift by `±8 m` and `Y` should track `WorldService.heightAt(x, z)` so long as
  the **zone relationships** and **sightline rules** in Section 3 hold.

---

## 2. Spatial zones and placement table (13 basin targets)

Arrival Basin divides into two pacing zones corresponding to the player's natural descent from
`Y = +8 m` (spawn) down to `Y = 0 m` (shoreline and pool):

- **Zone A — Upper Rim & Arrival Terrace (`Z ∈ [−28, +92]`, `Y = +2.5 m` to `+25 m`, 7 targets):**
  Dry walking surfaces teaching scanning, listening with the signal receiver, and reading horizon
  silhouettes without time pressure.
- **Zone B — Tidal Shelf & Northern Shore (`Z ∈ [−60, +16]`, `Y = −1.5 m` to `+2 m`, 6 targets):**
  Shallow water edge, living flora/fauna cues, carved ratio markers, and one three-pillar physical
  mechanism beside the deep pool pocket.

| #   | Discovery ID               | Zone | Blockout `[X, Y, Z]` (m) | Radius (m) | Trigger     | Physical prop / landmark marker (for `@A2` / `@A4`)                       | Gameplay hook (for `@A5`)                                             |
| --- | -------------------------- | ---- | ------------------------ | ---------: | ----------- | ------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| 1   | `basin_silent_craft`       | A    | `[24, 8.00, 84]`         |          6 | `scan`      | Small intact landing craft resting flat on the southern arrival pad       | Static collider + `ScannerSystem` target                              |
| 2   | `basin_compact_horizon`    | A    | `[64, 25.00, 64]`        |         10 | `proximity` | Open southeastern ridge overlook (`+17 m` above spawn) with low parapet   | Proximity volume (`radius: 10`) when looking out across the rim       |
| 3   | `basin_split_blade_arches` | A    | `[8, 6.00, 48]`          |          6 | `scan`      | Concentric leaning split-blade stone piers (`1:2`, `2:3` spacing)         | Kit/landmark collider + `ScannerSystem` target                        |
| 4   | `basin_dry_channels`       | A    | `[-8, 3.13, 28]`         |          5 | `scan`      | Dry stepped stone sluice trench cut down-slope toward the pool lip        | Terrain/kit channel + `ScannerSystem` target                          |
| 5   | `basin_subterranean_hum`   | A    | `[0, 2.75, 12]`          |          8 | `listen`    | Recessed stone floor acoustic vent at the centre of the lower dry terrace | `InteractionSystem` (`listen`) + primary `SignalReceiver` source      |
| 6   | `basin_hollow_sounding`    | A    | `[20, 4.19, 4]`          |          5 | `scan`      | Exposed flat basalt sounding slab east of the central vent                | `ScannerSystem` target (returns deep echo readout)                    |
| 7   | `basin_gravity_reading`    | A    | `[32, 17.50, -24]`       |          5 | `scan`      | Plumb-line stone datum post atop the eastern headland knoll               | `ScannerSystem` target                                                |
| 8   | `basin_radial_tide_pools`  | B    | `[-20, 0.19, 12]`        |          6 | `proximity` | Rock-rimmed shallow pool at `Y ≈ 0 m` with a vertical floor vent          | Proximity volume at water's edge                                      |
| 9   | `basin_tide_glass_fronds`  | B    | `[-16, -1.50, -8]`       |          4 | `scan`      | Cluster of translucent 3-vane coastal stalks in `1.5 m` clear shallows    | `ScannerSystem` target reachable while wading or shallow swimming     |
| 10  | `basin_chime_shell_echo`   | B    | `[-4, 1.50, -24]`        |          5 | `listen`    | Low weathered stone shelf (`8 m` east of pool) grazed by small shells     | `InteractionSystem` (`listen`) / wildlife grazing zone (`T-M2-A5-05`) |
| 11  | `basin_uncorroded_alloy`   | B    | `[-12, 1.25, -40]`       |          4 | `scan`      | Wave-worn basalt block inlaid with a crisp brushed-alloy lip (`#B78962`)  | `ScannerSystem` target                                                |
| 12  | `basin_coastal_glyphs`     | B    | `[-22, 1.19, -52]`       |          3 | `read`      | Carved stone plinth (`4 m` SE of aperture) showing notched interval bars  | `InteractionSystem` (`read`)                                          |
| 13  | `basin_sealed_aperture`    | B    | `[-26, 1.13, -56]`       |          4 | `interact`  | Three waist-high stone-and-alloy pillars flanking a recessed floor hatch  | `InteractionSystem` (`interact`) + 3-state mechanism (`T-M2-A5-04`)   |

---

## 3. Sightline and framing rules (for Agent 2 & Agent 4)

Per `DESIGN_PILLARS.md` Pillar 5 (_no objective markers; landmarks, sound and light invite_) and
`ART_DIRECTION.md` (_three-scale composition: 2 m foreground edge, 8–30 m traversable opening,
100 m+ interrupted skyline, one-third quiet horizon_), terrain sculpting must preserve five exact
lines of sight:

| From observer position                     | Must clearly see                                                                                                                                                                                                                                                        | Must NOT obscure or clutter                                                                                              |
| ------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| **1. Spawn `[16, 8, 80]` (looking `−Z`)**  | `basin_split_blade_arches` (`[8, 6, 48]`, `33 m` ahead) framing the glint of the `Y = 0` pool surface beyond, plus `basin_silent_craft` (`9 m` right).                                                                                                                  | Do not place a ridge higher than `Y = +7 m` between `Z = 80` and `Z = 40` along `X ∈ [−8, +24]`; keep `≥ 33%` open sky.  |
| **2. Split-blade arches `[8, 6, 48]`**     | `basin_dry_channels` (`[-8, 3.13, 28]`) leading the eye directly down to `basin_radial_tide_pools` (`[-20, 0.19, 12]`) and the eastern headland (`[32, 17.5, -24]`).                                                                                                    | Avoid centred symmetrical corridors of lights; offset the pier gap slightly west toward the water.                       |
| **3. SE Overlook `[64, 25, 64]`**          | Full amphitheatre overview of the basin bowl **plus** two distinct distant horizon silhouettes (`> 150 m` outside the walkable rim): staggered tall fins to the north-northwest (`silent_city`) and a pale diagonal cleft ridge to the east-northeast (`the_fracture`). | Keep the western sea horizon open and quiet so the two distant silhouettes contrast cleanly against sky haze.            |
| **4. East Headland `[32, 17.5, -24]`**     | Direct downward view into the clear `−7 m` deep pool pocket (`[-48, -7, -32]`) and across to `basin_sealed_aperture` (`[-26, 1.13, -56]`), letting the player spot submerged stonework from dry land before diving.                                                     | Do not raise a tall sea-wall along `X = −16` that hides the pool surface from the eastern headland.                      |
| **5. Aperture Terrace `[-26, 1.13, -56]`** | Both `basin_coastal_glyphs` (`[-22, 1.19, -52]`, within `6 m` single turn of camera) and `basin_split_blade_arches` up-slope (`[8, 6, 48]`), plus submerged stonework continuing unbroken down into `[-48, -7, -32]`.                                                   | Keep `basin_coastal_glyphs` physically separate from the pillars (no UI tether) but visible from the same standing spot. |

---

## 4. Gameplay hook notes (for Agent 5)

All M2 mechanisms and signals follow **D-006 (hard rule 8: knowledge never gates mechanisms)** and
**D-019 (no combat; environmental danger only)**:

1. **Signal receiver sources (`T-M2-A5-03`):**
   - _Surface anchor source:_ Place a continuous low-frequency source at `[0, 1.5, 12]`
     (`basin_subterranean_hum`) with a slow ~12-second amplitude beat modulation. Audible softly
     across the lower terrace; directional strength peaks when aiming at `[0, 1.5, 12]`.
   - _Submerged anchor source:_ Place a second, **stronger and cleaner** harmonic source in the
     deep pool pocket at `[-48, -7.0, -32]` (`1.5×` amplitude when submerged below `Y = -1 m`),
     rewarding players who test the receiver while swimming/diving (`T-M2-A5-02`) and preparing the
     M3 transition into `submerged_ruins`.
2. **Environmental mechanism target (`T-M2-A5-04`):**
   - At `[-26, 1.13, -56]` (`basin_sealed_aperture` / `puz_basin_upper_conduit`), stage three
     cyclable pillars (each cycling through states `1`, `2`, `3`, `4` on `interact`).
   - Matching the `1 : 2 : 3` state alignment immediately triggers the solved state (physical hatch
     recess shift + sustained triad chord + steady luminous inset bar readable in monochrome +
     captions), **without** checking any discovery or insight flag.
3. **Wildlife wander & reaction zone (`T-M2-A5-05`):**
   - Stage the first harmless species (`basin_chime_shell`, detailed in `T-M2-A3-02`) along the
     weathered stone shelf around `[-4, 1.5, -24]` (`X ∈ [−12, +4]`, `Z ∈ [−34, −14]`, dry ground
     above `Y = +0.5 m`), so players walking along the eastern shore naturally encounter its
     proximity reaction and chime echo.
