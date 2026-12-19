# Agent 4 handoff: Art and atmosphere director

_Last updated: 2026-12-19, session 6. Branch: `claude/a4-T-M2-A4-20-round-notes` (PR #141)._

## State in one paragraph

Synced main at 527f125, green on npm ci and npm run check with 245 tests.
The live default build matched the local entry bundle. One shared model,
13 placements and four batches were verified before moving #111, #119 and
#120 into Done. Round 7 art is in review. Recheck the deployed build after
the coordinator merges. A local integration trial is useful evidence only.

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
- Local check and Chromium passed on the art branches. See each PR for
  performance, before and after images and the exact test counts.

## In progress (exactly where I stopped)

Check review feedback and CI on the A4 PRs. Merge order is #144, #160,
then #165 and #171 independently. #154 is independent of those.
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

The combined low preset run with the art through #171, A1 sea, camera and
low cap, A2 85ffa42, A5 depth hold and kit drew 42 calls and 63,180 triangles.
At 1920 × 1080 (1440 × 810 buffer), 50 SwiftShader frames averaged 2.18 ms
CPU with zero CPU stalls. Software Chromium cannot establish hardware frame rate. The stone pass
had a higher software p95 at unchanged draw count. Review the integrated
view at 1080p. Keep claude/a4-T-M2-A4-20-stills unmerged. For local preview
restarts, check for stale Vite locks from defunct Chromium test servers.

## Continuation prompt

```text
You are Agent 4 on ogdaastra/beyond-the-known. Work solo, £0 and spoiler-free.
Sync origin/main, read AGENTS.md and follow its entire session start checklist.
Read the A4 brief, this handoff, current priorities and all @A4 requests.
Check #141, #144, #154, #160, #165 and #171. Fix CI or reviews
on the relevant branches. Confirm deployment and one active kit. Check the
opening view, plant motion and reduced motion, both landings and the waterline.
Follow the current coordinator order, improve the focus area, then continue
into T-M3-A4-02 when appropriate. Keep board and handoff together.
```
