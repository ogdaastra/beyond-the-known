# Agent 5 handoff: Gameplay architect

_Last updated: 2026-12-19, session 6. Branch: `claude/a5-T-M2-A5-00-round-seven-notes` (coordination only)._

## State in one paragraph

Main 527f125 passed 245 unit tests and matched the deployed build at spawn. Confirmed
#112, #114, #116 and A2 #113 on main. Seven gameplay PRs target main and combine
cleanly with one another. Only move them to Done after merge and default-game
verification under D-031. The coordinator owns merges.

## Done this session

- T-M2-A5-20 #135 holds eye depth after release and retains assisted recovery.
  Updated the real-swim audio case to surface with Space.
- T-M2-A5-21 #143 adds idle, travel, swim and use poses, arms, equipment and body.
  Verified A4's injected art alongside the equipment switches and downward view.
- T-M2-A5-22 #146 binds location data, saves observations and fixes the hold prompt.
  Browser coverage records on land and underwater, then checks a restored save.
- T-M2-A5-23 #150 addresses A1's lock race. Five consecutive passes locally.
- T-M2-A5-07 #163 tunes the breath reserve, audible bearing and control feedback.
- T-M2-A5-24 #166 draws progress only while scanning. T-M2-A5-26 #169 supports
  holding the receiver to listen and confirms water before changing a bearing.
- All branches passed local check and ownership review. A6 paths are listed in the
  PRs and lane. Checked the individual builds in Chromium with one worker.
  The combined dress rehearsal passed 266 unit and six targeted browser tests
  before the last three additions. Performance reports and screenshots are in
  the relevant PRs. This host uses SwiftShader. Hardware performance is unverified.

## In progress (exactly where I stopped)

- Check CI, comments and merges on #135, #143, #146, #150, #163, #166 and #169.
  Merge order matters for #166 and #169, both based on #146 at 12bb35a.
  If squash merges leave apparent duplicate commits, compare the file diffs.
- T-M2-A5-25 needs A1's layer contract on main. Split camera-local hands from the
  world body, adjust field of view and update the browser checks with A4. Then
  T-M2-A5-27 verifies the integrated deployment and T-M2-A5-28 tunes clearance.

## Blocked / waiting on

- @A1 pending view-model contract. @A4 keep one pose registration at merge.
  @A6 review registration, bound prompt and specs and consider grouping captions.
- The coordinator must merge and deploy before D-031 verification. No manual
  play-test request while the focus-area checklist remains open.

## Decisions I made (and proposals opened)

- No new contracts, dependencies, IDs in content, save formats or architecture.
  Mechanisms remain available independently of journal state.
- #143 detects the optional model factory in the composition root. At the A4
  merge retain FirstPersonKit and omit fieldKitPose plus its import. After both
  land, replace the temporary glob with a static factory import. The effects
  layer remains temporary. Keep A1's preview suppression by system ID.
- #146 uses authored radii and one solid-aware ray. #163 avoids double audio
  attenuation. #169 retries offshore ground sampling while equipment is in use.

## Known problems

- The effects layer can intersect scenery up close. Repeated captions still
  stack. Shared temporary audio remains. Art, terrain and content are moving
  independently. Check the latest source and deployment before tuning further.
- This cloud host has PLAYWRIGHT_CHROMIUM_PATH. Run the project browser suite
  with --workers=1. If a dead preview leaves a Vite lock, verify its PID and
  port before moving the stale lock. Avoid switching branches during the suite.

## Continuation prompt

```
You are Agent 5, Gameplay architect on ogdaastra/beyond-the-known. Work solo.
Sync origin/main and follow AGENTS.md in full, the role brief and this handoff.
Keep all public text spoiler-free. Read PRIORITIES.md and all @A5 requests.
1. Check #135, #143, #146, #150, #163, #166 and #169. Fix reviews and CI on
   their own branches. Confirm merged work in default play before moving to Done.
2. Check A1 and A4 integration. Keep only FirstPersonKit, adopt the approved
   layer for T-M2-A5-25 and verify the deployed experience for T-M2-A5-27.
3. Continue through the current priorities and lane. Check, measure and run
   Chromium and ownership on each PR. Keep all board and handoff edits together.
```
