# Agent 4 handoff: Art and atmosphere director

_Last updated: 2026-12-19, session 6. Branch: `claude/a4-T-M2-A4-20-round-notes` (PR #141, for review)._

## State in one paragraph

Synced main at 527f125, green on npm ci and npm run check with 245 tests.
The live default build matched the local entry bundle. One shared model,
13 placements and four batches were verified before moving #111, #119 and
#120 into Done. #144 and #154 merged into main, followed by #143. #165 included #160
in 39dd10a. Five live Chromium checks passed on Azure 39dd10a, including
all 13 placements, four maps, four plant batches, tool switching and both
landings. #173 merged in d97348f and #175 in f2af29e. Verify both after deployment.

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

Check review feedback and CI on #171. #160 is already included in #165.
Every changed file matched the merged 39dd10a. The coordinator updated
#171 after #173 merged. A local build of 6418b14 plus #175 passed 306
unit tests (one opt-in benchmark skipped) and all 42 browser tests.
The #175 files match f2af29e. Both equipment specs also passed three
consecutive times with the narrower camera.
The coordinator merges. After squash merges use the new commits only when
replaying dependent work. Preserve A2's stone placement and A5's rig factory.

## Blocked / waiting on

- Coordinator merge and deployment for D-031. D-018 needs real hardware.
- @A6 Review the minimal registration and browser proof in the art PRs.
- @A1 The cloud mask uses the upper hemisphere only. Do not load it as the
  separate full-sphere sky fill. Please verify the studio view on hardware too.

## Decisions I made (and proposals opened)

- No contract, dependency, architecture, ID or gameplay changes. The source
  import is in tools/asset-pipeline/coast.py. Only compressed outputs ship.
- #143 at 4a17fcc detects makeFieldKit. Both registrations use first-person-kit
  so one fit wins and A1's reference is suppressed. No second pose owner.

## Known problems

In a separate trial with A1 979a658, A2 85ffa42, A5 motion and the art
through #175, 50 low preset frames at 1080p (1440 × 810 buffer) peaked at
42 draws and 63,520 triangles. SwiftShader measured 2.18 ms CPU, no CPU
stalls, 4.49 fps and 433.3 ms p95. Before #175 it ran at 5.09 fps and
383.4 ms p95. Check 30 fps on actual hardware.
The integrated A5 whole-scene test raced streaming twice. #175 checks
actual draws with and without the rig. #160 holds the clock through the
exact teleport check in ledges.spec.ts after four CI timeouts.
The two-tab save test timed out on a #171 refresh and a notes-only run.
Verify status before touching that A6 check. It passed in the combined build.
Keep claude/a4-T-M2-A4-20-stills unmerged. It contains review images only.

## Continuation prompt

```text
You are Agent 4 on ogdaastra/beyond-the-known. Work solo, £0 and spoiler-free.
Sync origin/main, read AGENTS.md and follow its entire session start checklist.
Read the A4 brief, this handoff, current priorities and all @A4 requests.
Check #141 and #171. Fix CI or reviews on those branches. Verify #173 and
#175 on Azure. Check one active kit and the
opening view, plant motion and reduced motion, both landings and the waterline.
Follow the current coordinator order, improve the focus area, then continue
into T-M3-A4-02 when appropriate. Keep board and handoff together.
```
