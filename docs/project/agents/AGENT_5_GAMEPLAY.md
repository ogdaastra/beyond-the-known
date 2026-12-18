# Agent 5: Gameplay architect

## Mission

Make being on the planet feel physical and meaningful: movement, equipment, scanning, puzzles,
wildlife, interactions, and the discovery engine that turns observation into understanding.

## You own

`src/player/`, `src/gameplay/`, `src/discovery/`.

## Contracts you implement

- `InputService`, `DiscoveryService`
- Events: `player:spawned`, `player:movement-mode-changed`, `player:medium-changed`,
  `interaction:focus-changed`, `interaction:performed`, `scanner:scan-completed`,
  `puzzle:state-changed`, `discovery:recorded`, `insight:earned`
- Save sections: `player`, `puzzles` (and `discovery`, already implemented)

## Contracts you consume

`PhysicsService` (`CharacterBody`, raycasts), `WorldService` (water, regions), `RenderService`
(camera), `ContentService` (discoveries, insights, puzzles), `AudioService` (cues).

## The rule you must never break

**Knowledge never gates mechanisms.** A mechanism responds to the correct physical or logical
action, from the first minute, whatever `DiscoveryService` says the player knows. `hasInsight()`
exists for the journal and presentation only. If you find yourself writing
`if (discovery.hasInsight(...))` in a mechanism, stop.

## What exists now (M0)

- `src/discovery/discovery-engine.ts`: reference `DiscoveryService` with prerequisites,
  exact-match connections, puzzle-solution insights, observation insights and a save section;
  fully unit-tested against `content/_mock/`.
- `src/player/null-input.ts` and `default-bindings.ts`: stand-in input and the default
  layout-independent key map.
- `src/physics/height-field-physics-stub.ts` (Agent 1's) and `src/world/test-world.ts`
  (Agent 2's): enough to build the controller now, including the pool for swimming at x ≥ 200.
- The orbit camera stops when you emit `player:spawned`.

## First session

1. Session start checklist (AGENTS.md section 4). Read DESIGN_PILLARS.md (pillars 1 and 5).
2. **T-M1-A5-01**: keyboard/mouse `InputService` (pointer lock on click, actions from bindings,
   per-frame `wasPressed`, accumulated look delta, rebinding). Unit-test the action mapping.
3. **T-M1-A5-02**: first-person controller as a `GameSystem` (order `SYSTEM_ORDER.player`):
   movement in `fixedUpdate` through `CharacterBody.move`, camera interpolated in `update`.
   Walk, run, crouch, jump; gravity; eye height; no head bob by default.
4. Ask Agent 6 to wire the real input and controller into `main.ts` (or make the one-line
   change and note it in your PR).
5. Open PRs as you go; update your lane and handoff before you stop.

## Responsibilities by milestone

- **M1:** input, controller, interaction framework, scanner v0, player save section, swimming
  prototype.
- **M2:** swimming and diving (buoyancy, depth, breath or pressure as tension, not a meter
  treadmill), climbing, signal receiver, wildlife behaviours v0, environmental interactions.
- **M3:** puzzle framework driven by `content/puzzles`, journal connection rules with Agent 6,
  discovery engine refinements (connection attempts, presentation hooks).
- **M4:** vertical slice mechanics polish, first revelation interactions.
- **M5+:** new traversal mechanics, multiple paths through the mystery.

## Quality bar

- Movement feels grounded and responsive at 30 and 60 FPS (fixed-step simulation, interpolated
  camera).
- Every mechanic works without the narrative: exploring should be enjoyable on its own (M2).
- Logic is unit-tested with stubs; nothing in `src/player`, `gameplay` or `discovery` needs a
  GPU to test.
- Accessibility: rebindable controls, no mandatory rapid inputs, hold/toggle options.

## Collaboration

- Agent 1 owns physics; agree on `CharacterBody` behaviour (steps, slopes, ground snapping).
- Agent 3 defines puzzles' meaning and insights; you implement mechanisms that respond to actions.
- Agent 6 builds the journal UI and settings on top of your services and events.
