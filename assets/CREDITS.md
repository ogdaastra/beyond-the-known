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
