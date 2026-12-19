# Proving grounds performance run

From the repository root, with the Playwright Chromium browser installed, run

```sh
npm run build
npx playwright test -c tests/perf
```

The runner starts its own preview on port 4173. It prints the JSON path under Playwright's
temporary results folder. Set `PERF_OUT` to keep a named copy outside that folder. The
default is one 34 m orbit at 960 × 540, 30 warm-up frames, then 120 measured frames.
The camera follows the same angles at any refresh rate. New runs use fresh browser storage.

| Variable    | Default           | Meaning                                              |
| ----------- | ----------------- | ---------------------------------------------------- |
| PERF_WIDTH  | 960               | Viewport width, 16:9 aspect, minimum 320             |
| PERF_FRAMES | 120               | Measured frames per orbit, minimum 20                |
| PERF_SCENE  | full              | full, no-sky, sky-only, empty, surface or underwater |
| PERF_OUT    | Playwright output | JSON filename in an existing directory               |

Compare the same Chromium, backend, preset, resolution and frame count on an otherwise
idle machine. The JSON includes raw samples, mean draw calls and triangles, mean game
callback duration, callbacks over 50 ms, FPS from mean frame interval, and nearest-rank
p95 of unclamped animation timestamps. CPU time includes camera injection and synchronous
driver waits. It excludes asynchronous rasterisation and work outside the game callback.
The test instruments the preview page only. Rendering still runs through the production
loop. The isolation modes hide scene objects, so no-sky retains ground lighting and fog.

## M1 investigation, 2026-12-19

Chromium 143 SwiftShader, medium, 120 frames, no callback over 50 ms. Reference uses
the pre-#14 renderer and pre-#19 environment from b582635 substituted into the same
e532520 build in a temporary checkout. Values are rounded, with mean counts per frame.

| Scene       | Resolution |  FPS | p95 ms | CPU ms | Draws | Triangles |
| ----------- | ---------- | ---: | -----: | -----: | ----: | --------: |
| Reference   | 960 × 540  | 45.3 |   33.4 |   0.52 |   7.2 |     1,413 |
| Full        | 960 × 540  | 25.2 |   66.7 |   0.70 |     7 |     8,452 |
| No sky      | 960 × 540  | 29.0 |   50.0 |   0.77 |     6 |     8,440 |
| Sky only    | 960 × 540  | 60.0 |   16.7 |   0.45 |     1 |        12 |
| Empty       | 960 × 540  | 60.0 |   16.7 |   0.32 |     0 |         0 |
| Full        | 480 × 270  | 60.0 |   16.8 |   0.57 |     7 |     8,452 |
| Full repeat | 960 × 540  | 23.8 |   83.3 |   0.75 |     7 |     8,452 |

The extra shading and geometry are real. SwiftShader magnifies their cost. Quartering
pixel count restores 60 FPS with identical submissions, the range alone is slower than
the reference, and sky alone reaches refresh rate. The large p95 jump is consistent with
software rasterisation. CPU work remains below 1 ms on average. Run-to-run variance is
large enough to avoid assigning an exact cost to the sky. Check the live 1080p low and
high presets on the D-018 devices before drawing conclusions about real GPU performance.

## Water comparison

Run the default orbit, then repeat with `PERF_SCENE=surface` and
`PERF_SCENE=underwater`. Both add one 96 m square plane over the same scene. The surface
run places it at Y=1 below the camera. The underwater run places it at Y=11 above the
camera and emits the water medium event. The camera stays at Y=9 for all three runs.
These fixtures isolate submission and shading costs without changing gameplay or
requiring streamed terrain. Browser shader errors fail the run.

Chromium 143 SwiftShader at 960 × 540 medium, 120 samples per run on 2026-12-19.
The reference is main at 42c660f after player integration. No callback exceeded 50 ms.

| Scene      |  FPS | p95 ms | Mean CPU ms | Draws | Triangles |
| ---------- | ---: | -----: | ----------: | ----: | --------: |
| Reference  | 25.3 |   66.7 |        1.23 |     8 |     8,464 |
| Full, dry  | 23.6 |   83.3 |        1.17 |     8 |     8,464 |
| Surface    | 22.4 |   83.2 |        1.36 |     9 |     8,466 |
| Underwater | 23.5 |   83.3 |        1.40 |     9 |     8,466 |

Compared with the dry run on the same build, one visible footprint added one draw,
two triangles and 0.19–0.23 ms of mean callback time in these samples. The main JS
chunk grew by 1.17 kB gzip. The dry p95 also varied between runs. Use real hardware
for frame-rate conclusions and repeat with authored terrain after integration.
