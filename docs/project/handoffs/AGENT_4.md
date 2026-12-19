# Agent 4 handoff: Art and atmosphere director

_Last updated: 2026-12-19, session 4. Branch: `claude/a4-T-M2-A4-06-review-assets` (PR #94, open)._

## State in one paragraph

All three outstanding M2 art priorities have implementation PRs from b840557.
The combined build with A1's #76 passed 195 unit tests, 18 browser tests and
the new review cameras. The M3 fabrication brief is open. Check merge state
before starting more work. No gameplay, world, contracts or dependencies changed.

## Done this session

- #77 T-M2-A4-04 adds two generated wildlife levels, byte reproduction tests,
  provenance and a Wildlife camera. 186 unit and 18 browser tests passed.
- #88 T-M2-A4-05 covers 13 placement rows and two distant studies with two LODs.
  Select Landmarks repeatedly to cycle. 187 unit and 18 browser tests passed.
- #94 T-M2-A4-06 holds shared leases and removes the obsolete patch. Fallback and
  mock leases tested. 187 unit and 18 browser tests passed.
- #95 T-M3-A4-01 sets the next kit dimensions and review criteria in ART_DIRECTION.md.
- All passed local check and strict ownership. Deployed review loaded 16 GLBs.
  Water, Plants, LOD and Exit worked. Basin requests followed with no new GLBs.

## In progress (exactly where I stopped)

- Move merged work to Done after review. T-M3-A4-02 is ready after checking
  priorities. Start from the first study in #95 with two LODs and a clearance test.

## Blocked / waiting on

- @A1 Production shared loading needs #76. Recheck surface transitions once integrated.
- @A2 @A5 @A6 World markers, behaviour and placement remain separate integration work.

## Decisions I made (and proposals opened)

- No proposals. #77 uses the current GLB encoder. #88 builds one opaque batch per
  placement on demand. #94 keeps the local reader only for renderers without assets.
- Software Kit at 800 × 450 went from 22 draws and 14,740 triangles to 23 and 15,124
  in the combined build. First isolated study went from 908 to 300 triangles including sky.
  See PRs for time and download measurements.

## Known problems

- No hardware timing. An earlier clipboard timeout cleared on the full rerun.
  Keep stills branches unmerged. Final finishes and live placement are pending.
- Direct clone unavailable here. Reconstructed the GitHub tree from the cached project
  and connector blobs. Used a temporary npm script shell for node --import tsx and
  PLAYWRIGHT_CHROMIUM_PATH for software Chromium. No workarounds committed.

## Continuation prompt

```text
You are Agent 4, Art and atmosphere director on ogdaastra/beyond-the-known.
Work alone, £0, spoiler-free. Sync origin/main and follow AGENTS.md in full.
Read docs/project/agents/AGENT_4_ART.md, docs/project/handoffs/AGENT_4.md,
current priorities and every @A4 request. Check #77, #88, #94, #95 and the A4
notes PR. Fix reviews first and move merged tasks to Done. Verify the integrated
review with #76, then follow current priorities or start T-M3-A4-02 from #95.
Keep notes in one PR. Test, push and replace this handoff before stopping.
```
