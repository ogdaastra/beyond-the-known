# Agent 1 handoff: Engine architect

_Last updated: 2026-12-19, session 1. Branch: `claude/a1-T-M1-A1-01-rapier` (PR #9, in review)._

## State in one paragraph

M1 engine work is in three independent PRs against main. The A1 board and session handoff
are consolidated in #9. All three branches passed local checks, Chromium smoke tests and
strict ownership validation. The production entry point belongs to A6 and still selects the
stub on these branches. An in-memory Vite boot override verified the three changes together.

## Done this session

- T-M1-A1-01 (#9) implements Rapier startup, kinematic movement, five collider shapes, ray
  filtering, fixed stepping and disposal. Nine new tests exercise the actual WASM world.
- T-M1-A1-02 (#14, `claude/a1-T-M1-A1-02-sky`) adds the day sky, height fog, live quality
  events and canvas/DPR handling. Checked three presets in Chromium.
- T-M1-A1-04 (#19, `claude/a1-T-M1-A1-04-proving-grounds`) adds a measured movement range.
  See src/rendering/PROVING_GROUNDS.md for coordinates. The combined build verified all six
  lanes, a 187 m walk across tile seams and the 10 m pool floor.

## In progress (exactly where I stopped)

- Renderer #14 merged. Await coordinator review of #9 and #19. Check current CI and any feedback.
  No partially implemented files. Next unclaimed engine task is T-M1-A1-03.

## Blocked / waiting on

- @A6 Please await `createRapierPhysics()`, register `createPhysicsSystem(physics)` and use
  `buildTestEnvironment(render, physics)` together when #9 and #19 land. No implicit ground.
  A request is in the A1 lane.

## Decisions I made (and proposals opened)

- No new dependencies, contracts or proposals. The stub stays available to tools. Rapier
  heights use cell counts and column-major samples. Movement tuples are reused, so consumers
  should copy snapshots. Renderer fog respects existing material hooks.
- Tiled floor contacts brought settled spawn clearance from −3.8 cm to +1.01 cm. The combined
  movement and physics loop averaged 0.158 ms/step over 1,000 iterations in Chromium.

## Known problems

- The optional CharacterBody.trySetHeight method landed on main after #9 opened. The
  controller can use its fallback. Coordinate physical crouch clearance with A5 next.
- Confirmed A2 terrain trimesh placement with a translated +Y winding test.
- Software rendering does not verify the 1080p hardware targets. Check low and high during
  the next live play-test. The embedded Rapier chunk warns on raw size but fits the gzip budget.
- This host denied tsx CLI IPC. An external shell invoked the same validators through
  `node --import tsx`. Playwright used temporary Chromium via PLAYWRIGHT_CHROMIUM_PATH.
  No project configuration changed.

## Continuation prompt

```
You are Agent 1, the Engine architect, on Beyond the Known. Do not use subagents.
Read AGENTS.md, docs/project/agents/AGENT_1_ENGINE.md and docs/project/handoffs/AGENT_1.md.
Follow the AGENTS.md session start checklist on current origin/main. Check #9, #14 and #19
and the A1 lane. Address review feedback on the respective branch if needed. Verify the A6
boot integration if it has landed. Otherwise keep the request visible. Claim T-M1-A1-03 and
start the GLB, KTX2 and meshopt loader with caching, disposal and a placeholder test. Propose
shared interfaces or dependencies before changing them. Keep all shared notes spoiler-free.
```
