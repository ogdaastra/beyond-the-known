> ⚠️ **Spoilers.** Names discoveries and describes mechanisms in the Arrival Basin.

# Arrival Basin placement and sightlines

Where the Arrival Basin's 13 first-chain discoveries, its signals, its mechanism and its grazers sit,
and what can be seen from where. [FOCUS_AREA_BRIEF.md](FOCUS_AREA_BRIEF.md) replaces the western pool
described here with an open sea.

---

## 1. Frame of reference

- **Axes:** Right-handed metres, `+X` east, `+Y` up, `−Z` north, `Y = 0` reference sea datum.
- **Basin blockout envelope:** Four 128 m tiles (`-1,-1`, `0,-1`, `-1,0`, `0,0`) covering
  `X ∈ [−128, 128] m`, `Z ∈ [−128, 128] m`.
- **Player spawn:** `[16, 8, 80]` on the flat southern arrival terrace, facing north (`−Z`) down
  the stepped bowl.
- **Authored water target (`public/streamed/world.json`):** Surface at `Y = 0 m` across the western
  pool (`X ∈ [−96, 16] m`, `Z ∈ [−80, 48] m`), with shallow wading shelves (`0 m` to `−2 m`) along
  its eastern/southern rim and a `−7 m` dive pocket centred near `[−48, −7, −32]`.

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

| #   | Discovery ID               | Zone | `[X, Y, Z]` (m)    | Radius (m) | Trigger     | Prop / landmark                                                           |
| --- | -------------------------- | ---- | ------------------ | ---------: | ----------- | ------------------------------------------------------------------------- |
| 1   | `basin_silent_craft`       | A    | `[24, 8.00, 84]`   |          6 | `scan`      | Small intact landing craft resting flat on the southern arrival pad       |
| 2   | `basin_compact_horizon`    | A    | `[64, 25.00, 64]`  |         10 | `proximity` | Open southeastern ridge overlook (`+17 m` above spawn) with low parapet   |
| 3   | `basin_split_blade_arches` | A    | `[8, 6.00, 48]`    |          6 | `scan`      | Concentric leaning split-blade stone piers (`1:2`, `2:3` spacing)         |
| 4   | `basin_dry_channels`       | A    | `[-8, 3.13, 28]`   |          5 | `scan`      | Dry stepped stone sluice trench cut down-slope toward the pool lip        |
| 5   | `basin_subterranean_hum`   | A    | `[0, 2.75, 12]`    |          8 | `listen`    | Recessed stone floor acoustic vent at the centre of the lower dry terrace |
| 6   | `basin_hollow_sounding`    | A    | `[20, 4.19, 4]`    |          5 | `scan`      | Exposed flat basalt sounding slab east of the central vent                |
| 7   | `basin_gravity_reading`    | A    | `[32, 17.50, -24]` |          5 | `scan`      | Plumb-line stone datum post atop the eastern headland knoll               |
| 8   | `basin_radial_tide_pools`  | B    | `[-20, 0.19, 12]`  |          6 | `proximity` | Rock-rimmed shallow pool at `Y ≈ 0 m` with a vertical floor vent          |
| 9   | `basin_tide_glass_fronds`  | B    | `[-16, -1.50, -8]` |          4 | `scan`      | Cluster of translucent 3-vane coastal stalks in `1.5 m` clear shallows    |
| 10  | `basin_chime_shell_echo`   | B    | `[-4, 1.50, -24]`  |          5 | `listen`    | Low weathered stone shelf (`8 m` east of pool) grazed by small shells     |
| 11  | `basin_uncorroded_alloy`   | B    | `[-12, 1.25, -40]` |          4 | `scan`      | Wave-worn basalt block inlaid with a crisp brushed-alloy lip (`#B78962`)  |
| 12  | `basin_coastal_glyphs`     | B    | `[-22, 1.19, -52]` |          3 | `read`      | Carved stone plinth (`4 m` SE of aperture) showing notched interval bars  |
| 13  | `basin_sealed_aperture`    | B    | `[-26, 1.13, -56]` |          4 | `interact`  | Three waist-high stone-and-alloy pillars flanking a recessed floor hatch  |

---

## 3. Sightlines

Landmarks, sound and light invite the player on. There are no objective markers.

| From observer position                     | What is in view                                                                                                                                                                                                                                                         | What stays open                                                                                                    |
| ------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| **1. Spawn `[16, 8, 80]` (looking `−Z`)**  | `basin_split_blade_arches` (`[8, 6, 48]`, `33 m` ahead) framing the glint of the `Y = 0` pool surface beyond, plus `basin_silent_craft` (`9 m` right).                                                                                                                  | No ridge higher than `Y = +7 m` between `Z = 80` and `Z = 40` along `X ∈ [−8, +24]`; at least a third is open sky. |
| **2. Split-blade arches `[8, 6, 48]`**     | `basin_dry_channels` (`[-8, 3.13, 28]`) leading the eye directly down to `basin_radial_tide_pools` (`[-20, 0.19, 12]`) and the eastern headland (`[32, 17.5, -24]`).                                                                                                    | The pier gap sits slightly west toward the water, not in a centred corridor.                                       |
| **3. SE Overlook `[64, 25, 64]`**          | Full amphitheatre overview of the basin bowl **plus** two distinct distant horizon silhouettes (`> 150 m` outside the walkable rim): staggered tall fins to the north-northwest (`silent_city`) and a pale diagonal cleft ridge to the east-northeast (`the_fracture`). | The western sea horizon is open and quiet, so the two distant silhouettes contrast cleanly against sky haze.       |
| **4. East Headland `[32, 17.5, -24]`**     | Direct downward view into the clear `−7 m` deep pool pocket (`[-48, -7, -32]`) and across to `basin_sealed_aperture` (`[-26, 1.13, -56]`), letting the player spot submerged stonework from dry land before diving.                                                     | No tall sea-wall along `X = −16`, so the water shows from the eastern headland.                                    |
| **5. Aperture Terrace `[-26, 1.13, -56]`** | Both `basin_coastal_glyphs` (`[-22, 1.19, -52]`, within `6 m` single turn of camera) and `basin_split_blade_arches` up-slope (`[8, 6, 48]`), plus submerged stonework continuing unbroken down into `[-48, -7, -32]`.                                                   | `basin_coastal_glyphs` stands apart from the pillars but is visible from the same standing spot.                   |

---

## 4. Signals, mechanism and grazers

1. **Signals:**
   - _Surface:_ a continuous low-frequency source at `[0, 1.5, 12]` (`basin_subterranean_hum`) with a
     slow beat of about 12 seconds. It is soft across the lower terrace and strongest when aimed at.
   - _Submerged:_ a second, stronger and cleaner harmonic source on the sea bed, louder below the
     surface. It rewards players who try the receiver under water and leads on to `submerged_ruins`.
2. **Mechanism:** three pillars at `[-26, 1.13, -56]` (`basin_sealed_aperture` /
   `puz_basin_upper_conduit`), each cycling through `1`, `2`, `3`, `4`. Matching `1 : 2 : 3` shifts the
   hatch recess, sounds a sustained triad and lights a steady inset bar, whatever the player knows.
3. **Grazers:** `basin_chime_shell` lives along the weathered shelf around `[-4, 1.5, -24]`
   (`X ∈ [−12, +4]`, `Z ∈ [−34, −14]`, dry ground above `Y = +0.5 m`), so players walking the eastern
   shore meet its reaction and its echo.
