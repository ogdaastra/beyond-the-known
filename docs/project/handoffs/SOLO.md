# Solo handoff for all six lanes

_Last updated 2026-12-21. See the current GitHub checks and deployments for changes after this snapshot._

## State in one paragraph

The integrated default build has four opening beats, one goal display, 18 authored moments, three equipment upgrades, two physical interactions, a walk and a swim, a staged sequence, a return option and a chapter record. Progress derives from saved observations and physical state. A build on a feature branch is distinct from a verified main deployment.

## Done this session

- #313 joined progression to the story collection, preserved solid focus and repaired save and input integration.
- #326 consolidated the on-screen investigation, reader, captions, journal and save controls. #315 integrated the physical crossing, sight lines and return.
- #334 connected three discovery grants to the controller, tools and readout. #335 extended the landing and added visible guidance at both turns.
- #337 unified the staged transition and continued the ascending current. #338 removed the three UI data copies and added chapter overviews.
- The unfinished branch extends the investigation to twelve steps, including physical progress, and adds an input-driven journey under tests/route.

## In progress

Only #313 landed in this session. Live verification on b5142a8 passed New game, the opening, one goal clear of Pause and no page errors. #294, #298 and #307 are closed as included. The board tracks implementation separately from deployment.

Continue in order #326, #315, #334, #335, #337 and #338. All were ready at handoff. Check current CI and mergeability. One failed-job rerun was already requested for #326 (50797809492), #315 (50796446642) and #335 (50798223605). On repeated failure, examine the transient notification after saving, the binding menu timeout and the kit pose check respectively. The first two PRs need their lower PRs closed after merging. #326 includes #302, #304, #310, #316, #320, #322, #324 and #325. #315 includes #309 and #312. No automated merge is running.

The newest work is pushed on solo/T-M3-A5-18-first-journey on top of #338. There is no PR for this checkpoint. Finish T-M3-A5-18 and T-M3-A2-16 there. Verify the full movement test, collect the screenshot pair and open one gameplay PR.

## Blocked or waiting on

A blind playthrough and the creative director's laptop are needed for the timing and performance acceptance points. A scripted journey cannot establish either. Local Chromium uses software WebGL.

## Decisions

- Solving a mechanism never requires an insight. Goals guide travel and change on observation, physical interaction, connection or restore.
- The movement test uses a diagnostic view with the real title to read the camera and events. The shorter per-PR check skips travel. Run them separately.
- No new assets or dependencies. All 95 reference images were examined and left outside the repository.

## Known problems

The last verified build is #338 with 457 passing unit tests, one skipped, and four passing browser cases for the opening, reader and chapters. The checkpoint has unverified goal changes and tests. A wording check flagged one line, which was edited. Rerun npm run check, then the affected short tests and npx playwright test -c tests/route first-journey.spec.ts --workers=1. Separate practice runs covered the opening to the controls, the full deck, and part of the second swim. The updated continuous test has not passed end to end. Do not claim the length or all 15 encounters until independently verified. Review goal ordering, missed observations and dive depths. Keep the full test free of relocation and injected progress.

## Continuation prompt

```text
You are the solo developer of Beyond the Known, a first-person browser exploration game on one alien planet in ogdaastra/beyond-the-known. I am the creative director. Handle engine, world, universe, art, gameplay and experience yourself. No subagents, forks or parallel workers. Keep the budget at £0. Never ask whether to continue.

Resume from solo/T-M3-A5-18-first-journey (unverified checkpoint, no PR). Read docs/project/handoffs/SOLO.md there first. At the last checkpoint #313 was merged and verified live. The remaining merge order was #326, #315, #334, #335, #337, #338, then the checkpoint after finishing it. Failed browser jobs on #326, #315 and #335 were already rerun once. Verify current states before taking action. The long input test still needs its first complete pass.

I intend to play blind. Keep all story and mystery details inside docs/lore/ and the approved discovery, insight, pattern, puzzle and story content files. Use counts only for lore everywhere else, including chat, branch names, commits, PRs, screenshots, the task board and handoffs. Mask story text when capturing evidence. Never reveal solutions.

Start by fetching origin/main. Read AGENTS.md, docs/design/DESIGN_PILLARS.md, docs/project/PRIORITIES.md, the M3 and M4 sections of docs/project/ROADMAP.md, all six lanes of docs/project/TASK_BOARD.md and docs/project/handoffs/SOLO.md plus the lane handoffs. If SOLO.md is missing on main, read it from the newest solo PR. Treat its PR numbers as a starting point. Check GitHub for actual merge states, current head SHAs and job results. Preserve any newer main changes, including CI changes. Do not recreate merged work.

Run npm ci and npm run check. Read docs/design/REFERENCES.md. Run python3 docs/design/references/fetch.py /tmp/btk-references and open every image. Before building or restyling a place compare two game frames and two photos, and name them in the PR. Use the principle, never copy or ship references. Use self-made or CC0 assets, credit them in assets/CREDITS.md and use no AI-generated assets. If reference downloads are blocked, tell me and use the written guidance.

Finish the outstanding work in SOLO.md in order. Use D-048. Start each new feature on solo/<task-id>-<slug> from the latest open parent, push after every commit and keep working while CI runs. Squash-merge your own ready PRs in dependency order only when all checks for the current head are green. Never merge red or draft PRs, never force-push main. Rerun a failed browser job once, then fix reproducible failures. If a parent was squashed, compare the parent and current main trees before reconciling ancestry. Preserve all independent changes. Close included lower PRs under D-045. If merging is impossible, leave each PR ready and give me the order.

The goal is M3, live at https://beyond-the-known-smoky.vercel.app. Verify a fresh New game, a reason to explore in the first minute, a single unobstructed investigation prompt, at least 15 story moments across two regions, journal connections and physical actions, three equipment upgrades, an actual crossing, staged light and sound with a lasting world change, then saving and continuing. Knowledge must never gate mechanisms. Exercise the entire route through normal movement and interactions. Use npm run check and targeted npx playwright test <spec> --workers=1 only. Run the long single route test with its tests/route config when available. Never run the full browser suite locally. Every few merges check the deployed version, start a fresh game on the live site and check for page errors.

Tune for a 30–45 minute blind first playthrough without adding artificial delays. Separate scripted traversal from human timing. Verify the budgets in docs/technical/PERFORMANCE.md and distinguish software WebGL results from real laptop measurements. Keep improving M3 where evidence is missing. Once M3 is playable and verified, continue straight into the highest-priority M4 tasks under D-034.

Every PR must change something the player does, sees, reads or hears in the default game, wired through src/main.ts. One real feature per PR, a before/after screenshot pair and one line on what I will notice. No notes-only, tooling-only, test-only or measurement-only PRs. Keep stable IDs, strict TypeScript without any or ts-ignore, and module boundaries through src/contracts. Mark additive contract changes with [contract] in the PR title and record larger decisions in docs/project/DECISIONS.md.

Before stopping at a real usage or context limit, push all work, update finished tasks in each lane of TASK_BOARD.md and refresh docs/project/handoffs/SOLO.md from TEMPLATE.md as part of a gameplay PR. End it with an updated copy-ready prompt. Reply with a short spoiler-free list of player-visible changes and PR links, verified acceptance points, blockers and that prompt.
```
