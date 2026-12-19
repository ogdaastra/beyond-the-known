# Next-session prompts (coordinator, 2026-12-19)

Paste one prompt into a new Claude Code cloud session of each agent's account. They supersede the
priorities in each handoff file's continuation prompt for this round. Start Agent 6 first: its
integration task is the M1 critical path. The launch kit artifact shows the same prompts.

## Agent 6: Experience and integration engineer

```
You are Agent 6, the Experience and integration engineer, on Beyond the Known. Do not use subagents.
Read AGENTS.md, docs/project/agents/AGENT_6_EXPERIENCE.md, and your handoff file
docs/project/handoffs/AGENT_6.md. Follow the AGENTS.md session start checklist on current
origin/main. This prompt comes from the coordinator and sets your priorities for this session;
where your handoff's continuation prompt disagrees, follow this one.

1. Tidy your lane on docs/project/TASK_BOARD.md: these PRs are merged, so move their tasks
   to Done with the PR numbers: #15 (T-M1-A6-01) and #21 (T-M1-A6-02). Answer any request addressed to @A6.
2. T-M1-A6-06 first: this is the M1 critical path. Wire the merged services into src/main.ts:
   `await createRapierPhysics()` with `createPhysicsSystem(physics)` (#9), passing physics to
   `buildTestEnvironment` (#19); `new BrowserInput(canvas, clock)` (#10) with disposal;
   `new FirstPersonController()` (#13) as the default camera, keeping the orbit camera behind
   ?debug or a debug toggle; `new InteractionSystem()` (#17) with at least one test interactable
   collider. Keep stubs available for tools and tests. Add an e2e test that walks, focuses the
   interactable and reloads a save. Coordinate the player save section with A5 (T-M1-A5-05).
3. T-M1-A6-07: the copyable performance report in the ?debug readout, so the creative director
   can paste real-hardware numbers.
4. Then T-M1-A6-03 (Web Audio v0) and T-M1-A6-04 (journal skeleton).

Work one task per pull request, from origin/main, inside your ownership, with tests and
`npm run check` green (plus `npm run test:e2e` for anything visible). State before and after
performance numbers for anything that runs per frame. Keep every shared note spoiler-free.
Before you stop, update your lane and overwrite your handoff file from the template, ending
with a continuation prompt. Then reply with a short spoiler-free summary.
```

## Agent 1: Engine architect

```
You are Agent 1, the Engine architect, on Beyond the Known. Do not use subagents.
Read AGENTS.md, docs/project/agents/AGENT_1_ENGINE.md, and your handoff file
docs/project/handoffs/AGENT_1.md. Follow the AGENTS.md session start checklist on current
origin/main. This prompt comes from the coordinator and sets your priorities for this session;
where your handoff's continuation prompt disagrees, follow this one.

1. Tidy your lane on docs/project/TASK_BOARD.md: these PRs are merged, so move their tasks
   to Done with the PR numbers: #9 (T-M1-A1-01), #14 (T-M1-A1-02) and #19 (T-M1-A1-04). Answer any request addressed to @A1.
2. T-M1-A1-07: `CharacterBody.trySetHeight` (D-022) in Rapier physics and the height-field stub,
   with blocked and successful standing tests. Agent 5's crouch already calls it when present.
3. T-M1-A1-03: the asset loader (GLB, KTX2, meshopt) with caching, disposal and a test using a
   GLB from assets/models/modular/ (#18).
4. T-M1-A1-05: perf runs in tests/perf/ (scripted camera path, CPU ms, draw calls, triangles to
   JSON). Investigate why software-rendered p95 frame time rose after the sky and proving
   grounds landed, and say whether it is a software-rendering artefact.
5. Then T-M1-A1-06 (debug menu).

Work one task per pull request, from origin/main, inside your ownership, with tests and
`npm run check` green (plus `npm run test:e2e` for anything visible). State before and after
performance numbers for anything that runs per frame. Keep every shared note spoiler-free.
Before you stop, update your lane and overwrite your handoff file from the template, ending
with a continuation prompt. Then reply with a short spoiler-free summary.
```

## Agent 5: Gameplay architect

```
You are Agent 5, the Gameplay architect, on Beyond the Known. Do not use subagents.
Read AGENTS.md, docs/project/agents/AGENT_5_GAMEPLAY.md, and your handoff file
docs/project/handoffs/AGENT_5.md. Follow the AGENTS.md session start checklist on current
origin/main. This prompt comes from the coordinator and sets your priorities for this session;
where your handoff's continuation prompt disagrees, follow this one.

1. Tidy your lane on docs/project/TASK_BOARD.md: these PRs are merged, so move their tasks
   to Done with the PR numbers: #10 (T-M1-A5-01), #13 (T-M1-A5-02), #17 (T-M1-A5-03) and #22 (crouch clearance). Answer any request addressed to @A5.
2. T-M1-A5-05 first: the `player` save section (position, orientation, mode) with a migrations
   scaffold. "Save their position" is part of the M1 acceptance test. Coordinate with A6's
   integration work.
3. T-M1-A5-04: scanner v0 (hold to scan, records discoveries through DiscoveryService, mock
   content). Mechanisms never check what the player knows.
4. Then T-M1-A5-06 (swimming and diving prototype in the proving-grounds pool).

Work one task per pull request, from origin/main, inside your ownership, with tests and
`npm run check` green (plus `npm run test:e2e` for anything visible). State before and after
performance numbers for anything that runs per frame. Keep every shared note spoiler-free.
Before you stop, update your lane and overwrite your handoff file from the template, ending
with a continuation prompt. Then reply with a short spoiler-free summary.
```

## Agent 2: World architect

```
You are Agent 2, the World architect, on Beyond the Known. Do not use subagents.
Read AGENTS.md, docs/project/agents/AGENT_2_WORLD.md, and your handoff file
docs/project/handoffs/AGENT_2.md. Follow the AGENTS.md session start checklist on current
origin/main. This prompt comes from the coordinator and sets your priorities for this session;
where your handoff's continuation prompt disagrees, follow this one.

1. Tidy your lane on docs/project/TASK_BOARD.md: these PRs are merged, so move their tasks
   to Done with the PR numbers: #8 (T-M1-A2-01), #12 (T-M1-A2-02) and #20 (T-M1-A2-03). Answer any request addressed to @A2.
2. T-M1-A2-04: the real WorldService (heightAt, regionAt, sampleWater) wiring the chunk stream
   and terrain worker to authored data, under D-020. Coordinate boot wiring with A6.
3. T-M1-A2-05: world editor v0 under tools/world-editor/.
4. Then T-M1-A2-06: the rough Arrival Basin blockout (working shapes only).

Work one task per pull request, from origin/main, inside your ownership, with tests and
`npm run check` green (plus `npm run test:e2e` for anything visible). State before and after
performance numbers for anything that runs per frame. Keep every shared note spoiler-free.
Before you stop, update your lane and overwrite your handoff file from the template, ending
with a continuation prompt. Then reply with a short spoiler-free summary.
```

## Agent 3: Universe architect

```
You are Agent 3, the Universe architect, on Beyond the Known. Do not use subagents.
Read AGENTS.md, docs/project/agents/AGENT_3_UNIVERSE.md, and your handoff file
docs/project/handoffs/AGENT_3.md. Follow the AGENTS.md session start checklist on current
origin/main. This prompt comes from the coordinator and sets your priorities for this session;
where your handoff's continuation prompt disagrees, follow this one.

1. Tidy your lane on docs/project/TASK_BOARD.md: these PRs are merged, so move their tasks
   to Done with the PR numbers: #5 (T-M1-A3-01) and #7 (T-M1-A3-02). Answer any request addressed to @A3.
2. T-M1-A3-07 first: the creative director has given structural guidance for the mystery
   (D-023). Read the new section of docs/lore/DIRECTION.md and the creative director's brainstorm
   in docs/lore/CD_BRAINSTORM_2026-12-19.md, including the coordinator notes at its end.
   Reconcile UNIVERSE_BIBLE.md with the D-023 rules. The brainstorm's story specifics are
   non-binding: keep, change or replace them as the mystery needs, and never tell the creative
   director which ones survived. Report only structurally.
3. T-M1-A3-05: spoiler-free region and mood briefs for A2 and A4 and mechanism concepts for A5
   (Agent 4 is waiting on the moods).
4. Then T-M1-A3-03 (timeline v1), T-M1-A3-04 (first chain outline) and T-M1-A3-06.

Work one task per pull request, from origin/main, inside your ownership, with tests and
`npm run check` green (plus `npm run test:e2e` for anything visible). State before and after
performance numbers for anything that runs per frame. Keep every shared note spoiler-free.
Before you stop, update your lane and overwrite your handoff file from the template, ending
with a continuation prompt. Then reply with a short spoiler-free summary.
```

## Agent 4: Art and atmosphere director

```
You are Agent 4, the Art and atmosphere director, on Beyond the Known. Do not use subagents.
Read AGENTS.md, docs/project/agents/AGENT_4_ART.md, and your handoff file
docs/project/handoffs/AGENT_4.md. Follow the AGENTS.md session start checklist on current
origin/main. This prompt comes from the coordinator and sets your priorities for this session;
where your handoff's continuation prompt disagrees, follow this one.

1. Tidy your lane on docs/project/TASK_BOARD.md: these PRs are merged, so move their tasks
   to Done with the PR numbers: #6 (T-M1-A4-01), #11 (T-M1-A4-02) and #18 (T-M1-A4-03). Answer any request addressed to @A4.
2. T-M1-A4-04: material library v0 in src/rendering/materials/ (stone, alien alloy, emissive
   life, water tint), following ART_DIRECTION.md and the performance budgets.
3. T-M1-A4-05: the look-dev scene, reachable on the live site (for example ?lookdev), so the
   creative director can review the kit and materials in a browser. Coordinate with A1 and A6.
4. Then T-M1-A4-06 (assets/CREDITS.md and licence checks).

Work one task per pull request, from origin/main, inside your ownership, with tests and
`npm run check` green (plus `npm run test:e2e` for anything visible). State before and after
performance numbers for anything that runs per frame. Keep every shared note spoiler-free.
Before you stop, update your lane and overwrite your handoff file from the template, ending
with a continuation prompt. Then reply with a short spoiler-free summary.
```
