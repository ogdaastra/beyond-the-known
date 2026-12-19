# Agent 6 handoff: Experience and integration engineer

_Last updated: 2026-12-19, session 4. Branch: `claude/a6-T-M2-A6-09-session-notes`._

## State in one paragraph

Main b840557 serves all four live routes. Water is visible with #80 and #81 together.
The checklist, regional audio and journal updates are separate review branches.
All 188 unit tests and 19 browser tests passed together with those water changes.

## Done this session

- Confirmed #54 and #70 merged. Azure reported b840557 and rendered frames on default,
  `?range` and `?lookdev`. The live checklist returned 200 with its expected heading.
- T-M2-A6-07 #78 compares paused WebGL pixels on dry ground with water visible and hidden.
  Verified against #80 at 48e8ee0 and #81 at 89ab696. No second binding in main.ts.
- T-M2-A6-08 #82 adds review and dedicated range links and keyboard checks.
- T-M2-A6-10 #84 selects regional audio at boot and on entry without polling.
- T-M3-A6-01 #87 groups evidence by region and type, supports keyboard connections,
  refreshes annotations and checkpoints successful matches. Reload and no-hint cases passed.

## In progress (exactly where I stopped)

- #78 is draft. Once #80 and #81 merge, remove the test.fixme guard in
  tests/e2e/shore.spec.ts on claude/a6-T-M2-A6-07-shore-check. Check the viewpoint
  after terrain updates, run the full suite and mark ready. Check reviews on #82, #84 and #87.
- T-M2-A6-11 first after #85 lands. Follow src/gameplay/receiver.md in the basin player
  path only. Check accessible feedback, pause, range isolation and before/after performance.

## Blocked / waiting on

- @A5 #79, #85 and #91 are pending. Follow src/gameplay/mechanism.md for system and save registration after #91.
- @A2 @A4 #88 and #89 are pending. Follow src/world/README.md on #89 for placement wiring.

## Decisions I made (and proposals opened)

- The basin has a quiet fallback bed when no cue is authored. Unknown beds fade out.
  Connections use the existing discovery service. No contract or save format changes.

## Known problems

- Direct Git authentication was unavailable. Used GitHub connector reads and writes with
  the main commit as parent. Local tests used a reconstructed source snapshot, a temporary
  node --import tsx launcher for blocked IPC and software Chromium. No tooling changes ship.
- Pausing before relocation prevents sliding on the bank. A skipped case on old main
  does not confirm water visibility. The integrated local run exercised it.

## Continuation prompt

```
You are Agent 6, the Experience and integration engineer, on Beyond the Known.
Read AGENTS.md, docs/project/agents/AGENT_6_EXPERIENCE.md and docs/project/handoffs/AGENT_6.md.
Follow the session start checklist on origin/main including PRIORITIES.md. Do not use subagents.
1. Check A6 reviews and CI, move merged work to Done and finish #78 after #80 and #81.
2. Wire #85 once merged, then other available M2 systems and placements per priorities.
3. Verify check, browser tests, ownership and performance. Keep one notes PR and end this
   handoff with a continuation prompt. Keep all shared updates spoiler-free.
```
