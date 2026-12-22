# Game design

Spoiler-free. The mystery itself lives in `docs/lore/` (spoilers). This document describes how
the game plays.

## Vision

You arrive alone on a planet that should not exist the way it does. Everything you need to
understand it is already in front of you: in the architecture, the signals, the creatures, the
water and the sky. Nobody explains anything. Over 10 to 15 hours you assemble an understanding
of something enormous, and every revelation changes what the places you have already been mean.

## Player fantasy

Being the first mind to truly understand something ancient and vast, and earning that
understanding yourself.

## Core loop

```
explore  ->  observe  ->  record  ->  connect  ->  understand  ->  apply  ->  explore further
   ^                                                                              |
   +--------------------- revisit with new eyes <---------------------------------+
```

1. **Explore** a handcrafted region, drawn by landmarks, light and sound.
2. **Observe** something notable: a signal, a structure, a symbol, an organism, a phenomenon.
3. **Record** it: the scanner, receiver or simple attention adds a neutral journal entry
   (a _discovery_, the game's unit of evidence).
4. **Connect** evidence in the journal: the player links entries they believe are related.
5. **Understand**: a correct connection, or solving the mechanism it explains, earns an
   _insight_, written as the player's own realisation. Earlier entries gain annotations.
6. **Apply** the understanding: open what was always openable, reach what was always reachable.

## Knowledge-based progression

- Discoveries are evidence. Insights are understanding. The game records both, but only
  insights reflect what the player has _demonstrated_.
- Insights are earned by a matching journal connection or by solving the puzzle the insight
  explains. A player who solves a door by intuition earns the insight too.
- Mechanisms never check insights. A door from the first ten minutes can be opened in the first
  ten minutes by anyone who knows how.
- Discoveries may have prerequisites only where recognition genuinely needs prior context
  ("this is the same signal as before"). Prerequisites never block physical access.
- The content graph validator guarantees every discovery and insight is reachable.

## Technology and home

Two further progressions support the first (D-050). Neither replaces it, and neither unlocks an
answer: a physical limit may need equipment, an intellectual one never does.

- **Technology.** Gather materials where the ground says they should be, recover components and
  blueprints from old machinery, and fabricate equipment. Every piece changes what the player
  can do: work harder stone, stay down longer, carry more, see in the dark. Each opens a reason
  to go back somewhere.
- **Infrastructure.** The survey craft is the first home: shelter, a locker and a fabricator with
  a slow charge of its own. Habitats, power, vehicles and docks grow from there.

Rules that keep it from becoming a chore:

- Sites are few, visible and learnable. One survey says where a material occurs and marks its
  neighbours for a moment. Worked sites recover, so nothing essential can be used up.
- Chains are at most three steps long, and nearly everything is one trip away from the bench.
- Fabrication spends materials, charge and space together at the end, or nothing at all.
- Handling a material teaches the recipes that need it. Blueprints come from looking at things.

## Systems

| System          | Summary                                                                   | Owner    |
| --------------- | ------------------------------------------------------------------------- | -------- |
| Movement        | Walk, run, crouch, jump, swim, dive, climb. Physical presence, readable.  | A5       |
| Scanner         | Focus on something to record it; reads structure and composition.         | A5       |
| Signal receiver | Hears and tunes transmissions; direction and pattern matter.              | A5/A6    |
| Interaction     | Use, touch, read, listen. Mechanisms respond to actions, not flags.       | A5       |
| Journal         | Evidence by region and type, player-made connections, earned insights.    | A6       |
| Wildlife        | Alien organisms with behaviours worth watching; scannable.                | A5/A4    |
| Atmosphere      | Sky, weather, water, light and sound that make places feel alive.         | A1/A4/A6 |
| World           | Streamed, handcrafted terrain, caves, oceans and structures.              | A2       |
| Expedition      | Gathering, pack, recipes, equipment, the survey craft and its fabricator. | Solo     |
| Saves           | Local, automatic and manual, exportable.                                  | A6       |

## Regions (working names)

| Region          | Role                                                             | Milestone |
| --------------- | ---------------------------------------------------------------- | --------- |
| Arrival Basin   | Starting area. Teaches looking, listening and recording.         | M4        |
| Submerged Ruins | Second area. Diving, interconnected clues, the first revelation. | M4        |
| Silent City     | Expansion                                                        | M5        |
| Drowned Expanse | Expansion                                                        | M5        |
| The Fracture    | Expansion                                                        | M5        |
| The Hollow      | Expansion                                                        | M5        |

The vertical slice (M4) is Arrival Basin, the Submerged Ruins and the first revelation:
30 to 60 minutes that represent the whole experience. If it is not compelling, we revise the
game before building more regions.

## Scope decisions

In scope for the vertical slice: everything in the systems table at slice quality, one
complete mystery chain of 15 to 25 discoveries across three locations.

Out of scope until the vertical slice is proven: multiplayer, mobile and touch, additional
planets, combat, procedural generation of core content, voice acting. Crafting, vehicles,
habitats, wildlife and optional survival are in scope from 2026-12-21 (D-050).

Danger is environmental (depth, cold, heat, weather, darkness, the unknown). Three difficulties
change how hard it presses and never what can be found (DECISIONS.md, D-057). No combat at all (DECISIONS.md,
D-019).

## Accessibility baseline

Rebindable keys, mouse sensitivity and inversion, field of view, motion reduction (no head bob,
reduced camera shake), subtitles and captions for meaningful sounds, colour choices that do not
rely on hue alone, readable text size, pause anywhere, and saves that never lose more than a few
minutes of progress.

## Measuring success

See the success questions in [DESIGN_PILLARS.md](DESIGN_PILLARS.md). Blind playtests (M7)
measure where players become curious, where they get confused, whether they form correct
theories, how often they experience revelations, and whether they keep exploring voluntarily.
