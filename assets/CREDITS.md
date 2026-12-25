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

| Asset                  | Source                                                            | Author   | Licence |
| ---------------------- | ----------------------------------------------------------------- | -------- | ------- |
| `audio/basin-air.ogg`  | https://opengameart.org/content/wind                              | IgnasD   | CC0     |
| `audio/basin-surf.ogg` | https://opengameart.org/content/beach-ocean-waves                 | jasinski | CC0     |
| `audio/basin-deep.ogg` | https://opengameart.org/content/underwater-or-space-engine-rumble | gmason   | CC0     |

The shoreline foam mask is self-made at load time in
`src/rendering/materials/strand.ts`. It uses no source photographs.

## Recordings

Every sound of something that exists on Earth is a recording of the real thing. These lists are
written by `npx tsx tools/sound/cut.ts`, from the sources in `tools/sound/`. Change them there.

### The explorer and the water round them

<!-- recordings: body -->

| Asset                                    | Source                                                     | Author                   | Licence |
| ---------------------------------------- | ---------------------------------------------------------- | ------------------------ | ------- |
| `audio/recorded/body/stone-1.ogg`        | https://archive.org/details/Red_Library_Footsteps_2        | USC Cinema sound archive | CC0     |
| `audio/recorded/body/stone-2.ogg`        | https://archive.org/details/Red_Library_Footsteps_2        | USC Cinema sound archive | CC0     |
| `audio/recorded/body/stone-3.ogg`        | https://archive.org/details/Red_Library_Footsteps_2        | USC Cinema sound archive | CC0     |
| `audio/recorded/body/stone-4.ogg`        | https://archive.org/details/Red_Library_Footsteps_2        | USC Cinema sound archive | CC0     |
| `audio/recorded/body/stone-5.ogg`        | https://archive.org/details/Red_Library_Footsteps_2        | USC Cinema sound archive | CC0     |
| `audio/recorded/body/stone-6.ogg`        | https://archive.org/details/Red_Library_Footsteps_2        | USC Cinema sound archive | CC0     |
| `audio/recorded/body/stone-7.ogg`        | https://archive.org/details/Red_Library_Footsteps_2        | USC Cinema sound archive | CC0     |
| `audio/recorded/body/stone-8.ogg`        | https://archive.org/details/Red_Library_Footsteps_2        | USC Cinema sound archive | CC0     |
| `audio/recorded/body/stone-9.ogg`        | https://archive.org/details/Red_Library_Footsteps_2        | USC Cinema sound archive | CC0     |
| `audio/recorded/body/stone-10.ogg`       | https://archive.org/details/Red_Library_Footsteps_2        | USC Cinema sound archive | CC0     |
| `audio/recorded/body/grit-1.ogg`         | https://archive.org/details/Red_Library_Footsteps_3        | USC Cinema sound archive | CC0     |
| `audio/recorded/body/grit-2.ogg`         | https://archive.org/details/Red_Library_Footsteps_3        | USC Cinema sound archive | CC0     |
| `audio/recorded/body/grit-3.ogg`         | https://archive.org/details/Red_Library_Footsteps_3        | USC Cinema sound archive | CC0     |
| `audio/recorded/body/grit-4.ogg`         | https://archive.org/details/Red_Library_Footsteps_3        | USC Cinema sound archive | CC0     |
| `audio/recorded/body/grit-5.ogg`         | https://archive.org/details/Red_Library_Footsteps_3        | USC Cinema sound archive | CC0     |
| `audio/recorded/body/grit-6.ogg`         | https://archive.org/details/Red_Library_Footsteps_3        | USC Cinema sound archive | CC0     |
| `audio/recorded/body/grit-7.ogg`         | https://archive.org/details/Red_Library_Footsteps_3        | USC Cinema sound archive | CC0     |
| `audio/recorded/body/grit-8.ogg`         | https://archive.org/details/Red_Library_Footsteps_3        | USC Cinema sound archive | CC0     |
| `audio/recorded/body/sand-1.ogg`         | https://archive.org/details/Red_Library_Footsteps_4        | USC Cinema sound archive | CC0     |
| `audio/recorded/body/sand-2.ogg`         | https://archive.org/details/Red_Library_Footsteps_4        | USC Cinema sound archive | CC0     |
| `audio/recorded/body/sand-3.ogg`         | https://archive.org/details/Red_Library_Footsteps_4        | USC Cinema sound archive | CC0     |
| `audio/recorded/body/sand-4.ogg`         | https://archive.org/details/Red_Library_Footsteps_4        | USC Cinema sound archive | CC0     |
| `audio/recorded/body/sand-5.ogg`         | https://archive.org/details/Red_Library_Footsteps_4        | USC Cinema sound archive | CC0     |
| `audio/recorded/body/sand-6.ogg`         | https://archive.org/details/Red_Library_Footsteps_4        | USC Cinema sound archive | CC0     |
| `audio/recorded/body/sand-7.ogg`         | https://archive.org/details/Red_Library_Footsteps_4        | USC Cinema sound archive | CC0     |
| `audio/recorded/body/sand-8.ogg`         | https://archive.org/details/Red_Library_Footsteps_4        | USC Cinema sound archive | CC0     |
| `audio/recorded/body/wet-1.ogg`          | https://archive.org/details/Red_Library_Footsteps_4        | USC Cinema sound archive | CC0     |
| `audio/recorded/body/wet-2.ogg`          | https://archive.org/details/Red_Library_Footsteps_4        | USC Cinema sound archive | CC0     |
| `audio/recorded/body/wet-3.ogg`          | https://archive.org/details/Red_Library_Footsteps_4        | USC Cinema sound archive | CC0     |
| `audio/recorded/body/wet-4.ogg`          | https://archive.org/details/Red_Library_Footsteps_4        | USC Cinema sound archive | CC0     |
| `audio/recorded/body/wet-5.ogg`          | https://archive.org/details/Red_Library_Footsteps_4        | USC Cinema sound archive | CC0     |
| `audio/recorded/body/wet-6.ogg`          | https://archive.org/details/Red_Library_Footsteps_4        | USC Cinema sound archive | CC0     |
| `audio/recorded/body/wet-7.ogg`          | https://archive.org/details/Red_Library_Footsteps_4        | USC Cinema sound archive | CC0     |
| `audio/recorded/body/wet-8.ogg`          | https://archive.org/details/Red_Library_Footsteps_4        | USC Cinema sound archive | CC0     |
| `audio/recorded/body/shallows-1.ogg`     | https://archive.org/details/Red_Library_Footsteps_2        | USC Cinema sound archive | CC0     |
| `audio/recorded/body/shallows-2.ogg`     | https://archive.org/details/Red_Library_Footsteps_2        | USC Cinema sound archive | CC0     |
| `audio/recorded/body/shallows-3.ogg`     | https://archive.org/details/Red_Library_Footsteps_2        | USC Cinema sound archive | CC0     |
| `audio/recorded/body/shallows-4.ogg`     | https://archive.org/details/Red_Library_Footsteps_2        | USC Cinema sound archive | CC0     |
| `audio/recorded/body/shallows-5.ogg`     | https://archive.org/details/Red_Library_Footsteps_2        | USC Cinema sound archive | CC0     |
| `audio/recorded/body/shallows-6.ogg`     | https://archive.org/details/Red_Library_Footsteps_2        | USC Cinema sound archive | CC0     |
| `audio/recorded/body/shallows-7.ogg`     | https://archive.org/details/Red_Library_Footsteps_2        | USC Cinema sound archive | CC0     |
| `audio/recorded/body/shallows-8.ogg`     | https://archive.org/details/Red_Library_Footsteps_2        | USC Cinema sound archive | CC0     |
| `audio/recorded/body/deck-1.ogg`         | https://archive.org/details/Red_Library_Footsteps_4        | USC Cinema sound archive | CC0     |
| `audio/recorded/body/deck-2.ogg`         | https://archive.org/details/Red_Library_Footsteps_4        | USC Cinema sound archive | CC0     |
| `audio/recorded/body/deck-3.ogg`         | https://archive.org/details/Red_Library_Footsteps_4        | USC Cinema sound archive | CC0     |
| `audio/recorded/body/deck-4.ogg`         | https://archive.org/details/Red_Library_Footsteps_4        | USC Cinema sound archive | CC0     |
| `audio/recorded/body/deck-5.ogg`         | https://archive.org/details/Red_Library_Footsteps_4        | USC Cinema sound archive | CC0     |
| `audio/recorded/body/deck-6.ogg`         | https://archive.org/details/Red_Library_Footsteps_4        | USC Cinema sound archive | CC0     |
| `audio/recorded/body/deck-7.ogg`         | https://archive.org/details/Red_Library_Footsteps_4        | USC Cinema sound archive | CC0     |
| `audio/recorded/body/deck-8.ogg`         | https://archive.org/details/Red_Library_Footsteps_4        | USC Cinema sound archive | CC0     |
| `audio/recorded/body/plate-1.ogg`        | https://archive.org/details/Red_Library_Footsteps_2        | USC Cinema sound archive | CC0     |
| `audio/recorded/body/plate-2.ogg`        | https://archive.org/details/Red_Library_Footsteps_2        | USC Cinema sound archive | CC0     |
| `audio/recorded/body/plate-3.ogg`        | https://archive.org/details/Red_Library_Footsteps_2        | USC Cinema sound archive | CC0     |
| `audio/recorded/body/plate-4.ogg`        | https://archive.org/details/Red_Library_Footsteps_2        | USC Cinema sound archive | CC0     |
| `audio/recorded/body/plate-5.ogg`        | https://archive.org/details/Red_Library_Footsteps_2        | USC Cinema sound archive | CC0     |
| `audio/recorded/body/plate-6.ogg`        | https://archive.org/details/Red_Library_Footsteps_2        | USC Cinema sound archive | CC0     |
| `audio/recorded/body/plate-7.ogg`        | https://archive.org/details/Red_Library_Footsteps_2        | USC Cinema sound archive | CC0     |
| `audio/recorded/body/plate-8.ogg`        | https://archive.org/details/Red_Library_Footsteps_2        | USC Cinema sound archive | CC0     |
| `audio/recorded/body/rung-1.ogg`         | https://archive.org/details/Red_Library_Footsteps_4        | USC Cinema sound archive | CC0     |
| `audio/recorded/body/rung-2.ogg`         | https://archive.org/details/Red_Library_Footsteps_4        | USC Cinema sound archive | CC0     |
| `audio/recorded/body/rung-3.ogg`         | https://archive.org/details/Red_Library_Footsteps_4        | USC Cinema sound archive | CC0     |
| `audio/recorded/body/rung-4.ogg`         | https://archive.org/details/Red_Library_Footsteps_4        | USC Cinema sound archive | CC0     |
| `audio/recorded/body/rung-5.ogg`         | https://archive.org/details/Red_Library_Footsteps_4        | USC Cinema sound archive | CC0     |
| `audio/recorded/body/rung-6.ogg`         | https://archive.org/details/Red_Library_Footsteps_4        | USC Cinema sound archive | CC0     |
| `audio/recorded/body/rung-7.ogg`         | https://archive.org/details/Red_Library_Footsteps_4        | USC Cinema sound archive | CC0     |
| `audio/recorded/body/hold-1.ogg`         | https://archive.org/details/SSE_Library_FOOTSTEPS          | USC Cinema sound archive | CC0     |
| `audio/recorded/body/hold-2.ogg`         | https://archive.org/details/SSE_Library_FOOTSTEPS          | USC Cinema sound archive | CC0     |
| `audio/recorded/body/hold-3.ogg`         | https://archive.org/details/SSE_Library_FOOTSTEPS          | USC Cinema sound archive | CC0     |
| `audio/recorded/body/hold-4.ogg`         | https://archive.org/details/SSE_Library_FOOTSTEPS          | USC Cinema sound archive | CC0     |
| `audio/recorded/body/hold-5.ogg`         | https://archive.org/details/SSE_Library_FOOTSTEPS          | USC Cinema sound archive | CC0     |
| `audio/recorded/body/hold-6.ogg`         | https://archive.org/details/SSE_Library_FOOTSTEPS          | USC Cinema sound archive | CC0     |
| `audio/recorded/body/hold-7.ogg`         | https://archive.org/details/SSE_Library_FOOTSTEPS          | USC Cinema sound archive | CC0     |
| `audio/recorded/body/hold-8.ogg`         | https://archive.org/details/SSE_Library_FOOTSTEPS          | USC Cinema sound archive | CC0     |
| `audio/recorded/body/land-soft-1.ogg`    | https://archive.org/details/GOLD_TAPE_24_Body_Falls        | USC Cinema sound archive | CC0     |
| `audio/recorded/body/land-soft-2.ogg`    | https://archive.org/details/GOLD_TAPE_24_Body_Falls        | USC Cinema sound archive | CC0     |
| `audio/recorded/body/land-soft-3.ogg`    | https://archive.org/details/GOLD_TAPE_24_Body_Falls        | USC Cinema sound archive | CC0     |
| `audio/recorded/body/land-soft-4.ogg`    | https://archive.org/details/GOLD_TAPE_24_Body_Falls        | USC Cinema sound archive | CC0     |
| `audio/recorded/body/land-hard-1.ogg`    | https://archive.org/details/GOLD_TAPE_24_Body_Falls        | USC Cinema sound archive | CC0     |
| `audio/recorded/body/land-hard-2.ogg`    | https://archive.org/details/GOLD_TAPE_24_Body_Falls        | USC Cinema sound archive | CC0     |
| `audio/recorded/body/land-hard-3.ogg`    | https://archive.org/details/GOLD_TAPE_24_Body_Falls        | USC Cinema sound archive | CC0     |
| `audio/recorded/body/rustle-1.ogg`       | https://archive.org/details/Red_Library_Foley_Props_3      | USC Cinema sound archive | CC0     |
| `audio/recorded/body/rustle-2.ogg`       | https://archive.org/details/Red_Library_Foley_Props_3      | USC Cinema sound archive | CC0     |
| `audio/recorded/body/rustle-3.ogg`       | https://archive.org/details/Red_Library_Foley_Props_3      | USC Cinema sound archive | CC0     |
| `audio/recorded/body/rustle-4.ogg`       | https://archive.org/details/Red_Library_Foley_Props_3      | USC Cinema sound archive | CC0     |
| `audio/recorded/body/rustle-5.ogg`       | https://archive.org/details/Red_Library_Foley_Props_3      | USC Cinema sound archive | CC0     |
| `audio/recorded/body/rustle-6.ogg`       | https://archive.org/details/Red_Library_Foley_Props_3      | USC Cinema sound archive | CC0     |
| `audio/recorded/body/rustle-7.ogg`       | https://archive.org/details/Red_Library_Foley_Props_3      | USC Cinema sound archive | CC0     |
| `audio/recorded/body/rustle-8.ogg`       | https://archive.org/details/Red_Library_Foley_Props_3      | USC Cinema sound archive | CC0     |
| `audio/recorded/body/rustle-9.ogg`       | https://archive.org/details/Red_Library_Foley_Props_3      | USC Cinema sound archive | CC0     |
| `audio/recorded/body/creak-1.ogg`        | https://archive.org/details/Red_Library_Foley_Props_4      | USC Cinema sound archive | CC0     |
| `audio/recorded/body/creak-2.ogg`        | https://archive.org/details/Red_Library_Foley_Props_4      | USC Cinema sound archive | CC0     |
| `audio/recorded/body/creak-3.ogg`        | https://archive.org/details/Red_Library_Foley_Props_4      | USC Cinema sound archive | CC0     |
| `audio/recorded/body/creak-4.ogg`        | https://archive.org/details/Red_Library_Foley_Props_4      | USC Cinema sound archive | CC0     |
| `audio/recorded/body/creak-5.ogg`        | https://archive.org/details/Red_Library_Foley_Props_4      | USC Cinema sound archive | CC0     |
| `audio/recorded/body/creak-6.ogg`        | https://archive.org/details/Red_Library_Foley_Props_4      | USC Cinema sound archive | CC0     |
| `audio/recorded/body/stroke-1.ogg`       | https://archive.org/details/GOLD_TAPE_53_54_Water          | USC Cinema sound archive | CC0     |
| `audio/recorded/body/stroke-2.ogg`       | https://archive.org/details/GOLD_TAPE_53_54_Water          | USC Cinema sound archive | CC0     |
| `audio/recorded/body/stroke-3.ogg`       | https://archive.org/details/GOLD_TAPE_53_54_Water          | USC Cinema sound archive | CC0     |
| `audio/recorded/body/stroke-4.ogg`       | https://archive.org/details/GOLD_TAPE_53_54_Water          | USC Cinema sound archive | CC0     |
| `audio/recorded/body/stroke-5.ogg`       | https://archive.org/details/GOLD_TAPE_53_54_Water          | USC Cinema sound archive | CC0     |
| `audio/recorded/body/stroke-6.ogg`       | https://archive.org/details/GOLD_TAPE_53_54_Water          | USC Cinema sound archive | CC0     |
| `audio/recorded/body/stroke-7.ogg`       | https://archive.org/details/GOLD_TAPE_53_54_Water          | USC Cinema sound archive | CC0     |
| `audio/recorded/body/stroke-8.ogg`       | https://archive.org/details/GOLD_TAPE_53_54_Water          | USC Cinema sound archive | CC0     |
| `audio/recorded/body/stroke-9.ogg`       | https://archive.org/details/GOLD_TAPE_53_54_Water          | USC Cinema sound archive | CC0     |
| `audio/recorded/body/stroke-10.ogg`      | https://archive.org/details/GOLD_TAPE_53_54_Water          | USC Cinema sound archive | CC0     |
| `audio/recorded/body/stroke-under-1.ogg` | https://archive.org/details/Red_Library_Water_2            | USC Cinema sound archive | CC0     |
| `audio/recorded/body/stroke-under-2.ogg` | https://archive.org/details/Red_Library_Water_2            | USC Cinema sound archive | CC0     |
| `audio/recorded/body/stroke-under-3.ogg` | https://archive.org/details/Red_Library_Water_2            | USC Cinema sound archive | CC0     |
| `audio/recorded/body/stroke-under-4.ogg` | https://archive.org/details/Red_Library_Water_2            | USC Cinema sound archive | CC0     |
| `audio/recorded/body/stroke-under-5.ogg` | https://archive.org/details/Red_Library_Water_2            | USC Cinema sound archive | CC0     |
| `audio/recorded/body/stroke-under-6.ogg` | https://archive.org/details/Red_Library_Water_2            | USC Cinema sound archive | CC0     |
| `audio/recorded/body/run-off-1.ogg`      | https://archive.org/details/Red_Library_Water_2            | USC Cinema sound archive | CC0     |
| `audio/recorded/body/run-off-2.ogg`      | https://archive.org/details/Red_Library_Water_2            | USC Cinema sound archive | CC0     |
| `audio/recorded/body/drip-1.ogg`         | https://archive.org/details/GOLD_TAPE_53_54_Water          | USC Cinema sound archive | CC0     |
| `audio/recorded/body/drip-2.ogg`         | https://archive.org/details/GOLD_TAPE_53_54_Water          | USC Cinema sound archive | CC0     |
| `audio/recorded/body/drip-3.ogg`         | https://archive.org/details/GOLD_TAPE_53_54_Water          | USC Cinema sound archive | CC0     |
| `audio/recorded/body/drip-4.ogg`         | https://archive.org/details/GOLD_TAPE_53_54_Water          | USC Cinema sound archive | CC0     |
| `audio/recorded/body/drip-5.ogg`         | https://archive.org/details/GOLD_TAPE_53_54_Water          | USC Cinema sound archive | CC0     |
| `audio/recorded/body/drip-6.ogg`         | https://archive.org/details/GOLD_TAPE_53_54_Water          | USC Cinema sound archive | CC0     |
| `audio/recorded/body/drip-7.ogg`         | https://archive.org/details/GOLD_TAPE_53_54_Water          | USC Cinema sound archive | CC0     |
| `audio/recorded/body/drip-8.ogg`         | https://archive.org/details/GOLD_TAPE_53_54_Water          | USC Cinema sound archive | CC0     |
| `audio/recorded/body/drip-9.ogg`         | https://archive.org/details/GOLD_TAPE_53_54_Water          | USC Cinema sound archive | CC0     |
| `audio/recorded/body/drip-10.ogg`        | https://archive.org/details/GOLD_TAPE_53_54_Water          | USC Cinema sound archive | CC0     |
| `audio/recorded/body/plunge-1.ogg`       | https://archive.org/details/Red_Library_Water_2            | USC Cinema sound archive | CC0     |
| `audio/recorded/body/plunge-2.ogg`       | https://archive.org/details/Red_Library_Water_2            | USC Cinema sound archive | CC0     |
| `audio/recorded/body/plunge-3.ogg`       | https://archive.org/details/Red_Library_Water_2            | USC Cinema sound archive | CC0     |
| `audio/recorded/body/surface-1.ogg`      | https://archive.org/details/Red_Library_Water_1            | USC Cinema sound archive | CC0     |
| `audio/recorded/body/surface-2.ogg`      | https://archive.org/details/Red_Library_Water_1            | USC Cinema sound archive | CC0     |
| `audio/recorded/body/surface-3.ogg`      | https://archive.org/details/Red_Library_Water_1            | USC Cinema sound archive | CC0     |
| `audio/recorded/body/draw-1.ogg`         | https://archive.org/details/GOLD_TAPE_39_Miscellaneous     | USC Cinema sound archive | CC0     |
| `audio/recorded/body/draw-2.ogg`         | https://archive.org/details/GOLD_TAPE_39_Miscellaneous     | USC Cinema sound archive | CC0     |
| `audio/recorded/body/draw-3.ogg`         | https://archive.org/details/GOLD_TAPE_39_Miscellaneous     | USC Cinema sound archive | CC0     |
| `audio/recorded/body/draw-4.ogg`         | https://archive.org/details/GOLD_TAPE_39_Miscellaneous     | USC Cinema sound archive | CC0     |
| `audio/recorded/body/draw-5.ogg`         | https://archive.org/details/GOLD_TAPE_39_Miscellaneous     | USC Cinema sound archive | CC0     |
| `audio/recorded/body/draw-6.ogg`         | https://archive.org/details/GOLD_TAPE_39_Miscellaneous     | USC Cinema sound archive | CC0     |
| `audio/recorded/body/bubbles-1.ogg`      | https://archive.org/details/GOLD_TAPE_53_54_Water          | USC Cinema sound archive | CC0     |
| `audio/recorded/body/bubbles-2.ogg`      | https://archive.org/details/GOLD_TAPE_53_54_Water          | USC Cinema sound archive | CC0     |
| `audio/recorded/body/bubbles-3.ogg`      | https://archive.org/details/GOLD_TAPE_53_54_Water          | USC Cinema sound archive | CC0     |
| `audio/recorded/body/bubbles-4.ogg`      | https://archive.org/details/GOLD_TAPE_53_54_Water          | USC Cinema sound archive | CC0     |
| `audio/recorded/body/bubbles-5.ogg`      | https://archive.org/details/GOLD_TAPE_53_54_Water          | USC Cinema sound archive | CC0     |
| `audio/recorded/body/bubbles-6.ogg`      | https://archive.org/details/GOLD_TAPE_53_54_Water          | USC Cinema sound archive | CC0     |
| `audio/recorded/body/bubbles-hard-1.ogg` | https://archive.org/details/GOLD_TAPE_53_54_Water          | USC Cinema sound archive | CC0     |
| `audio/recorded/body/bubbles-hard-2.ogg` | https://archive.org/details/GOLD_TAPE_53_54_Water          | USC Cinema sound archive | CC0     |
| `audio/recorded/body/bubbles-hard-3.ogg` | https://archive.org/details/GOLD_TAPE_53_54_Water          | USC Cinema sound archive | CC0     |
| `audio/recorded/body/bubbles-hard-4.ogg` | https://archive.org/details/GOLD_TAPE_53_54_Water          | USC Cinema sound archive | CC0     |
| `audio/recorded/body/bubbles-hard-5.ogg` | https://archive.org/details/GOLD_TAPE_53_54_Water          | USC Cinema sound archive | CC0     |
| `audio/recorded/body/pant-out-1.ogg`     | https://archive.org/details/Red_Library_Voices_Men_1       | USC Cinema sound archive | CC0     |
| `audio/recorded/body/pant-out-2.ogg`     | https://archive.org/details/Red_Library_Voices_Men_1       | USC Cinema sound archive | CC0     |
| `audio/recorded/body/pant-out-3.ogg`     | https://archive.org/details/Red_Library_Voices_Men_1       | USC Cinema sound archive | CC0     |
| `audio/recorded/body/pant-out-4.ogg`     | https://archive.org/details/Red_Library_Voices_Men_1       | USC Cinema sound archive | CC0     |
| `audio/recorded/body/pant-out-5.ogg`     | https://archive.org/details/Red_Library_Voices_Men_1       | USC Cinema sound archive | CC0     |
| `audio/recorded/body/pant-in-1.ogg`      | https://archive.org/details/Red_Library_Voices_Men_1       | USC Cinema sound archive | CC0     |
| `audio/recorded/body/pant-in-2.ogg`      | https://archive.org/details/Red_Library_Voices_Men_1       | USC Cinema sound archive | CC0     |
| `audio/recorded/body/pant-in-3.ogg`      | https://archive.org/details/Red_Library_Voices_Men_1       | USC Cinema sound archive | CC0     |
| `audio/recorded/body/pant-in-4.ogg`      | https://archive.org/details/Red_Library_Voices_Men_1       | USC Cinema sound archive | CC0     |
| `audio/recorded/body/gasp-1.ogg`         | https://archive.org/details/Red_Library_Voices_Men_1       | USC Cinema sound archive | CC0     |
| `audio/recorded/body/gasp-2.ogg`         | https://archive.org/details/Red_Library_Voices_Men_1       | USC Cinema sound archive | CC0     |
| `audio/recorded/body/sigh-1.ogg`         | https://archive.org/details/Red_Library_Voices_Men_1       | USC Cinema sound archive | CC0     |
| `audio/recorded/body/sigh-2.ogg`         | https://archive.org/details/Red_Library_Voices_Men_1       | USC Cinema sound archive | CC0     |
| `audio/recorded/body/sigh-3.ogg`         | https://archive.org/details/Red_Library_Voices_Men_1       | USC Cinema sound archive | CC0     |
| `audio/recorded/body/shiver-1.ogg`       | https://archive.org/details/Red_Library_Voices_Men_1       | USC Cinema sound archive | CC0     |
| `audio/recorded/body/shiver-2.ogg`       | https://archive.org/details/Red_Library_Voices_Men_1       | USC Cinema sound archive | CC0     |
| `audio/recorded/body/pulse-1.ogg`        | https://archive.org/details/SSE_Library_HUMAN              | USC Cinema sound archive | CC0     |
| `audio/recorded/body/pulse-2.ogg`        | https://archive.org/details/SSE_Library_HUMAN              | USC Cinema sound archive | CC0     |
| `audio/recorded/body/pulse-3.ogg`        | https://archive.org/details/SSE_Library_HUMAN              | USC Cinema sound archive | CC0     |
| `audio/recorded/body/pulse-4.ogg`        | https://archive.org/details/SSE_Library_HUMAN              | USC Cinema sound archive | CC0     |
| `audio/recorded/body/pulse-5.ogg`        | https://archive.org/details/SSE_Library_HUMAN              | USC Cinema sound archive | CC0     |
| `audio/recorded/body/vent-1.ogg`         | https://archive.org/details/SSE_Library_MACHINES           | USC Cinema sound archive | CC0     |
| `audio/recorded/body/bladder-1.ogg`      | https://archive.org/details/Red_Library_Air_Industry       | USC Cinema sound archive | CC0     |
| `audio/recorded/body/bladder-2.ogg`      | https://archive.org/details/Red_Library_Air_Industry       | USC Cinema sound archive | CC0     |
| `audio/recorded/body/rattle-1.ogg`       | https://archive.org/details/Red_Library_Foley_Props_5      | USC Cinema sound archive | CC0     |
| `audio/recorded/body/rattle-2.ogg`       | https://archive.org/details/Red_Library_Foley_Props_5      | USC Cinema sound archive | CC0     |
| `audio/recorded/body/rattle-3.ogg`       | https://archive.org/details/Red_Library_Foley_Props_5      | USC Cinema sound archive | CC0     |
| `audio/recorded/body/flow-water-1.ogg`   | https://archive.org/details/Red_Library_Water_1            | USC Cinema sound archive | CC0     |
| `audio/recorded/body/flow-hull-1.ogg`    | https://archive.org/details/SSE_Library_BOATS              | USC Cinema sound archive | CC0     |
| `audio/recorded/body/flow-wind-1.ogg`    | https://archive.org/details/GOLD_TAPE_55_56_Weather-Wind   | USC Cinema sound archive | CC0     |
| `audio/recorded/body/flow-weight-1.ogg`  | https://archive.org/details/GOLD_TAPE_45_Submarine_Effects | USC Cinema sound archive | CC0     |
| `audio/recorded/body/way-home-1.ogg`     | https://archive.org/details/Red_Library_Footsteps_3        | USC Cinema sound archive | CC0     |

<!-- end of body -->

### Animals

<!-- recordings: animals -->

<!-- end of animals -->

### Tools, materials, machines and vehicles

<!-- recordings: tools -->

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
