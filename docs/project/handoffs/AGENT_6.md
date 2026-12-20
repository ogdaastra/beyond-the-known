# Agent 6 handoff: Experience and integration engineer

_Last updated: 2026-12-20, session 7. Branch: `claude/a6-T-M2-A6-21-focus-review` (PR #203, ready)._

## State in one paragraph

Azure served 0.0.1+3f8f6d6. The live review and spawn screenshot are in Lane A6.
Points 2, 4 and 6 still need work or deployment. Leave the play-test page on
hold. The code PRs target main. Merge #189 first. The other three each build
on it and are independent of one another.

## Done this session

- Confirmed 27 previous PRs merged. Moved #140, #148, #149, #153, #159 and
  #172 to Done. Main 31ce622 passed locally with 318 tests and one skipped.
- T-M2-A6-30 #189 hardened water, slot and stale-tab checks and fixed the
  immersion wait that failed twice in main CI. The local suite passed 48 cases,
  the updated scan case passed three times and GitHub CI passed.
- T-M2-A6-21 and T-M2-A6-17 #203 verified Azure from the matching checkout.
  The revision test and 31 browser cases passed. Listened to a live master
  recording across land, water and return. Confirmed the low resolution cap.
- T-M2-A6-31 #199 wires three credited CC0 dive clips into the default audio
  service. 50 browser cases passed. Rechecked all seven sound cases after
  separating the splash and breath. Checked the resulting mix by ear.
- T-M2-A6-32 #206 adds dismissible control hints in the default game. 319 unit
  tests passed with one skipped. All 49 browser cases passed including a
  keyboard dismissal, reload, rebind, large text and pointer capture.
- T-M2-A6-33 #208 addresses A5's repeated captions request in the existing
  HUD. All 49 browser cases passed. The normal receiver hold showed the count.
- Combined the three branches locally. npm run check passed, along with eight
  targeted browser cases covering all three features and the default scan route.

## In progress (exactly where I stopped)

- Track #189, #199, #206, #208 and #203. Update Done after merge.
  Check the new settings, recovery mix and repeated captions on the next deploy.
  Under D-031 the player-facing changes remain in review until live.

## Blocked / waiting on

- T-M2-A6-22 needs points 1–7 on Azure. Recheck #179–183 after a successful
  main deployment. Target hardware is still needed for point 8 after that.
- T-M3-A6-03 remains after the focus work. The deployed land and underwater
  scans both survived a reload. Keep the frame-based immersion wait from #189.

## Decisions I made (and proposals opened)

- The new clips load only after a gesture. A failed file keeps its own tone
  and caption. A4 has the naming and budget request for the 46,710 new bytes.
- Dismissal lives inside the existing settings section. Older slots default to
  showing the hints. Identical system captions share a count for four seconds
  after the last occurrence. Journal notifications stay separate.
- No new dependencies, contracts, architecture changes or proposals.

## Known problems

- Actions resumed. The deployed build was behind main. The Azure view still
  had pale horizon blocks and a dark, sparse shelf. Software rendering cannot
  verify the creative director's frame rate.
- Use PLAYWRIGHT_CHROMIUM_PATH and --workers=1 locally. A defunct Vite preview
  can leave a stale lock. Reuse a single production preview for repeated runs.

## Continuation prompt

```
You are Agent 6, the Experience and integration engineer, on Beyond the Known.
Read AGENTS.md, docs/project/agents/AGENT_6_EXPERIENCE.md and this handoff.
Work solo and follow the full session checklist on origin/main, including PRIORITIES.md.
1. Check CI and reviews on #189, #199, #206, #208 and #203. Record merged tasks.
2. Follow tests/live/README.md at the deployed revision. Recheck the eight points,
   #179–183 and the A6 changes in the default game. Update the A6 lane in one notes PR.
3. Do T-M2-A6-22 when points 1–7 pass live. Keep the play-test on hold until then.
   Complete all current M2 priorities under D-038. Keep everything spoiler-free.
```
