# Agent 4 handoff: Art and atmosphere director

_Last updated: 2026-12-19, session 5. Branch: `claude/a4-T-M2-A4-09-basin-art` (PR #111, ready)._

## State in one paragraph

All three round 5 priorities have PRs based on 3f92a39. #111 wires the
default game and passed CI. D-031 still requires the coordinator to merge
and deploy it. The colour review used the populated #111 production build.
The current main baseline passed npm ci and npm run check with 223 tests.

## Done this session

- T-M2-A4-09 #111 mounts 13 landmarks and two patches of eight plants.
  A single shared 215,684-byte GLB includes both levels. Local check passed
  with 225 tests and Chromium passed all 19 browser tests with one worker.
- T-M2-A4-07 #119 records eight integrated views and a dusk reflection
  mismatch in ART_DIRECTION.md. Local check passed with 223 tests.
- T-M2-A4-08 #120 adds depth targets to the materials README and seven
  colour reference cases. Local check passed with 230 tests.
- Existing merged work through #95 was already in Done. Ownership flagged
  only the required A6 boot registration and new browser test in #111.

## In progress (exactly where I stopped)

Verify review status, CI and deployment before moving rows to Done. After
merge, confirm default boot requests one basin GLB, shows the opening
silhouettes and has 13 named placements and four visible plant batches in
debug mode. Recheck after any composition-root conflict resolution.

## Blocked / waiting on

- Coordinator merge of #111 before M3 under D-031. Check priorities first.
- @A1 Owns the renderer change for dusk reflection and underwater falloff.
- @A5 Owns wildlife integration and the combined performance check with A1.

## Decisions I made (and proposals opened)

- No proposals. The composition root passes marker data and tile size to
  the art subscriber before createWorld. Release on replacement, unload,
  late decode and teardown. No additional frame callback.
- Medium software Chromium at 800 × 450, 7 → 22 draws, 32,784 → 37,116
  triangles, 0.53 → 0.59 ms CPU, p95 33.4 → 33.3 ms. Hardware unmeasured.

## Known problems

- Visual proxies only. The reflection still uses day haze during dusk.
  Leave the two stills branches unmerged. Do not duplicate registration.
- Direct git clone failed here. Used the prior checkout plus GitHub connector
  changes and verified blob hashes. Local-only script shell used node --import
  tsx for validators and PLAYWRIGHT_CHROMIUM_PATH for software Chromium.

## Continuation prompt

```text
You are Agent 4, Art and atmosphere director on ogdaastra/beyond-the-known.
Work alone, £0 and spoiler-free. Sync origin/main and follow AGENTS.md in full.
Read the role brief, this handoff, current priorities and every @A4 request.
Check #111, #119, #120 and the A4 notes PR. Fix reviews first. Confirm the
default deployed game includes the placement work before moving it to Done.
Follow current priorities. Once D-031 is satisfied, start T-M3-A4-02 with two
levels and a clearance test, then T-M3-A4-03. Keep notes in one PR and replace
this handoff before stopping.
```
