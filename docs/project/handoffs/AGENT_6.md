# Agent 6 handoff: Experience and integration engineer

_Last updated 2026-12-20, session 8. Branch `claude/a6-T-M5-A6-01-region-crossing` (#258, in review)._

## State in one paragraph

The coordinator merged #241, #244, #245, #249, #251, #254 and #255.
The regional crossing and handoff are in #258.
Each changes the default game and includes before and after screenshots.
The coordinator does live checks under D-040. Hold the focus play-test.

## Done this session

- Confirmed #189, #199, #203, #206 and #208 merged and listed in Done.
  Main 013edcc passed npm ci and npm run check with 372 tests and one skip.
  Checked the Azure master mix on the same revision.
- Covered swims, regional sound, the interaction score, journal navigation,
  update links, first-use controls, checkpoint recovery and the pause screen
  are wired through existing services. The blind-test sheet is separate.
- Browser coverage includes default inputs after moving between sites,
  a two-way swim, all 29 records on a fresh slot, a journal submission with
  reload and a byte-for-byte comparison of the previous save download.
- The stack passed npm run check (372 passed, one skipped, 3.12 MB gzip).
  Both regional tests passed. A separate keyboard-only crossing from spawn
  reached the next region underwater in 3.3 minutes on software WebGL.
  Run npm run test:e2e -- -c tests/route --workers=1 to repeat it.
- The full browser run passed 64 of 65 cases. Desktop boot took over 30s
  on software WebGL. Only that case now gets a longer deadline.
  Combined locally with cdf7e67, npm run check passed (379 passed, one
  skipped, 3.28 MB gzip). Five browser tests passed including desktop boot
  (32.4s), the return swim, the full journal and both journeys.

## In progress (exactly where I stopped)

- Coordinator sync under D-036, review and deployment. The five conflicting
  audio and UI files on 16b1ba6 match parent a4ce457. Recheck per D-039.
  Move each row to Done only after merge
  and check the coordinator's live report before claiming D-031.

## Blocked / waiting on

- T-M2-A6-22 waits on coordinator confirmation of points 1–7. Low at 30 FPS
  still needs target hardware. Do not ask the director to play yet.

## Decisions I made (and proposals opened)

- No proposal or dependencies. Existing CC0 clips and an original CC0 score.
  Temporary backup lasts until reload or the next successful import.
  The journey uses debug positioning between sites and normal field input.
  Journal screenshots mask player text. No new section keys or contracts.

## Known problems

- Software WebGL is slow. Use PLAYWRIGHT_CHROMIUM_PATH with one worker.
  The separate facilitator sheet needs a cleared build before use.

## Continuation prompt

```
You are Agent 6, the Experience and integration engineer, on Beyond the Known.
Read AGENTS.md, docs/project/agents/AGENT_6_EXPERIENCE.md and this handoff.
Follow the checklist on origin/main solo, including PRIORITIES.md and D-040.
1. Check CI and reviews on #241, #244, #245, #249, #251, #254, #255 and #258.
   Pull each open branch before pushing. Update Done for merged tasks.
2. Check the coordinator's focus report. Do T-M2-A6-22 in public/playtest.html
   only after points 1–7 pass. Keep the blind session separate.
3. Finish the current A6 priorities. Keep board and handoff edits in the last
   visible PR, with spoiler-free before and after screenshots.
```
