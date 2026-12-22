# Performance

Performance is designed in, not fixed at the end.

## Target hardware (confirmed: DECISIONS.md D-018)

| Tier     | Example hardware                                                 | Resolution | Preset | Target        |
| -------- | ---------------------------------------------------------------- | ---------- | ------ | ------------- |
| Baseline | Integrated GPU (Intel Iris Xe / AMD Radeon 680M class), 8 GB RAM | 1080p      | low    | stable 30 FPS |
| Target   | Mid-range discrete GPU (GTX 1660 / RX 6600 class), 16 GB RAM     | 1080p      | high   | stable 60 FPS |

Browsers: current Chrome, Edge and Firefox on Windows. Safari is tested separately.

## Frame budget at 60 FPS (16.7 ms)

Initial engineering targets, not measurements. GPU time is profiled separately.

| Work                        | CPU budget |
| --------------------------- | ---------- |
| Render preparation          | 4.0 ms     |
| Physics and movement        | 3.0 ms     |
| Gameplay simulation         | 2.0 ms     |
| Streaming and miscellaneous | 2.0 ms     |
| Headroom                    | 5.7 ms     |

The perf monitor records CPU time per system (`?debug` shows it, F3 toggles it). A system that
regularly exceeds its share needs a plan in its PR.

## Budgets

| Metric                        | Budget                      | Enforced by                    |
| ----------------------------- | --------------------------- | ------------------------------ |
| Desktop frame rate (high)     | 60 FPS on target hardware   | Perf runs (M1+)                |
| Low preset                    | stable 30 FPS on baseline   | Perf runs (M1+)                |
| Initial download              | < 20 MB compressed          | `npm run validate:size` (CI)   |
| Vertical slice total download | < 100 MB compressed         | Perf runs (M4)                 |
| Deployed app size             | < 200 MB raw                | `npm run validate:size` (CI)   |
| Assets folder                 | < 150 MB, < 8 MB per file   | `npm run validate:assets` (CI) |
| Draw calls, typical scene     | < 300                       | Debug readout, perf runs       |
| Triangles, typical scene      | < 2 M (high), < 750 k (low) | Debug readout                  |
| JS heap after 30 min play     | < 1 GB, no steady growth    | Perf runs (M4)                 |
| Main-thread stalls            | none > 50 ms during play    | Perf runs                      |

Azure Static Web Apps free plan limits that shape these budgets: 250 MB maximum app size,
100 GB bandwidth per month, 30 MB maximum request size (verified December 2026 on Microsoft
Learn). A 100 MB slice download allows roughly 1,000 full downloads a month; caching headers
matter.

## Rules of thumb

- Measure first: `?debug` readout, browser performance profiler, `renderer.info`.
- Draw calls before triangles: share materials, atlas textures, instance repeated meshes.
- No allocation in per-frame hot paths (reuse vectors and arrays).
- Heavy work (terrain meshing, collision cooking, decoding) goes to Web Workers.
- Textures load on demand, as KTX2. Meshes use meshopt compression.
- Dispose geometries, materials and textures when chunks unload.
- Shadows only near the camera; bake lighting where practical.
- Quality presets (`low`, `medium`, `high` in `src/contracts/quality.ts`) scale resolution,
  shadow distance and view distance. Add knobs there rather than ad-hoc settings.

## Per-PR performance check

Any PR that renders, streams or runs per frame states in its description:

- Debug readout numbers (fps, frame ms p95, CPU ms, draw calls, triangles) before and after,
  in the test environment or the affected region.
- Any new download weight.

See the [scripted camera run](../../tests/perf/README.md) for JSON capture, isolation modes and the M1 SwiftShader investigation.

## Measuring without a GPU

Development happens in cloud sessions with no graphics card: Chromium renders in software
(SwiftShader), so frame rates there say nothing about real hardware. In the cloud, measure what
is hardware-independent: CPU ms per system, draw calls, triangles, texture memory, download
size, main-thread stalls. Real GPU frame time comes from the creative director's play-tests on
the live site with `?debug`; ask for them in `docs/project/NOTES.md` when a change needs that check.

## CI budget

The repository is public, so Actions minutes are free. A full run splits the browser tests over twelve
machines and should stay under ten minutes. Superseded pull request runs are cancelled automatically.

## Live hardware measurements

The [19 December 2026 play-tests](../project/PLAYTESTS.md) used Edge 159 on Windows
on Arm, Qualcomm Adreno X1-45 integrated graphics and ANGLE D3D11. Both ran on medium
at a 2184 × 1266 drawing buffer (1.33 times the pixels of 1080p).

| Scene      | Build     | FPS | Mean / p95 ms | CPU ms | Draws | Triangles |
| ---------- | --------- | --: | ------------: | -----: | ----: | --------: |
| Range      | `42c660f` |  90 |   11.1 / 11.2 |   0.46 |     8 |     8,464 |
| Basin boot | `cfefe92` |  90 |   11.1 / 11.2 |   0.23 |     5 |    32,780 |

The identical 90 FPS and nearly flat p95 suggest a display refresh cap. Neither
report measures the uncapped frame rate. The basin drew almost four times the
triangles in fewer calls. Its four terrain tiles predate the D-027 surface binding.
The range interaction system measured 0.14 ms on hardware, well below the 1.71 ms
software-rendering observation. System averages and frame CPU use different windows,
so adding the displayed system rows need not reproduce the total.

These snapshots exceed 30 FPS on this integrated GPU. Keep D-018 checks at 1080p
low on baseline hardware and high on target hardware separate. Repeat the basin
report with visible water and again after population. Include the review scene
when measuring the shared asset path.
