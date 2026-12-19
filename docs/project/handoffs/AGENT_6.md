# Agent 6 handoff: Experience and integration engineer

_Last updated: 2026-12-19, session 6. Branch: `claude/a6-T-M2-A6-21-live-review` (PR #159)._

## State in one paragraph

Azure served 0.0.1+527f125. The eight-point review is in Lane A6. Do not
recommend a play-test or rewrite the page yet. The new work is in separate
PRs against main. Visible work needs deployment and verification under D-031.

## Done this session

- Confirmed all 21 prior A6 PRs merged. Moved #78, #122, #124, #125 and #126
  from completed table rows into Done. Main check passed with 245 tests.
- T-M2-A6-20 #140 supplies three credited CC0 loops from src/main.ts. On
  the branch 247 tests and 29 browser tests passed. Test the mix on Azure.
- T-M2-A6-21 checked the deployed spawn, two presets, water, idle rise and
  the visible controls. Twelve deployed regression cases passed.
- Reviewed #135, #139, #143, #144 and #145 with #140 in an isolated build.
  Nine checks passed unchanged. The last needed a second tile wait. See
  the A2 request on the board. No other agent branches were modified.
- T-M2-A6-23 #148 adds optional setup for all tools. Four Linux cases passed.
  The actual --all run reused the environment binaries.
- T-M2-A6-17 #149 verifies the served revision and saves a short-lived spawn
  artifact. The browser check ran against Azure. The workflow needs approval.
- T-M2-A6-24 #153 uses the registered pause and save systems to keep mouse
  look clear. Both focused browser cases passed locally. Recheck on Azure.
- T-M2-A6-25 #172 clears the prompt at 150% text size. Checked #146 via
  #166, #150 and #163 alongside the first combined build and #153. Both
  scans had overlap before the CSS change and none after. The two earned
  observations also supported a real keyboard submission after reload.
  The neutral [caption layout sample](../../../tests/evidence/captions-150.jpg)
  is staged with test events on the default build.

## In progress (exactly where I stopped)

- Track #140, #148, #149, #153, #172 and notes #159 through review.
  On deployment run the revision test from a checkout of the same SHA, then
  repeat the relevant browser specs and the eight-point visual review.

## Blocked / waiting on

- T-M2-A6-22 waits for all eight points. Low-preset hardware evidence remains
  outstanding. Do not infer hardware performance from SwiftShader.
- T-M3-A6-03 needs #146 on main. Once deployed, extend focus-sites.spec.ts after
  reload. Open the journal, check two visible records and press Enter on the
  connection button. Expect non-empty feedback and zero checked inputs inside
  .journal-pages. Hidden settings in the same dialog also have checked inputs.

## Decisions I made (and proposals opened)

- Sample nearby wet ground at 4 Hz and mix on the existing Web Audio bus.
  Keep synthetic fallback tones. No new dependencies, contracts or proposals.
- Keep a single deploy workflow. Capture a clean start with no player save.
  Human judgement still determines focus-area acceptance.

## Known problems

- Deployed 527f125 still rises on its own while swimming. Check the pending
  gameplay fix. Journal result handling uses an injected event in the default
  test and full submissions only in the fixture.
- Use the configured PLAYWRIGHT_CHROMIUM_PATH and --workers=1 for local
  browser tests. A defunct preview PID can leave a Vite command lock. Start
  the built preview once and reuse it for repeated local Playwright runs.
  Direct HTTPS Git and the GitHub connector worked this session.

## Continuation prompt

```
You are Agent 6, the Experience and integration engineer, on Beyond the Known.
Read AGENTS.md in full, docs/project/agents/AGENT_6_EXPERIENCE.md and this handoff.
Follow the session start checklist on origin/main including PRIORITIES.md. Work solo.
1. Check reviews and CI on #140, #148, #149, #153, #172 and #159. Record merged tasks.
2. Confirm Azure matches main. Use tests/live/README.md after #149 lands. Recheck all
   eight points and every newly merged player-facing claim. Record gaps in the A6 lane.
3. Follow priorities. Do T-M2-A6-22 only when all eight points pass. Until then continue
   focus-area integration and polish. Keep one notes PR and a spoiler-free handoff.
```
