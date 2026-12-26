> ⚠️ **Spoilers.** Names discoveries and describes mechanisms in the Arrival Basin.

# Arrival Basin placement

What every part of the Arrival Basin is for, and where its finds are. The land itself is made by
`tools/terrain/land/basin.ts`.

---

## 1. Frame of reference

- **Axes:** Right-handed metres, `+X` east, `+Y` up, `−Z` north, `Y = 0` at the surface of the sea.
- **Extent:** `X ∈ [−384, 128]`, `Z ∈ [−128, 384]`, sixteen tiles of 128 m. Four times the area of the
  first version.
- **Player spawn:** `[16, 8, 80]` on the landing, facing the bay in the north.

Dark hard rock lies over pale soft rock all through it. Water and weather have worked in underneath, and
that is where the caves, the overhangs and the fallen blocks are. Rain falls on the hill in the south,
gathers in a tarn, and leaves it two ways: down a gorge past the landing to the bay, and through a hole
under the pavement to a drowned pit.

---

## 2. Why anybody would go there

| Where                | Around        | What it is for                                                                             |
| -------------------- | ------------- | ------------------------------------------------------------------------------------------ |
| Landing and terrace  | `[16, 80]`    | Level ground for a first home, slate and horn plant close by, a dry overhang behind it     |
| Bay and beach        | `[−50, 30]`   | Glass sand and salt, an easy first swim, the shallow way in for a vehicle                  |
| Gorge                | `[−20, 110]`  | Shortcut inland out of the wind, fresh water, a natural bridge over it                     |
| Hill                 | `[30, 320]`   | The widest view there is, a ledge round the outside, a stream inside                       |
| Meadow and tarn      | `[−60, 220]`  | Quiet open ground, wet plants, a dry room behind a waterfall                               |
| Pavement and hollows | `[−110, 130]` | Shelter from the wind in wooded hollows, cracks to hide in, a way down to the stream below |
| Drowned pit          | `[−130, 40]`  | Way from the high ground to the sea cave without going round                               |
| Ash flats            | `[−230, 230]` | A long quiet walk, clay and tin, wrecks to salvage                                         |
| Fins                 | `[−300, 200]` | Corridors out of the storm, and a way to the top of the tallest for whoever looks          |
| Garden               | `[−310, 330]` | A hollow that the ash never reaches: warm, damp and full of things to gather               |
| West cliffs          | `[−350, 140]` | Sea views, caves behind a ledge, a cove that only shows from the water                     |
| Headland             | `[−160, −50]` | The one large old place of the region                                                      |
| East ridge           | `[100, 60]`   | The road to the city, a windy tunnel under it, a slot out of every wind                    |
| Long strand          | `[60, −20]`   | A beach to follow for as long as anybody likes, dunes, tide pools, a cave at the end       |

---

## 3. The ten places

Finds lie in ten places in half a kilometre, unevenly spread. Most of the land has none. Nothing marks
them: no ring of stones, no trail, no glow, no pointer on screen. What gives each one away is part of it.

| Place               | Around            | Size          | Finds                                                                                                                                                                                                      | What gives it away                                     |
| ------------------- | ----------------- | ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| Survey craft        | `[24, 8, 84]`     | One thing     | `basin_silent_craft`                                                                                                                                                                                       | It stands beside the landing                           |
| Summit of the hill  | `[30, 51, 339]`   | One post      | `basin_compact_horizon`, `basin_gravity_reading`                                                                                                                                                           | A flat top with something upright on it                |
| Headland hall       | `[−150, 4, −60]`  | Many rooms    | `basin_split_blade_arches`, `basin_dry_channels`, `basin_subterranean_hum`, `basin_hollow_sounding`, `basin_uncorroded_alloy`, `basin_coastal_glyphs`, `basin_sealed_aperture`, `basin_northern_rim_datum` | Straight edges in a cliff that has none, and a low hum |
| Peg board           | `[4, −3, 1]`      | One stone     | `basin_watch_pegs`                                                                                                                                                                                         |
| Breathing cave      | `[108, 1, −53]`   | A cave        | `basin_radial_tide_pools`, `basin_tide_glass_fronds`, `basin_chime_shell_echo`, `basin_night_prints`                                                                                                       | The water in it rises and falls when the sea is still  |
| Ribs in the bay     | `[−45, −16, −82]` | A small ruin  | `basin_sunken_rib_arch`, `basin_submerged_vent_flute`, `basin_seabed_resonator`, `basin_pit_seat`                                                                                                          | Dark shapes on pale sand, then a hole                  |
| Cut in the ridge    | `[104, 8, 100]`   | One wall      | `basin_east_passage_fluting`                                                                                                                                                                               | The wind changes its note there                        |
| Fissure in the west | `[−300, 13, 132]` | One crack     | `basin_west_ridge_vent`                                                                                                                                                                                    | A sound from bare rock                                 |
| Dry gallery         | `[−103, 9, 170]`  | One small box | `basin_empty_case`, and `basin_silver_lines` on the way                                                                                                                                                    | Lights that gather over the ferns at night             |
| Wreck on the flats  | `[−260, 245]`     | Some wreckage | Salvage and materials                                                                                                                                                                                      | A mast that stands where nothing else does             |

The animals have finds of their own and are wherever they live.

---

## 4. The headland hall

1. **Ways in:** down the well from the top, in at the open front over the water, up from the dock, and
   by a crawl from the sea cave to the west of it.
2. **Mechanism:** three pillars at `[−127, 1.6, −50.4]` (`basin_sealed_aperture` /
   `puz_basin_upper_conduit`), each cycling through `1`, `2`, `3`, `4`. Matching `1 : 2 : 3` shifts the
   recess, sounds a sustained triad and lights a steady inset bar, whatever the player knows.
3. **The way north** is open water from the first day. Nothing in the hall has to be solved to swim there.
