# Roadmap

Illustrative schedule with overlapping workstreams. Dates depend on integration, agent
availability and playtesting. A milestone is complete when its acceptance criteria are met,
not when the calendar says so.

| Milestone | Name                    | Indicative timing | Status                                |
| --------- | ----------------------- | ----------------- | ------------------------------------- |
| M0        | Project foundation      | Days 1–2          | **Complete** (repository initialised) |
| M1        | Technical foundations   | Weeks 1–2         | **Complete** (D-024)                  |
| M2        | Core exploration        | Weeks 2–4         | Open: the creative director's verdict |
| M3        | Playable story slice    | Now (D-044)       | **Current**                           |
| M4        | Vertical slice          | Weeks 5–8         | Planned                               |
| M5        | World expansion         | Weeks 9–16        | Planned                               |
| M6        | Content and atmosphere  | Weeks 13–20       | Planned                               |
| M7        | Alpha and blind testing | Weeks 21–24       | Planned                               |
| M8        | Polish and release      | Weeks 25–32+      | Planned                               |

---

## M0: Project foundation

Repository, shared instructions, architecture, contracts, content schemas, ownership, testing
infrastructure, CI and Azure deployment configuration.

**Acceptance:** all six accounts can clone the repository, run the same development build and
work independently without needing another account to finish first.

Delivered: contracts for every service and event, a running build with stubs for every service,
content schemas with a mystery-graph validator, boundary/ownership/asset/size checks, CI and
deploy workflows, all project documents and six role briefs with session prompts.

## M1: Technical foundations (complete)

| Agent | Goal                                                                                                                                                                    |
| ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A1    | Rapier physics service, renderer baseline (sky v0, fog, tone mapping), quality presets, asset loader (GLB, KTX2, meshopt), technical test environment, perf runs        |
| A2    | Chunk grid and streaming around a focus point, terrain chunk meshing in a worker with LOD, real `WorldService`, region loading, world editor v0                         |
| A3    | Approved creative direction, canon rules in practice, universe bible v1, timeline, mystery architecture and the first chain outlined (no JSON yet)                      |
| A4    | Art direction v1, asset pipeline (GLB + meshopt + KTX2, reproducible generation), first modular kit (placeholder quality is fine), material library v0                  |
| A5    | Keyboard/mouse `InputService` with rebinding, first-person controller (walk, run, crouch, jump), interaction framework with focus raycast, scanner v0                   |
| A6    | IndexedDB persistence with export/import, UI framework (HUD, pause menu, settings shell with accessibility options), Web Audio engine v0, CI hardening, deploy to Azure |

**Acceptance:** a player can walk around a test world, interact with objects and save their
position, without significant performance problems.

**Met on 2026-12-19 (D-024).** `main` boots into a first-person test range on Rapier physics; the
browser test walks to a solid, focuses it, interacts and restores the position and record after a
reload. All 39 M1 tasks are merged. Software-rendered measurements stay inside the CPU, draw-call,
triangle and download budgets; the real-GPU check on D-018 hardware comes from the creative
director's report on the live site.

## M2: Core exploration (current)

| Agent | Goal                                                                                                                   |
| ----- | ---------------------------------------------------------------------------------------------------------------------- |
| A1    | Shared asset-loading contract (proposal), water surface and underwater rendering, weather hooks, basin perf runs       |
| A2    | Authored basin water, first real Arrival Basin terrain from the briefs, region bounds, world editor v1 markers         |
| A3    | Discovery placement brief, first creature content, first chain JSON drafts for the basin, mystery editor v0            |
| A4    | Basin terrain materials, water look, vegetation v0, placeholder creature model, basin landmark kit v0                  |
| A5    | Debug teleport, diving v1 (depth and breath as danger), signal receiver v0, environmental mechanisms, wildlife v0      |
| A6    | Boot into the basin, scanner wiring, `?lookdev`, water audio and captions, the creative director's play-test checklist |

Exploration tools, environmental interactions, swimming and diving (pressure, light, sound),
scanner and signal receiver, basic alien wildlife, initial atmospheric effects (weather, water,
sky), first real terrain of Arrival Basin.

**Acceptance:** exploring the world feels enjoyable even without the narrative.

**Focus area (D-032).** The first play-test failed. M2 is now judged in one small, dense area
around the start (roughly 300 m across, including a stretch of sea). Before asking the creative
director to play again, the coordinator checks every point on the live site:

1. From the spawn the player sees a clear destination and at least two other points of interest.
2. Every object is placed for a reason: a path, a landmark, a reward or a view. Nothing is
   scattered.
3. At least four things worth doing or finding, on land and underwater, each with feedback.
4. A real sea with depth, where swimming and diving lead somewhere and stay where the player
   puts them (no forced surfacing while breath remains).
5. First-person hands, arms and held tools; the body is visible when looking down.
6. A consistent, good-looking art style built from CC0 libraries and A4's own work: terrain
   textures, sky, rocks, plants, water. No flat untextured boxes.
7. Layered ambient sound for land and underwater.
8. Low preset holds 30 FPS on the creative director's machine.

## M3: Playable story slice (current, D-044)

The creative director asked for huge gameplay and story changes: a real game with a story. M3 and
the core of M4 are now one goal, built on the two existing regions. Acceptance, checked by the
coordinator on the live site before the creative director plays:

1. **Opening.** A title screen and an arrival sequence give the player a reason to explore
   within the first minute.
2. **Always a goal.** The player can always see what to investigate next (never the
   conclusion), and it updates as they make progress.
3. **Story in the world.** The player meets the story on the route: at least 15 story moments
   (things to read, hear or witness) across both regions, each with its own art and sound.
4. **The first chain end to end.** Scan, record, connect in the journal, then a physical action
   that opens the way onward. Knowledge never gates mechanisms.
5. **Progression you feel.** Discoveries in the world give equipment that reaches new places.
6. **The first revelation.** A staged moment (light, sound, a change in the world) at the end of
   the second region.
7. **Length.** 30–45 minutes from a fresh start to the revelation, saved and resumable.
8. **Still inside the performance budgets** on the creative director's laptop.

Original M3 scope, still included:

Discovery engine complete, journal with player-made connections and insight annotations,
evidence graph tooling (mystery editor), first interconnected chain of 15–25 meaningful
discoveries across three locations.

**Acceptance:** a blind playtester can independently connect several clues and experience a
genuine revelation without the game explicitly explaining the answer.

## M4: Vertical slice (the most important milestone)

- **Arrival Basin:** fully realised starting environment with landmarks, vegetation and sound.
- **Submerged Ruins:** a second environment with interconnected clues, diving and hidden
  discoveries.
- **The first revelation:** a carefully constructed moment that changes the player's
  understanding of the starting region.

**Acceptance:** 30–60 minutes of polished gameplay that represents the full experience, inside
the performance budgets. **Gate:** if it is not compelling, we revise the game before building
more regions.

## M5: World expansion

Silent City, Drowned Expanse, the Fracture and the Hollow. Physical and narrative connections
between regions, additional traversal mechanics, multiple paths through the mystery.

## M6: Content and atmosphere

Discovery network towards 150–250 entries (quality over quota), distinctive species, refined
sound design, unique architecture per region, optional mysteries for especially curious players.

## M7: Alpha and blind testing

Players who have never seen the design documents. Measure curiosity, confusion, theory forming,
revelations and voluntary continued exploration, not just playtime.

## M8: Polish and release

Loading, memory and frame-rate optimisation; progression-blocker fixes; accessibility; save
compatibility validation; public browser release.

## Main risks

| Risk                                | Mitigation                                                                     |
| ----------------------------------- | ------------------------------------------------------------------------------ |
| Browser rendering performance       | Budgets from day one, perf runs, quality presets, early target-hardware checks |
| Asset production without paid tools | Reproducible generated assets, CC0 sources, strong art direction over detail   |
| Integration between six agents      | Contracts, boundary checks, stubs, small PRs, daily integration on `main`      |
| Quality of the central mystery      | Graph validation, early blind tests of the first chain (M3), the M4 gate       |
| Scope creep                         | Pillars, out-of-scope list in GAME_DESIGN.md, the M4 gate                      |
