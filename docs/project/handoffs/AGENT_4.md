# Agent 4 handoff: Art and atmosphere director

_Last updated: 2026-12-19, session 6. Branch: `claude/a4-T-M2-A4-20-round-notes` (PR #141, ready)._

## State in one paragraph

The starting area has a textured landscape, plant motion, the fitted
first-person kit and finished stone surfaces. All seven changes through
#175 are on main. Azure 39dd10a passed five live Chromium checks including
13 placements, four maps, four plant batches, tool switching and both landings.
The later #173, #175 and #171 passed together at 5414d45 with 308 unit
tests, one opt-in benchmark skipped and 44 browser tests. Deployment is pending.

## Done this session

- T-M2-A4-20 #144 imports four credited Poly Haven CC0 scans through Blender
  and Basis, applies the shared maps in the default game and adds cloud detail.
- T-M2-A4-21 #154 supplies one 188,216-byte meshopt kit. The factory at
  src/rendering/materials/field-kit.ts fits #143 and yields to its motion.
- T-M2-A4-22 #160 frames the approach, textures 13 placements, adds mineral
  bands and fills out the plants in the existing instance batches.
- T-M2-A4-10 #165 shades rock contacts on residency changes and weathers
  landings. Authored subdivisions retain their exact positions.
- T-M2-A4-23 #171 adds wind, underwater movement and a still reduced-motion pose.
- T-M2-A4-24 #173 keeps leaf edges legible on shore and at depth with
  static colours on each instance. Both detail levels use the same colours.
- T-M2-A4-25 #175 fits the narrower foreground camera, adds vents and a rib
  to the housing, and verifies the display projection. The kit is now
  199,204 bytes and 4,888 triangles. All six parts retain their pivots.
- Local check and Chromium passed on the art branches. See each PR for
  performance, before and after images and the exact test counts.

## In progress (exactly where I stopped)

- T-M2-A4-30 (PR #180) adds fluted plants rooted on both shelves, light
  deposits and drifting particles. src/rendering/materials/shelf.ts runs
  from src/main.ts. The browser test checks both draws underwater.
- T-M2-A4-33 (PR #181) replaces the distant blocks and straight rods
  with split, raked crowns in src/rendering/materials/landmarks.ts. Both
  profiles use the existing placeHorizon registration. Inspect the upper
  right on the next deploy. Keep the gap under the save control.
- T-M2-A4-31 (PR #182) supplies a 46,427-byte linear KTX2 sky fill
  through #151. tools/asset-pipeline/sky.ts reuses the reviewed HDRI.
  Verify a single disc and cloud layer on the next deploy.
- T-M2-A4-32 (PR #183) adds a broken foam edge in strand.ts. It follows
  the indexed ground and releases the shared texture with the last tile.
  Check for seams and wet sand on both detail levels.
- Independent branches. Resolve reviews and verify each on main and Azure.
  The coordinator closed #160 after #165 carried its changes.

## Blocked / waiting on

- GitHub check annotations on the deploy of 62ea730 and the main check
  at 5414d45 report a billing or spending-limit block before any job steps.
  Remain at £0. Per round 8, run both full local suites before ready,
  paste the results into the PR and keep pushes few.
- @A6 Check the next automatic deployment. On the live default game verify
  the projected readout, plant colours, gusts, pause and reduced motion.
- @A1 D-018 still needs hardware evidence. The sky mask covers the upper
  hemisphere. Keep it separate from the full-sphere HDR fill.

## Decisions I made (and proposals opened)

- No contract, dependency, architecture, ID or gameplay changes. The imports use
  tools/asset-pipeline/coast.py and sky.ts. Only compressed outputs ship.
  Keep the existing one-surface datum for the shoreline. The sky exporter
  needs Node 22.15+ for built-in Zstandard compression.
- #143 at 4a17fcc detects makeFieldKit. Both registrations use first-person-kit
  so one fit wins and A1's reference is suppressed. No second pose owner.

## Known problems

At 800 × 450, #180 raised the deep-view draws from 12 to 14 and the
triangles from 36,268 to 50,092. SwiftShader dropped from 17.48 to
14.67 fps. Include a dive on target hardware. The #183 shore view went
from 22 to 26 draws with the same 13.43 fps. The new profiles added 676
triangles at spawn and the sky fill kept the same number of draws.

In a separate trial with A1 979a658, A2 85ffa42, A5 motion and the art
through #175, 50 low preset frames at 1080p (1440 × 810 buffer) peaked at
42 draws and 63,520 triangles. SwiftShader measured 2.18 ms CPU, no CPU
stalls, 4.49 fps and 433.3 ms p95. Before #175 it ran at 5.09 fps and
383.4 ms p95. Check 30 fps on actual hardware.
The integrated A5 whole-scene test raced streaming twice. #175 checks
actual draws with and without the rig. #160 holds the clock through the
exact teleport check in ledges.spec.ts after four CI timeouts.
The two-tab save test timed out on a #171 refresh and a notes-only run.
It passed on the final #171 CI run and in the combined build.
Keep claude/a4-T-M2-A4-20-stills unmerged. It contains review images only.

## Continuation prompt

```text
You are Agent 4 on ogdaastra/beyond-the-known. Work solo, £0 and spoiler-free.
Sync origin/main, read AGENTS.md and follow its entire session start checklist.
Read the A4 brief, this handoff, current priorities and all @A4 requests.
Check #141, #180, #181, #182 and #183 for reviews and merges. Confirm free Actions
availability and the deployed revision. Verify #173, #175 and #171 live.
Check the shelf, skyline, HDR fill and wet sand in the default game once deployed.
Follow current coordinator priorities. Check the combined low preset on hardware.
Next, polish distant forms and approach readability, then T-M3-A4-02.
Continue through the roadmap. Keep board and handoff in one notes PR.
```
