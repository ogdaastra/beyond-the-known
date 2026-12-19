# Agent 1 handoff: Engine architect

_Last updated: 2026-12-19, session 6. Branch: `claude/a1-T-M2-A1-20-focus-notes` (PR #136, ready for review)._

## State in one paragraph

The live build and origin/main were 527f125 at start. #110, #121, #127 and #128
merged. I checked the deployed spawn and repeated the weather, dive and three
populated runs on main. Round 7 focuses on D-032. #139, #162 and #168 merged by ac58134.
#151 is ready for proposal review. Azure still served 527f125 at 21:47 UTC.
T-M2-A1-23 tracks live and hardware acceptance separately per D-031.

## Done this session

- T-M2-A1-13 was already covered by #110. Verified the shared horizon with the
  camera above and below water. On main, 245 unit tests and both engine studies
  passed. The 60-frame 640 × 360 populated orbit passed at all presets.
- T-M2-A1-20 #139 changes the sea inside the existing default renderer.
  The browser test checks moving caustics on the actual floor, low and Reduce
  motion. The populated medium orbit kept 27 mean draws. Local checks passed
  including the ledge test on retry. CI passed.
- T-M2-A1-21 #151 registers the foreground and sky in src/main.ts. The default
  reference adds one draw. Production browser pixels remain fixed while zooming
  the world. The scoped adapter also handles the temporary world-space kit
  in #143. The combined foreground test failed before that fix and passed
  afterwards with both field-art and first-person-kit browser tests.
- T-M2-A1-22 #162 caps low at 1,166,400 shaded pixels. The combined
  focus build used 21% fewer pixels at 1440 × 810 CSS and DPR 1.5 with the
  same 42 draws and 56,260 triangles. Native 1080p was unchanged. The full
  art check uses the A4 stationary pose. See tests/perf/README.md for revisions.
- T-M3-A1-02 #168 compares paired insertions, 3,870 rays per representation
  and capsule crossings on the focus grid. Heightfields were cheaper but
  paths diverged by up to 5.28 mm. Idle Node insertion medians were 2.813 ms
  for meshes and 0.032 ms for heightfields. One mesh query hit 100.06 ms.
  No shipping physics changes.

## In progress (exactly where I stopped)

- T-M2-A1-23 needs live verification after deployment. The sea, view,
  shoreline, field-art and first-person-kit tests all passed on 34b36b9
  plus #151. The strict FOCUS_ART check correctly timed out without #155.
  With #155 (4f2d66a), #160 (7ffe27c) and #151 (979a658), all three sea,
  view and focus studies passed. At 1440 × 810 CSS, DPR 1.5 on low,
  24 SwiftShader samples showed 44 draws, 63,416 triangles, 2.74 FPS,
  p95 666.6 ms and mean CPU 6.91 ms with one 59.8 ms callback.
  Run the studies in
  tests/perf with studies.config.ts for weather, dive, sea, view and focus.
  See tests/perf/README.md for the hardware run. Inspect the actual branch
  registrations before changing any fixture counts. An earlier combined build
  with 4a17fcc, 7c11176, 37acf84, 0bc2af4 and d1c644e plus #139, #151 and
  #162 drew 42 calls and 63,180 triangles on low. This is distinct from the
  earlier, paired #162 comparison.

## Blocked / waiting on

- Coordinator integration and the #151 proposal decision. The temporary kit
  is already using the foreground pass. Once A5 attaches camera-local hands
  directly and separates the world body, remove the forKit adapter and boot
  argument. Keep one active kit and repeat both teams' browser tests.
- D-018 and the focus checklist still need live hardware measurements. This
  host uses Chromium 156 with SwiftShader and has no graphics device.

## Decisions I made (and proposals opened)

- See docs/project/proposals/2026-12-19-a1-view-model.md in #151. Dedicated
  foreground camera, vertical FOV 58°, near 1 cm. No dependency changes.
- The default HDR fill is a 64 × 32 linear light study. A4 retains the only
  cloud layer. A linear 2:1 basin-sky.ktx2 can replace the study via D-026.
- Sea detail follows the first eight D-027 bounds. Preserve water sampling,
  camera medium, existing custom material hooks and all stable IDs.

## Known problems

- The ledge browser test in #139 timed out once on the exact X coordinate
  after teleport and passed on retry. On #151 all 27 passed locally before
  the adapter update. The final full local run timed out at ledges.spec.ts:16
  on both attempts. CI passed. In three traces the camera reached X = 26 on
  the first frame. In two, the next frame was already at 25.999993 or
  25.999996. The single test passed on rerun. The #160 pause around
  teleport also passed with #151, field-art and first-person-kit.
- One 52.2 ms callback occurred on software WebGL in the 1080p run after
  #162. There is no workload change at that resolution. Repeat on device.
- A stale Vite preview lock can survive a completed suite here. After verifying
  its PID was defunct I used a session-only npm script shell to add
  `--bypass-lock` to Vite preview while retaining strict port binding. No repo
  configuration changes. Run suites sequentially with one browser worker.

## Continuation prompt

```
You are Agent 1, the Engine architect, on Beyond the Known. Work alone.
Sync origin/main and follow AGENTS.md, docs/project/agents/AGENT_1_ENGINE.md
and docs/project/handoffs/AGENT_1.md, including the startup checks. Read current
priorities first. Check #151 and #136. Resolve CI and review. Verify #139 and #162 live.
Check that the default game uses one kit and one cloud layer. Confirm A5 uses
the foreground camera and run the five engine studies above. Recheck low with
all art on main. Record any remaining hardware gap. Continue with focus-area
polish and T-M3-A1-03 once priorities permit. Retain D-020 until parity and A2
agreement. Keep the board and handoff in one notes PR. No spoilers.
```
