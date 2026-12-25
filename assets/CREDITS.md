# Asset credits

Everything in this folder is self-made, CC0 or in the public domain. The original modular kit
uses hand-authored profiles and vertex colours. It contains no imported meshes,
images or textures.

| Asset                                    | Source                                                       | Author                                 | Licence   |
| ---------------------------------------- | ------------------------------------------------------------ | -------------------------------------- | --------- |
| `models/modular/*.glb`                   | tools/asset-pipeline/kit.ts                                  | Beyond the Known                       | Self-made |
| `models/placeholder/chime-shell.glb`     | tools/asset-pipeline/wildlife.ts                             | Beyond the Known                       | Self-made |
| `models/placeholder/chime-shell-far.glb` | tools/asset-pipeline/wildlife.ts                             | Beyond the Known                       | Self-made |
| `models/placeholder/basin.glb`           | tools/asset-pipeline/basin.ts                                | Beyond the Known                       | Self-made |
| `textures/coast-grain.ktx2`              | https://polyhaven.com/a/coast_sand_01                        | Rob Tuytel                             | CC0       |
| `textures/coast-rock.ktx2`               | https://polyhaven.com/a/rock_boulder_dry                     | Dimitrios Savva and Rico Cilliers      | CC0       |
| `textures/coast-vane.ktx2`               | https://polyhaven.com/a/cheiridopsis_succulent               | James Ray Cock and Jenelle van Heerden | CC0       |
| `textures/basin-sky.ktx2`                | https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky | Greg Zaal and Jarod Guest              | CC0       |
| `textures/title-bay.webp`                | Picture taken in the game itself, 2560 × 1440                | Beyond the Known                       | Self-made |

The [coastal import](../tools/asset-pipeline/coast.py) adapts the 1k diffuse scans and
HDR panorama under the [Poly Haven dedication](https://polyhaven.com/license).

## Exposed faces

| Asset                        | Source                                      | Author                                                | Licence |
| ---------------------------- | ------------------------------------------- | ----------------------------------------------------- | ------- |
| `textures/coast-cliff.ktx2`  | https://polyhaven.com/a/cliff_side          | James Ray Cock, Jenelle van Heerden and Dario Barresi | CC0     |
| `textures/coast-gravel.ktx2` | https://polyhaven.com/a/rocky_trail         | Amal Kumar                                            | CC0     |
| `models/shelf-rock.glb`      | https://polyhaven.com/a/coast_land_rocks_03 | Rob Tuytel and Rico Cilliers                          | CC0     |

The story carvings in `src/rendering/materials/story-kit.ts` use the three
CC0 assets coast-rock, coast-cliff and shelf-rock with original cut profiles made for this game.

## Basin audio

| Asset                    | Source                                                            | Author        | Licence |
| ------------------------ | ----------------------------------------------------------------- | ------------- | ------- |
| `audio/basin-air.ogg`    | https://opengameart.org/content/wind                              | IgnasD        | CC0     |
| `audio/basin-surf.ogg`   | https://opengameart.org/content/beach-ocean-waves                 | jasinski      | CC0     |
| `audio/basin-deep.ogg`   | https://opengameart.org/content/underwater-or-space-engine-rumble | gmason        | CC0     |
| `audio/dive-bubbles.ogg` | https://bigsoundbank.com/water-bubble-2-s0183.html                | Joseph Sardin | CC0     |
| `audio/dive-surface.ogg` | https://bigsoundbank.com/splash-small-2-s1530.html                | Joseph Sardin | CC0     |
| `audio/dive-breath.ogg`  | https://bigsoundbank.com/man-breathing-s2195.html                 | Joseph Sardin | CC0     |

The shoreline foam mask is self-made at load time in
`src/rendering/materials/strand.ts`. It uses no source photographs.

## Recordings

Every sound of something that exists on Earth is a recording of the real thing. These lists are
written by `npx tsx tools/sound/cut.ts`, from the sources in `tools/sound/`. Change them there.

### The explorer and the water round them

<!-- recordings: body -->

<!-- end of body -->

### Animals

<!-- recordings: animals -->

<!-- end of animals -->

### Tools, materials, machines and vehicles

<!-- recordings: tools -->

| Asset                                      | Source                                                       | Author                                                     | Licence |
| ------------------------------------------ | ------------------------------------------------------------ | ---------------------------------------------------------- | ------- |
| `audio/recorded/tools/low-1.ogg`           | https://archive.org/details/GOLD_TAPE_19_20_Bells_Buzzers    | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/doorbell-1.ogg`      | https://archive.org/details/GOLD_TAPE_19_20_Bells_Buzzers    | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/bench-done-1.ogg`    | https://archive.org/details/GOLD_TAPE_19_20_Bells_Buzzers    | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/plate-done-1.ogg`    | https://archive.org/details/GOLD_TAPE_19_20_Bells_Buzzers    | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/denied-1.ogg`        | https://archive.org/details/GOLD_TAPE_19_20_Bells_Buzzers    | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/buzz-twice-1.ogg`    | https://archive.org/details/GOLD_TAPE_19_20_Bells_Buzzers    | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/buzz-low-1.ogg`      | https://archive.org/details/GOLD_TAPE_19_20_Bells_Buzzers    | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/huge-door-1.ogg`     | https://archive.org/details/GOLD_TAPE_31_Doors               | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/car-shut-1.ogg`      | https://archive.org/details/GOLD_TAPE_31_Doors               | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/sliding-door-1.ogg`  | https://archive.org/details/GOLD_TAPE_31_Doors               | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/sliding-door-2.ogg`  | https://archive.org/details/GOLD_TAPE_31_Doors               | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/sliding-door-3.ogg`  | https://archive.org/details/GOLD_TAPE_31_Doors               | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/shutter-1.ogg`       | https://archive.org/details/GOLD_TAPE_31_Doors               | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/steel-doors-1.ogg`   | https://archive.org/details/GOLD_TAPE_31_Doors               | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/steel-doors-2.ogg`   | https://archive.org/details/GOLD_TAPE_31_Doors               | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/clamps-1.ogg`        | https://archive.org/details/GOLD_TAPE_31_Doors               | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/door-slam-1.ogg`     | https://archive.org/details/GOLD_TAPE_31_Doors               | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/car-latch-1.ogg`     | https://archive.org/details/GOLD_TAPE_31_Doors               | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/car-shut-soft-1.ogg` | https://archive.org/details/GOLD_TAPE_31_Doors               | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/heavy-door-1.ogg`    | https://archive.org/details/GOLD_TAPE_31_Doors               | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/lift-start-1.ogg`    | https://archive.org/details/GOLD_TAPE_32_Electricity         | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/lift-run-1.ogg`      | https://archive.org/details/GOLD_TAPE_32_Electricity         | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/lift-run-2.ogg`      | https://archive.org/details/GOLD_TAPE_32_Electricity         | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/lift-run-3.ogg`      | https://archive.org/details/GOLD_TAPE_32_Electricity         | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/lift-stop-1.ogg`     | https://archive.org/details/GOLD_TAPE_32_Electricity         | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/drain-1.ogg`         | https://archive.org/details/GOLD_TAPE_39_Miscellaneous       | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/motor-strider-1.ogg` | https://archive.org/details/GOLD_TAPE_40_Motors              | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/ascent-1.ogg`        | https://archive.org/details/GOLD_TAPE_45_Submarine_Effects   | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/depth-alarm-1.ogg`   | https://archive.org/details/GOLD_TAPE_45_Submarine_Effects   | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/detector-1.ogg`      | https://archive.org/details/GOLD_TAPE_45_Submarine_Effects   | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/pulse-near-1.ogg`    | https://archive.org/details/GOLD_TAPE_45_Submarine_Effects   | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/pulse-deep-1.ogg`    | https://archive.org/details/GOLD_TAPE_45_Submarine_Effects   | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/survey-1.ogg`        | https://archive.org/details/GOLD_TAPE_45_Submarine_Effects   | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/motor-atlas-1.ogg`   | https://archive.org/details/GOLD_TAPE_45_Submarine_Effects   | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/motor-fails-1.ogg`   | https://archive.org/details/GOLD_TAPE_45_Submarine_Effects   | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/engine-stop-1.ogg`   | https://archive.org/details/GOLD_TAPE_45_Submarine_Effects   | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/motor-skimmer-1.ogg` | https://archive.org/details/GOLD_TAPE_45_Submarine_Effects   | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/craft-1.ogg`         | https://archive.org/details/GOLD_TAPE_45_Submarine_Effects   | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/room-1.ogg`          | https://archive.org/details/GOLD_TAPE_45_Submarine_Effects   | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/motor-dies-1.ogg`    | https://archive.org/details/GOLD_TAPE_45_Submarine_Effects   | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/motor-horizon-1.ogg` | https://archive.org/details/GOLD_TAPE_45_Submarine_Effects   | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/battery-1.ogg`       | https://archive.org/details/GOLD_TAPE_45_Submarine_Effects   | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/motor-start-1.ogg`   | https://archive.org/details/GOLD_TAPE_45_Submarine_Effects   | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/engine-start-1.ogg`  | https://archive.org/details/GOLD_TAPE_45_Submarine_Effects   | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/hatch-1.ogg`         | https://archive.org/details/GOLD_TAPE_45_Submarine_Effects   | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/ship-hatch-1.ogg`    | https://archive.org/details/GOLD_TAPE_45_Submarine_Effects   | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/planter-1.ogg`       | https://archive.org/details/GOLD_TAPE_53_54_Water            | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/oxygen-1.ogg`        | https://archive.org/details/Red_Library_Air_Industry         | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/gas-1.ogg`           | https://archive.org/details/Red_Library_Air_Industry         | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/air-blast-1.ogg`     | https://archive.org/details/Red_Library_Air_Industry         | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/air-long-1.ogg`      | https://archive.org/details/Red_Library_Air_Industry         | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/full-1.ogg`          | https://archive.org/details/Red_Library_Bells_Horns_Whistles | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/lab-done-1.ogg`      | https://archive.org/details/Red_Library_Bells_Horns_Whistles | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/bar-1.ogg`           | https://archive.org/details/Red_Library_Bells_Horns_Whistles | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/shop-bell-1.ogg`     | https://archive.org/details/Red_Library_Bells_Horns_Whistles | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/door-creak-1.ogg`    | https://archive.org/details/Red_Library_Creaks               | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/door-creak-2.ogg`    | https://archive.org/details/Red_Library_Creaks               | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/door-creak-3.ogg`    | https://archive.org/details/Red_Library_Creaks               | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/stone-held-1.ogg`    | https://archive.org/details/Red_Library_Foley_Props_1        | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/stone-held-2.ogg`    | https://archive.org/details/Red_Library_Foley_Props_1        | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/stone-held-3.ogg`    | https://archive.org/details/Red_Library_Foley_Props_1        | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/stone-turn-1.ogg`    | https://archive.org/details/Red_Library_Foley_Props_1        | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/crystal-1.ogg`       | https://archive.org/details/Red_Library_Foley_Props_1        | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/crystal-2.ogg`       | https://archive.org/details/Red_Library_Foley_Props_1        | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/crystal-3.ogg`       | https://archive.org/details/Red_Library_Foley_Props_1        | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/glass-tap-1.ogg`     | https://archive.org/details/Red_Library_Foley_Props_1        | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/stow-1.ogg`          | https://archive.org/details/Red_Library_Foley_Props_1        | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/stow-2.ogg`          | https://archive.org/details/Red_Library_Foley_Props_1        | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/stow-3.ogg`          | https://archive.org/details/Red_Library_Foley_Props_1        | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/wrapper-1.ogg`       | https://archive.org/details/Red_Library_Foley_Props_2        | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/sprinkle-1.ogg`      | https://archive.org/details/Red_Library_Foley_Props_2        | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/cloth-down-1.ogg`    | https://archive.org/details/Red_Library_Foley_Props_2        | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/brush-1.ogg`         | https://archive.org/details/Red_Library_Foley_Props_2        | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/snip-1.ogg`          | https://archive.org/details/Red_Library_Foley_Props_2        | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/snip-2.ogg`          | https://archive.org/details/Red_Library_Foley_Props_2        | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/snip-3.ogg`          | https://archive.org/details/Red_Library_Foley_Props_2        | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/plant-1.ogg`         | https://archive.org/details/Red_Library_Foley_Props_3        | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/plant-2.ogg`         | https://archive.org/details/Red_Library_Foley_Props_3        | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/plant-3.ogg`         | https://archive.org/details/Red_Library_Foley_Props_3        | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/capstan-1.ogg`       | https://archive.org/details/Red_Library_Foley_Props_3        | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/sail-fold-1.ogg`     | https://archive.org/details/Red_Library_Foley_Props_3        | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/sail-open-1.ogg`     | https://archive.org/details/Red_Library_Foley_Props_3        | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/crackle-1.ogg`       | https://archive.org/details/Red_Library_Foley_Props_4        | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/tape-rip-1.ogg`      | https://archive.org/details/Red_Library_Foley_Props_4        | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/nutshell-1.ogg`      | https://archive.org/details/Red_Library_Foley_Props_4        | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/nutshell-2.ogg`      | https://archive.org/details/Red_Library_Foley_Props_4        | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/nutshell-3.ogg`      | https://archive.org/details/Red_Library_Foley_Props_4        | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/nutshell-open-1.ogg` | https://archive.org/details/Red_Library_Foley_Props_4        | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/stone-small-1.ogg`   | https://archive.org/details/Red_Library_Foley_Props_4        | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/stone-small-2.ogg`   | https://archive.org/details/Red_Library_Foley_Props_4        | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/stone-small-3.ogg`   | https://archive.org/details/Red_Library_Foley_Props_4        | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/stone-small-4.ogg`   | https://archive.org/details/Red_Library_Foley_Props_4        | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/sail-air-1.ogg`      | https://archive.org/details/Red_Library_Foley_Props_5        | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/sail-air-2.ogg`      | https://archive.org/details/Red_Library_Foley_Props_5        | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/cork-1.ogg`          | https://archive.org/details/Red_Library_Foley_Props_5        | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/metal-door-1.ogg`    | https://archive.org/details/Red_Library_Impacts              | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/footfall-1.ogg`      | https://archive.org/details/Red_Library_Impacts              | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/footfall-2.ogg`      | https://archive.org/details/Red_Library_Impacts              | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/footfall-3.ogg`      | https://archive.org/details/Red_Library_Impacts              | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/footfall-4.ogg`      | https://archive.org/details/Red_Library_Impacts              | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/thump-1.ogg`         | https://archive.org/details/Red_Library_Impacts              | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/thump-2.ogg`         | https://archive.org/details/Red_Library_Impacts              | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/thump-3.ogg`         | https://archive.org/details/Red_Library_Impacts              | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/pump-hand-1.ogg`     | https://archive.org/details/Red_Library_Machines_1           | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/pump-electric-1.ogg` | https://archive.org/details/Red_Library_Machines_1           | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/latch-1.ogg`         | https://archive.org/details/Red_Library_Machines_2           | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/latch-2.ogg`         | https://archive.org/details/Red_Library_Machines_2           | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/latch-3.ogg`         | https://archive.org/details/Red_Library_Machines_2           | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/latch-4.ogg`         | https://archive.org/details/Red_Library_Machines_2           | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/recorder-on-1.ogg`   | https://archive.org/details/Red_Library_Machines_2           | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/recorder-off-1.ogg`  | https://archive.org/details/Red_Library_Machines_2           | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/fan-start-1.ogg`     | https://archive.org/details/Red_Library_Machines_2           | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/zip-open-1.ogg`      | https://archive.org/details/Red_Library_Machines_2           | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/zip-shut-1.ogg`      | https://archive.org/details/Red_Library_Machines_2           | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/tongs-1.ogg`         | https://archive.org/details/Red_Library_Metal                | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/tongs-2.ogg`         | https://archive.org/details/Red_Library_Metal                | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/tongs-3.ogg`         | https://archive.org/details/Red_Library_Metal                | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/squeak-1.ogg`        | https://archive.org/details/Red_Library_Metal                | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/squeak-2.ogg`        | https://archive.org/details/Red_Library_Metal                | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/squeak-3.ogg`        | https://archive.org/details/Red_Library_Metal                | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/metal-held-1.ogg`    | https://archive.org/details/Red_Library_Metal                | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/metal-held-2.ogg`    | https://archive.org/details/Red_Library_Metal                | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/metal-held-3.ogg`    | https://archive.org/details/Red_Library_Metal                | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/solar-1.ogg`         | https://archive.org/details/Red_Library_Sci-Fi               | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/ratchet-1.ogg`       | https://archive.org/details/Red_Library_Tools                | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/ratchet-2.ogg`       | https://archive.org/details/Red_Library_Tools                | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/ratchet-3.ogg`       | https://archive.org/details/Red_Library_Tools                | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/ratchet-spin-1.ogg`  | https://archive.org/details/Red_Library_Tools                | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/chisel-1.ogg`        | https://archive.org/details/Red_Library_Tools                | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/chisel-2.ogg`        | https://archive.org/details/Red_Library_Tools                | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/chisel-3.ogg`        | https://archive.org/details/Red_Library_Tools                | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/grinder-1.ogg`       | https://archive.org/details/Red_Library_Tools                | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/pick-1.ogg`          | https://archive.org/details/Red_Library_Tools                | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/pick-2.ogg`          | https://archive.org/details/Red_Library_Tools                | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/pick-3.ogg`          | https://archive.org/details/Red_Library_Tools                | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/pick-4.ogg`          | https://archive.org/details/Red_Library_Tools                | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/vent-rumble-1.ogg`   | https://archive.org/details/Red_Library_Water_1              | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/thermal-1.ogg`       | https://archive.org/details/Red_Library_Water_1              | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/sip-1.ogg`           | https://archive.org/details/Red_Library_Water_1              | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/sip-2.ogg`           | https://archive.org/details/Red_Library_Water_1              | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/sip-3.ogg`           | https://archive.org/details/Red_Library_Water_1              | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/gulp-1.ogg`          | https://archive.org/details/Red_Library_Water_1              | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/seethe-1.ogg`        | https://archive.org/details/Red_Library_Water_2              | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/seethe-2.ogg`        | https://archive.org/details/Red_Library_Water_2              | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/tank-1.ogg`          | https://archive.org/details/Red_Library_Water_2              | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/leak-1.ogg`          | https://archive.org/details/Red_Library_Water_2              | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/footfall-wet-1.ogg`  | https://archive.org/details/Red_Library_Water_2              | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/footfall-wet-2.ogg`  | https://archive.org/details/Red_Library_Water_2              | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/footfall-wet-3.ogg`  | https://archive.org/details/Red_Library_Water_2              | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/pour-1.ogg`          | https://archive.org/details/Red_Library_Water_2              | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/hiss-1.ogg`          | https://archive.org/details/SSE_Library_AIR                  | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/journal-1.ogg`       | https://archive.org/details/SSE_Library_BELLS                | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/ship-bell-1.ogg`     | https://archive.org/details/SSE_Library_BELLS                | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/anchor-1.ogg`        | https://archive.org/details/SSE_Library_BOATS                | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/servo-1.ogg`         | https://archive.org/details/SSE_Library_BOATS                | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/servo-2.ogg`         | https://archive.org/details/SSE_Library_BOATS                | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/servo-3.ogg`         | https://archive.org/details/SSE_Library_BOATS                | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/kneel-1.ogg`         | https://archive.org/details/SSE_Library_BOATS                | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/sonar-1.ogg`         | https://archive.org/details/SSE_Library_BOATS                | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/ballast-1.ogg`       | https://archive.org/details/SSE_Library_BOATS                | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/vent-burst-1.ogg`    | https://archive.org/details/SSE_Library_BOATS                | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/vent-settle-1.ogg`   | https://archive.org/details/SSE_Library_BOATS                | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/jets-1.ogg`          | https://archive.org/details/SSE_Library_BOATS                | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/blow-1.ogg`          | https://archive.org/details/SSE_Library_BOATS                | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/vent-long-1.ogg`     | https://archive.org/details/SSE_Library_BOATS                | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/motor-manta-1.ogg`   | https://archive.org/details/SSE_Library_BOATS                | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/grain-1.ogg`         | https://archive.org/details/SSE_Library_DIRT_SAND            | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/grain-2.ogg`         | https://archive.org/details/SSE_Library_DIRT_SAND            | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/grain-3.ogg`         | https://archive.org/details/SSE_Library_DIRT_SAND            | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/floodlight-1.ogg`    | https://archive.org/details/SSE_Library_ELECTRICITY          | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/fog-horn-1.ogg`      | https://archive.org/details/SSE_Library_HORNS                | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/horn-note-1.ogg`     | https://archive.org/details/SSE_Library_HORNS                | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/two-tone-1.ogg`      | https://archive.org/details/SSE_Library_HORNS                | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/slab-1.ogg`          | https://archive.org/details/SSE_Library_ICE                  | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/rivets-1.ogg`        | https://archive.org/details/SSE_Library_MACHINES             | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/turbine-1.ogg`       | https://archive.org/details/SSE_Library_MACHINES             | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/marker-1.ogg`        | https://archive.org/details/SSE_Library_MACHINES             | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/dock-1.ogg`          | https://archive.org/details/SSE_Library_MACHINES             | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/fabricator-1.ogg`    | https://archive.org/details/SSE_Library_MACHINES             | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/click-1.ogg`         | https://archive.org/details/SSE_Library_MECHANICAL           | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/click-2.ogg`         | https://archive.org/details/SSE_Library_MECHANICAL           | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/click-3.ogg`         | https://archive.org/details/SSE_Library_MECHANICAL           | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/click-4.ogg`         | https://archive.org/details/SSE_Library_MECHANICAL           | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/click-double-1.ogg`  | https://archive.org/details/SSE_Library_MECHANICAL           | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/fit-1.ogg`           | https://archive.org/details/SSE_Library_MECHANICAL           | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/cell-1.ogg`          | https://archive.org/details/SSE_Library_MECHANICAL           | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/breaker-1.ogg`       | https://archive.org/details/SSE_Library_MECHANICAL           | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/light-switch-1.ogg`  | https://archive.org/details/SSE_Library_MECHANICAL           | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/light-switch-2.ogg`  | https://archive.org/details/SSE_Library_MECHANICAL           | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/light-switch-3.ogg`  | https://archive.org/details/SSE_Library_MECHANICAL           | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/weights-1.ogg`       | https://archive.org/details/SSE_Library_METAL                | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/part-free-1.ogg`     | https://archive.org/details/SSE_Library_METAL                | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/scrape-1.ogg`        | https://archive.org/details/SSE_Library_METAL                | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/scrape-2.ogg`        | https://archive.org/details/SSE_Library_METAL                | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/scrape-3.ogg`        | https://archive.org/details/SSE_Library_METAL                | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/scrape-4.ogg`        | https://archive.org/details/SSE_Library_METAL                | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/claw-1.ogg`          | https://archive.org/details/SSE_Library_METAL                | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/barrel-1.ogg`        | https://archive.org/details/SSE_Library_METAL                | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/barrel-2.ogg`        | https://archive.org/details/SSE_Library_METAL                | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/barrel-3.ogg`        | https://archive.org/details/SSE_Library_METAL                | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/barrel-4.ogg`        | https://archive.org/details/SSE_Library_METAL                | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/crusher-1.ogg`       | https://archive.org/details/SSE_Library_METAL                | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/girders-1.ogg`       | https://archive.org/details/SSE_Library_METAL                | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/girders-2.ogg`       | https://archive.org/details/SSE_Library_METAL                | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/girders-3.ogg`       | https://archive.org/details/SSE_Library_METAL                | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/stone-fall-1.ogg`    | https://archive.org/details/SSE_Library_ROCKS                | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/stone-fall-2.ogg`    | https://archive.org/details/SSE_Library_ROCKS                | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/stone-fall-3.ogg`    | https://archive.org/details/SSE_Library_ROCKS                | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/seam-free-1.ogg`     | https://archive.org/details/SSE_Library_ROCKS                | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/dremel-1.ogg`        | https://archive.org/details/SSE_Library_TOOLS                | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/dremel-2.ogg`        | https://archive.org/details/SSE_Library_TOOLS                | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/dremel-3.ogg`        | https://archive.org/details/SSE_Library_TOOLS                | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/crane-start-1.ogg`   | https://archive.org/details/SSE_Library_VEHICLES             | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/car-open-1.ogg`      | https://archive.org/details/SSE_Library_VEHICLES             | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/gear-1.ogg`          | https://archive.org/details/SSE_Library_VEHICLES             | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/gear-2.ogg`          | https://archive.org/details/SSE_Library_VEHICLES             | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |
| `audio/recorded/tools/gear-3.ogg`          | https://archive.org/details/SSE_Library_VEHICLES             | USC Cinematic Arts sound archive, preserved by Craig Smith | CC0     |

<!-- end of tools -->

### Sea, weather, rock and caves

<!-- recordings: world -->

<!-- end of world -->

## Swimming models

| Asset                                | Source                          | Author           | Licence   |
| ------------------------------------ | ------------------------------- | ---------------- | --------- |
| `models/creatures/phase-drifter.glb` | tools/asset-pipeline/swimmer.ts | Beyond the Known | Self-made |

## Recording a new asset

Use one row per file, with its exact path relative to this folder in backticks.
Include audio and shader files. For Self-made work, specify a repository source path
or describe how the author created it. For CC0, give the original HTTPS source page
that identifies the work and its CC0 dedication. The same goes for work in the public domain,
such as that of a US government agency. Record the credited author in both
cases. Reviewers must verify that the source actually covers the work.

The kit row covers only outputs listed in the generator. CI rebuilds each in memory
and compares bytes. Other wildcards are invalid. The credit check runs with
`npm run check` or separately with `npm test -- tools/asset-pipeline/credits.test.ts`.
Use `npm run validate:assets` for formats, naming and size limits.

## Equipment

| Asset                       | Source                        | Author           | Licence   |
| --------------------------- | ----------------------------- | ---------------- | --------- |
| `models/field-kit.glb`      | tools/asset-pipeline/field.ts | Beyond the Known | Self-made |
| `models/field-fittings.glb` | tools/asset-pipeline/field.ts | Beyond the Known | Self-made |
| `models/fragments.glb`      | tools/fragments/bake.ts       | Beyond the Known | Self-made |

The supplemental `models/field-fittings.glb` uses original profiles in
`tools/asset-pipeline/field.ts`, fitted to the existing grip in millimetres.

The fluted shelf plants, underwater sediment colours and suspended particles
are self-made in `src/rendering/materials/shelf.ts` and `basin.ts`.
They reuse the credited coastal sand map and add no downloaded artwork.

## Story music

| Asset                      | Source                                                                                           | Author                      | Licence |
| -------------------------- | ------------------------------------------------------------------------------------------------ | --------------------------- | ------- |
| `audio/story-keys.ogg`     | https://commons.wikimedia.org/wiki/File:Kimiko_Ishizaka_-_01_-_Aria.ogg                          | Kimiko Ishizaka, J. S. Bach | CC0     |
| `audio/underwater-hum.ogg` | https://commons.wikimedia.org/wiki/File:Kimiko_Ishizaka_-_01_-_Aria.ogg                          | Kimiko Ishizaka, J. S. Bach | CC0     |
| `audio/story-air.ogg`      | https://commons.wikimedia.org/wiki/File:Kevin_MacLeod_-_Alien_Spaceship_Atmosphere_%28cc0%29.ogg | Kevin MacLeod               | CC0     |

The three-note field phrases and their light patterns are self-made in
`content/discoveries/`, `src/audio/score.ts` and `src/rendering/site-light.ts`.
They use synthesised tones and the existing lighting batch, with no new files to download.

The underwater bands in `src/rendering/site-light.ts` are self-made shader effects using the same light batch.
