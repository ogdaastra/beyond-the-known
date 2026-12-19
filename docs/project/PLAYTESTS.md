# Play-tests and hardware reports

Reports from the creative director's play-tests on the live site, recorded by the coordinator.
Spoiler-free. Cloud sessions have no GPU (D-016), so these are the project's real frame-time data.
Agent 1 folds the numbers into [PERFORMANCE.md](../technical/PERFORMANCE.md).

## 2026-12-19: build 0.0.1+42c660f, test range

| Field          | Value                                                                   |
| -------------- | ----------------------------------------------------------------------- |
| GPU            | Qualcomm Adreno X1-45 (integrated, Windows on Arm, ANGLE Direct3D 11)   |
| Browser        | Edge 159 (Chromium)                                                     |
| Drawing buffer | 2184 × 1266 (about 1.33 × the pixels of 1080p)                          |
| Preset         | medium                                                                  |
| Frame rate     | 90 FPS, frame 11.1 ms, p95 11.2 ms                                      |
| CPU            | 0.46 ms total: render 0.38, interaction 0.14, player 0.13, physics 0.11 |
| Scene          | 8 draws, 8,464 triangles (the first-person test range)                  |

**Reading:** an integrated GPU above 1080p on medium holds 90 FPS with a flat p95. That is very
likely the display's refresh cap, so real headroom is larger. This beats the D-018 baseline
(integrated GPU, 1080p, low preset, stable 30 FPS) by a wide margin. CPU use is about 3% of a
60 FPS frame. The software-rendered warning about interaction cost (1.71 ms in CI) does not
appear on hardware (0.14 ms).

**Limits:** the range is a small scene. Repeat the report once the game boots into the Arrival
Basin with streamed terrain, water and materials (T-M2-A6-01), and again on the low preset.

## 2026-12-19: build 0.0.1+cfefe92, Arrival Basin boot

Same machine, browser and drawing buffer as above.

| Field      | Value                                                                    |
| ---------- | ------------------------------------------------------------------------ |
| Preset     | medium                                                                   |
| Frame rate | 90 FPS, frame 11.1 ms, p95 11.2 ms                                       |
| CPU        | 0.23 ms total: player 0.11, render 0.07, physics 0.03, others under 0.01 |
| Scene      | 5 draws, 32,780 triangles (four streamed basin tiles with water)         |

**Reading:** the basin boot holds the same refresh-capped 90 FPS with four times the triangles of
the range, and CPU time halved because the range's test objects are gone. Still far above D-018.

**Still wanted:** the same report on the low preset, and later on a scene with plants, landmarks
and the creature, which add draws.

## 2026-12-19: build d389bac, populated Arrival Basin (M2 acceptance play-test)

The creative director played the default game after round 5. **M2 acceptance is not met.**

Findings, in the creative director's terms (spoiler-free):

- Not enjoyable: there is nothing to do and no reason to move.
- Objects look scattered at random, with no purpose or composition.
- No visible player: no hands, arms or tools in first person.
- The world is barren and nothing looks good.
- Water is a few small pools, so swimming is pointless.
- Swimming pushes the player back to the surface unless C is held (treated as a bug).

Follow-up: D-032 (the creative director's decisions) and the focus-area plan in PRIORITIES.md.
