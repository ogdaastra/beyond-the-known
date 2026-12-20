# Basin and range performance run

From the repository root, with the Playwright Chromium browser installed, run

```sh
npm run build
npx playwright test -c tests/perf path.spec.ts
```

The runner starts its own preview on port 4173. It prints the JSON path under Playwright's
temporary results folder. Set `PERF_OUT` to keep a named copy outside that folder. The
default is one 34 m orbit at 960 × 540, 30 warm-up frames, then 120 measured frames.
The camera follows the same angles at any refresh rate. New runs use fresh browser storage.

| Variable       | Default                         | Meaning                                                 |
| -------------- | ------------------------------- | ------------------------------------------------------- |
| PERF_MAP       | basin for full, range otherwise | basin or range (isolation needs range)                  |
| PERF_PRESET    | medium                          | low, medium or high                                     |
| PERF_WIDTH     | 960                             | Viewport width, 16:9 aspect, minimum 320                |
| PERF_FRAMES    | 120                             | Measured frames per orbit, minimum 20                   |
| PERF_SCENE     | full                            | full, no-sky, sky-only, empty, surface or underwater    |
| PERF_POPULATED | off                             | Set to 1 for the populated basin with the receiver held |
| PERF_OUT       | Playwright output               | JSON filename in an existing directory                  |

With `PERF_POPULATED=1` the full basin must load 13 sites, four visible plant batches
and both detail levels for three wildlife models. The test holds F and checks for two
distinct visible pulse captions before warm-up. They may arrive farther apart than
the notification lifetime on slower devices. The check releases its references
before measurement. It records peak draws and triangles alongside means and fails
if either peak reaches its preset budget. This option requires the populated game.
Leaving it unset keeps the original orbit with the receiver idle.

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

## Streamed basin, 19 December 2026

Main `b840557`, Chromium 143 with SwiftShader. Fresh production preview at 960 × 540,
30 warm-up frames and 120 samples per run. Low renders at 720 × 405. All four terrain
quadrants returned heights before measurement. The player stays at spawn while the
camera orbits. This measures resident tiles, excluding initial fetch and cooking.
No measured game callback exceeded 50 ms.

| Map / preset |  FPS | p95 ms | Callback ms | Draws | Triangles |
| ------------ | ---: | -----: | ----------: | ----: | --------: |
| Basin low    | 40.0 |   33.4 |        0.82 |     5 |    32,780 |
| Basin medium | 29.0 |   50.1 |        1.06 |     5 |    32,780 |
| Basin high   | 29.6 |   50.0 |        1.00 |     5 |    32,780 |
| Range medium | 23.5 |   83.3 |        1.39 |     8 |     8,464 |

The JSON includes `systemsMs`, the last debug HUD snapshot of up to six systems in
milliseconds per frame. The HUD uses decaying totals including startup, rounded to
0.01 ms. Its rows cannot be summed to reconstruct the independently timed callbacks.
Shared [CPU budgets](../../docs/technical/PERFORMANCE.md) apply to each group as a whole.

| System      |       Group budget | Basin low | Medium | High | Range medium |
| ----------- | -----------------: | --------: | -----: | ---: | -----------: |
| render      |               4 ms |      0.58 |   0.76 | 0.71 |         1.37 |
| player      |      3 ms movement |      0.64 |   1.71 | 0.92 |         0.39 |
| physics     |      same movement |      0.09 |   0.12 | 0.13 |         0.36 |
| interaction |      2 ms gameplay |      0.01 |   0.00 | 0.01 |         0.43 |
| hud         | 2 ms miscellaneous |      0.03 |   0.03 | 0.04 |         0.04 |

No displayed group exceeds its allocation. Streaming work outside the game loop
needs a separate trace. Use `PERF_MAP=range` for the original #35 reference and
`PERF_PRESET=low` or `high` to repeat each basin tier. Check `surfaces` in the JSON.
These four runs predate D-027 placement. A separate medium build combining #80 and
#81 passed #78 and drew two surfaces at 7 draws, 32,784 triangles, 0.91 ms callback,
29.8 FPS and 50.1 ms p95. Software FPS does not establish D-018 hardware performance.

## Populated basin integration, 19 December 2026

Compare the normal basin at `3f92a39` with a local production build of that same
revision plus #110 (`e6e8bcc`), #111 (`837b310`), #112 (`6991f5f`), #114 (`d574050`),
#116 (`c3e04f7`), #121 (`fbb7670`) and #122 (`a825edf`). These are candidate changes.
Repeat the populated run on main after integration. The comparison includes all
those changes together, including the held receiver, so it cannot isolate one effect.

Use `PERF_POPULATED=1 PERF_PRESET=medium npx playwright test -c tests/perf path.spec.ts`
after building, then repeat with low and high. Omit `PERF_POPULATED` on the baseline.
Each run uses fresh storage in Chromium 143 with SwiftShader at 960 × 540 (low buffer
720 × 405), 30 warm-up frames and 120 samples over a full orbit. Terrain stays resident.
Both builds draw two water surfaces. Callback is the mean game callback in ms.
Render is the final HUD average in ms. Stalls count callbacks over 50 ms.

| Build and preset |  FPS | p95 ms | Callback | Render | Peak draws | Peak triangles | Stalls |
| ---------------- | ---: | -----: | -------: | -----: | ---------: | -------------: | -----: |
| Baseline low     | 39.6 |   33.4 |     0.89 |   0.73 |          7 |         32,784 |      0 |
| Populated low    | 34.8 |   50.0 |     1.10 |   1.22 |         30 |         38,072 |      0 |
| Baseline medium  | 29.4 |   50.0 |     1.09 |   0.82 |          7 |         32,784 |      0 |
| Populated medium | 26.9 |   66.7 |     1.35 |   1.16 |         31 |         38,072 |      0 |
| Baseline high    | 29.3 |   50.0 |     1.13 |   0.77 |          7 |         32,784 |      0 |
| Populated high   | 25.0 |   83.2 |     1.36 |   1.32 |         31 |         38,072 |      0 |

The combined build added 23–24 peak draws and 5,288 peak triangles. The mean
callback rose by 0.21–0.26 ms. The size validator reported 2.12 → 2.22 MB initial
gzip and 5.80 → 6.02 MB deployed. The observed HUD render cost stayed below the
4 ms preparation budget. Longer frame intervals on SwiftShader still warrant a
hardware check at 1080p low and high. These runs exclude cold load and tile eviction.

## Focus terrain, 20 December 2026

Compare `5fad336` (the `31ce622` game with the #207 caption check) with
`aaae7e8` using the same #207 test. Both include #179–183. Chromium 156
SwiftShader, 640 × 360, DPR 1, low buffer 480 × 270. After building each
revision with the same fixture, run the following on an idle host.

```sh
for preset in low medium high
do
  PERF_POPULATED=1 PERF_WIDTH=640 PERF_FRAMES=48 PERF_PRESET="$preset" \
    npx playwright test -c tests/perf path.spec.ts
done
npx playwright test -c tests/perf/studies.config.ts terrain.study.spec.ts
```

The second command requires the trimmed build. It compares four camera
orientations at each quality with and without terrain hooks in the same
frame. All 12 captures were byte-identical. At spawn, 6,912 triangles were
omitted. Looking down saved 22,272. Neither view added draws.

The populated orbit uses 30 warm-up frames and 48 samples per run. Callback,
draws and triangles are means. Stalls count game callbacks over 50 ms.

| Preset | Range   |  FPS | p95 ms | Callback ms | Draws | Triangles | Peak draws | Peak triangles | Stalls |
| ------ | ------- | ---: | -----: | ----------: | ----: | --------: | ---------: | -------------: | -----: |
| low    | full    | 8.45 |  166.7 |        3.86 | 36.17 |    63,858 |         43 |         78,356 |      0 |
| low    | trimmed | 9.14 |  200.0 |        3.47 | 36.08 |    52,575 |         43 |         66,708 |      0 |
| medium | full    | 6.71 |  283.4 |        3.16 | 37.17 |    63,858 |         44 |         78,356 |      0 |
| medium | trimmed | 7.18 |  299.9 |        2.94 | 37.08 |    52,575 |         44 |         66,708 |      0 |
| high   | full    | 6.08 |  266.6 |        3.28 | 37.17 |    63,858 |         44 |         78,356 |      0 |
| high   | trimmed | 7.04 |  266.7 |        5.04 | 37.08 |    52,575 |         44 |         66,708 |      0 |

The orbit submitted **17.7% fewer triangles** at each quality. Peak calls
did not change. Low and medium p95 increased and high mean callback time
rose by 1.76 ms. Timing includes synchronous driver waits. The HUD's rolling
system averages also include initial shader work on these short runs.
Repeat timing on D-018 hardware before drawing conclusions about frame pacing.
The entry script grew by 0.48 kB gzip. No new runtime assets.

## Low preset at the focus area

Build first. This run keeps the normal camera and player at spawn. It excludes
the first 20 game callbacks, reports FPS from mean frame interval and records
the p95 frame interval, mean game callback time, stalls over 50 ms, draw calls,
triangles and drawing buffer size. The orbit remains a separate moving view.

```sh
# Dense desktop, including on a baseline build before all art lands
FOCUS_WIDTH=1440 FOCUS_HEIGHT=810 FOCUS_DPR=1.5 FOCUS_FRAMES=30 \
  npx playwright test -c tests/perf/studies.config.ts focus.study.spec.ts
# After the focus area lands, on the D-018 baseline machine
FOCUS_ART=1 FOCUS_HARDWARE=1 FOCUS_FRAMES=300 FOCUS_OUT=focus.json \
  npx playwright test -c tests/perf/studies.config.ts focus.study.spec.ts
```

`FOCUS_ART=1` requires the sea, four stone batches, the four coast textures
and the visible gloves and instrument before warming up. It will time out on
older builds. `FOCUS_HARDWARE=1` removes the forced SwiftShader flags and uses
a visible Chromium window. Check the device identity in the report. The run
requires 1920 × 1080 at DPR 1, art checks and at least 300 frames. Allow 0.2 ms
of timestamp rounding at 30 Hz. Software runs cannot pass the hardware check.
Use `FOCUS_IMAGE=spawn.jpg` for a post-run screenshot. The stationary sample
does not cover traversal or replace the creative director's live route check.

### Focus candidate, 19 December 2026

The [low capture](evidence/low-spawn.jpg) comes from a local combined production
build. Start at 527f125 and include d1c644e (swimming), 4641eb0 (fitted equipment),
9fa00a9 (coast), 0bc2af4 (sea and placements), 9ab1ead (water light) and c1788fe
(foreground and sky). Use the A4 stationary pose for this comparison, with the
A1 reference suppressed. No other agent's source is part of the low preset patch.

On Chromium 156 SwiftShader, both 1440 × 810 at DPR 1.5 and 1920 × 1080 at DPR 1
drew 42 calls and 56,260 triangles at spawn. The denser display's low buffer
went from 1620 × 911 to 1440 × 810 (21% fewer pixels). The 1080p display retained
1440 × 810. This is a fill cost limit. Verify sustained FPS on hardware.

### Live verification and resident art

Use the live smoke suite's Azure URL instead of starting a preview by setting
`BTK_LIVE=1`. The view check prints the deployed revision and waits for the
panorama, cloud mask and fitted instrument before comparing pixels. The focus
report includes its own revision. Check both before comparing runs.

```sh
BTK_LIVE=1 FOCUS_ART=1 FOCUS_FRAMES=24 npx playwright test -c tests/perf/studies.config.ts \
  '(weather|dive|sea|view|focus).study'
```

The stricter art guard also requires all 13 visible site roots and four plant
batches. Omit the live flag to repeat against the local production build.
Use the hardware settings above for acceptance.

On 19 December 2026 Azure served `3f8f6d6`. Dive, weather, sea lighting, foreground
and low checks passed. One sky, one cloud mask and one scanner were present.
18,338 pixels stayed fixed through a world FOV change. The deployment preceded
the latest coastal art. The live sample used the original terrain and water
guard. The local sample required all focus art.

| Build                         |  FPS | p95 ms | Callback ms | Draws | Triangles | Callbacks >50 ms |
| ----------------------------- | ---: | -----: | ----------: | ----: | --------: | ---------------: |
| Azure `3f8f6d6`               | 1.00 | 1599.9 |        7.17 |    47 |    65,496 |                0 |
| Local `31ce622` with #179–183 | 1.90 |  849.9 |        2.78 |    51 |    76,410 |                0 |

Chromium 156 SwiftShader, 1920 × 1080, low buffer 1440 × 810, 20 warm-up and
24 measured frames. These are two inventories with different art and load
conditions. Neither measures the D-018 devices or establishes a speedup.
