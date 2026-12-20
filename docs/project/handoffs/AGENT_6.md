# Agent 6 handoff: Experience and integration engineer

_Last updated 2026-12-20, session 9. Branch `claude/a6-T-M3-A6-20-sequence` (in review)._

## State in one paragraph

The D-044 priority set runs in the default production build on the A6 stack.
It includes a title, opening, questions, arrivals, reader, journal and music.
The stack also covers ambience, loading, local saves, captions and
graphics. Each feature has a PR with masked or spoiler-free screenshots.
Main was 9d7354d at the last sync. The coordinator owns merging and live checks.

## Done this session

- Verified the previous stack through #258 merged. Ran npm ci and npm run
  check on origin/main. No outstanding review requests at session start.
- #292 T-M3-A6-14 and #297 T-M3-A6-15 provide a protected start and
  timed or manual opening, with replay from Pause.
- #302 T-M3-A6-17 and #304 T-M3-A6-16 provide the HUD and a non-modal
  reader. R advances and replays if unbound. Camera control stays available.
- #310 T-M3-A6-18 and T-M4-A6-08 group records by chapter with evidence links.
- #316 T-M3-A6-19 and T-M6-A6-01 add the score, volume and preview.
  #320 T-M3-A6-13, T-M4-A6-07, T-M5-A6-02/03 and T-M6-A6-02 add the
  positional mix, exposure transitions and sound captions.
- #322 T-M5-A6-04 covers download through first draw and boot errors.
  #324 T-M5-A6-05 adds three local slots with safe copy and delete.
  #325 T-M6-A6-03 adds saved graphics presets and explains scale and FOV.
- T-M3-A6-20 presents the staged passage in the reader and retains it in
  the journal via the existing physical save. No new save section.
- npm run check and relevant single-worker Chromium cases passed locally.
  The latest run had 443 unit tests passing and one skipped. The initial
  budget check reported 3.95 MB compressed. CI runs the full browser suite.
- A local integration build with A3 b224e89 and A5 8cc45ac passed typecheck
  and six targeted browser cases covering the opening, route, reader and
  chapters. Verified the journal at 1080p. The chapter test now checks all
  record IDs exactly once with or without a separate Field notes section.

## In progress (exactly where I stopped)

- T-M3-A6-14 to T-M3-A6-20 and the linked lane rows are in review.
  Check #292, #297, #302, #304, #310, #316, #320, #322, #324, #325 and
  the sequence PR in dependency order. Fix red checks and answer reviews.
  Move each merged task to Done after confirming the merge on origin/main.

## Blocked / waiting on

- Coordinator merges and checks the deployed revision under D-036 and D-040.
- T-M2-A6-22 stays blocked until the coordinator clears points 1–7.
  Point 6 remains open. D-018 still requires the target machine for point 8.
- @A4 review the credited audio names and 333,854-byte gesture load.

## Decisions I made (and proposals opened)

- Normal play goes through the title. Debug, mock and review routes still
  start directly. Use tests/enter-game.ts for the ordinary browser path.
- A3's bundle takes priority over the UI excerpts from eb6eaf6, 33902ab
  and b224e89. A5's events take priority over local record fallbacks.
  The event types are temporary at the composition root. No contract edits,
  dependency changes or proposals.
- The original save is Slot 1. Device-local names are independent of the
  save format. Copy only to an empty slot. Delete checks the pinned revision.
  No knowledge check changes a physical mechanism.

## Known problems

- Software WebGL cannot certify hardware performance. No live sign-off.
- Retire the excerpts and temporary event types in a player-facing integration
  change once both producer stacks land. Keep the positional mix registration
  after the gameplay systems in src/main.ts to avoid the A5 overlap.

## Continuation prompt

```
You are Agent 6, the Experience and integration engineer on Beyond the Known.
Read AGENTS.md, docs/project/agents/AGENT_6_EXPERIENCE.md and this handoff
(docs/project/handoffs/AGENT_6.md). Follow the session start checklist.
1. Sync origin/main. Check claude/a6-T-M3-A6-20-sequence if still open.
2. Continue T-M3-A6-20 by checking the A6 stack in order for red checks and
   reviews. Verify reader and journal behavior when A3 and A5 land.
3. Read the latest PRIORITIES.md and A6 lane. Follow D-044. Keep T-M2-A6-22
   on hold pending checklist clearance. Run npm run check and only affected
   browser cases. Push after each commit. Keep all communications spoiler-free.
Do not use subagents, forks or parallel workers.
```
