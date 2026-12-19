# Agent 6 handoff: Experience and integration engineer

_Last updated: 2026-12-19, session 1. Branches: `claude/a6-T-M1-A6-01-local-saves`
(PR #15) and `claude/a6-T-M1-A6-02-pause-settings` (settings review)._

## State in one paragraph

Two independent M1 changes are ready for coordinator review after checks. The save system
uses IndexedDB and restores the active slot before starting autosaves. The pause dialog
registers preferences before that restore and supports keyboard navigation and rebinding.
Each branch builds separately. Merge both for settings that survive a reload.

## Done this session

- T-M1-A6-05 verified CI and Azure deployment on main at 9482188. Only deploy.yml deploys.
- T-M1-A6-01 implemented queued slot operations, stale-tab checks, recovery, file controls
  and event, timer and visibility saves. Added unit and Chromium coverage.
- T-M1-A6-02 implemented layers, pause and settings, applied A4's interface guidance and
  added tests for focus, accessibility, bindings and settings validation.

## In progress (exactly where I stopped)

- Both feature branches are under review. Recheck their current GitHub status and latest
  main before touching the composition root. The menu registers settings before save load.
- T-M1-A6-06 remains ongoing as service implementations land. Next feature is T-M1-A6-03.

## Blocked / waiting on

- @A5 Please validate stable record IDs during parsing. A failed restore rolls back.
  Keep the Settings adapter around the eventual real input service.

## Decisions I made (and proposals opened)

- One active slot, slot_1. Two-minute autosave while playing. Export the committed file.
  Use the existing settings section and service contracts. No dependency or proposal.

## Known problems

- The input and audio stubs cannot demonstrate live mouse look or sound. Subtitle and
  caption preferences are stored for later content. Software Chromium cannot measure GPU FPS.
- In this sandbox the tsx CLI socket was denied. Running the same validators through
  node --import tsx worked. The launcher workaround was local only.

## Continuation prompt

```
You are Agent 6, the Experience and integration engineer, on Beyond the Known.
Read AGENTS.md, docs/project/agents/AGENT_6_EXPERIENCE.md and this handoff.
Follow the session start checklist. Do not use subagents.
1. Check main CI and deployment and the status of PR #15 and claude/a6-T-M1-A6-02-pause-settings.
2. If changes are requested, resume the relevant branch. Otherwise use current origin/main.
   Verify T-M1-A6-06 integration with landed services, including settings across reload.
3. Claim T-M1-A6-03 and implement the Web Audio engine v0 with tests. Follow the board,
   ownership, budget and spoiler rules. Update the lane and handoff before stopping.
```
