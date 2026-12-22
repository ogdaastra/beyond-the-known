# Interfaces

The contracts in `src/contracts/` are the boundary between all modules. This document explains
them and how to change them. The code is authoritative; keep this in sync.

## Change process

| Change                                                        | Class  | Process                                             |
| ------------------------------------------------------------- | ------ | --------------------------------------------------- |
| New event, new optional field, new service method with a stub | Minor  | `[contract]` in PR title; update this file          |
| Rename/remove anything; change a type or semantics; new kind  | Major  | Change every caller too; record why in DECISIONS.md |
| Content schema change                                         | Major* | Record it; bump `schemaVersion` if not additive     |
| Save section format change                                    | Save   | Bump the section `version`, add a migration         |

\* Adding an optional field with a default is minor.

Every contract change must keep all modules compiling, all stubs implementing the interface,
and `npm run check` green in the same PR.

## Stable IDs (`ids.ts`)

- Format: lowercase `snake_case`, max 64 characters, regex `STABLE_ID_PATTERN`.
- Globally unique across all content kinds (enforced by the validator).
- Permanent once merged to `main`. Retire with `deprecated: true`; never delete or reuse.
- Branded types (`RegionId`, `DiscoveryId`, …) prevent mixing kinds at compile time. Create
  them with the constructors (`discoveryId('basin_signal_001')`), which validate the format.

## Math (`math.ts`)

`Vec3` is a readonly `[x, y, z]` tuple, `Quat` is `[x, y, z, w]`. Metres, +Y up. Contracts
never expose Three.js objects except in `RenderService`, so simulation code stays testable.

## Events (`events.ts`)

Names are `domain:past-tense-fact`; payloads are readonly, serialisable plain data. Handlers
run synchronously; a throwing handler is isolated and logged.

| Event                                    | Emitted by     | Meaning                                                |
| ---------------------------------------- | -------------- | ------------------------------------------------------ |
| `engine:ready`                           | main           | Boot finished, loop running                            |
| `engine:paused`                          | ui, expedition | Pause state changed                                    |
| `engine:quality-changed`                 | rendering      | Quality preset changed                                 |
| `world:region-entered`                   | world          | Player crossed into a region                           |
| `world:chunk-loaded/unloaded`            | world          | Streaming changed                                      |
| `sky:phase-changed`                      | world          | Dawn, day, dusk or night began, or was slept into      |
| `weather:changed`                        | world          | A front came into view, or the weather arrived         |
| `weather:thunder`                        | world          | The sound of a flash that was already seen             |
| `survival:changed`                       | expedition     | Warmth, condition, food, water, feels-like, strain     |
| `survival:collapsed`                     | expedition     | The explorer could not go on; a rescue follows         |
| `player:spawned`                         | player         | Player controller took over the camera                 |
| `player:movement-mode-changed`           | player         | Walking/running/swimming/…                             |
| `player:medium-changed`                  | player         | Camera entered or left water                           |
| `player:dive-changed`                    | player         | Eye depth (m), breath (0–1), phase changes             |
| `interaction:focus-changed`              | gameplay       | Interactable under the crosshair changed               |
| `interaction:performed`                  | gameplay       | Player used/touched/read something                     |
| `scanner:scan-completed`                 | gameplay       | A scan finished (with or without a discovery)          |
| `puzzle:state-changed`                   | gameplay       | A mechanism changed state                              |
| `goal:changed`                           | gameplay       | Current investigation at boot, on progress and restore |
| `story:moment-experienced`               | gameplay       | Observation and mode, including deliberate replay      |
| `equipment:changed`                      | gameplay       | Full equipment state, including restore                |
| `passage:opened`                         | gameplay       | Physical transition only, no replay on load            |
| `revelation:staged`                      | gameplay       | Local staging started by physical play, never on load  |
| `discovery:recorded`                     | discovery      | New evidence in the journal                            |
| `insight:earned`                         | discovery      | Player demonstrated an understanding                   |
| `discovery:connection-attempted`         | discovery      | Recorded set size and new insight or null              |
| `journal:opened/closed`                  | ui             | Journal visibility                                     |
| `ui:notification`                        | any            | Show a short message                                   |
| `inventory:changed/full`                 | expedition     | Items entered or left the pack, or had no room         |
| `item:handled/crafted`                   | expedition     | First contact with an item, a finished job             |
| `recipe:learned`                         | expedition     | A recipe became available                              |
| `blueprint:recovered`                    | expedition     | One plate read: how many are found and needed          |
| `drive:changed`, `engine:load`           | expedition     | A drive's charge and state, and how hard it is running |
| `loadout:changed`                        | expedition     | Worn equipment or the tracked recipe changed           |
| `habitat:changed`                        | expedition     | A module was built or taken apart                      |
| `vehicle:changed`                        | expedition     | Built, boarded, docked, disabled, repaired or removed  |
| `vehicle:instruments`                    | expedition     | Depth, hull and charge of a piloted vehicle, or null   |
| `shelter:changed`                        | expedition     | The player went into or out of dry air, and its power  |
| `save:requested/completed/failed/loaded` | persistence    | Save lifecycle                                         |
| `audio:cue`                              | any            | A sound should be heard (position optional)            |
| `debug:teleport-requested`               | tools          | Developer teleport                                     |

## Services (`services.ts`)

See [ARCHITECTURE.md](ARCHITECTURE.md#services-and-events) for the modules. Key semantics:

- **PhysicsService**: `CharacterBody.position` is the **feet** position. `move(delta)` is
  called once per fixed step with the desired displacement; physics resolves collisions and
  returns what was applied and whether the body is grounded.
  The optional `trySetHeight(height)` resizes the capsule in place (feet fixed); growing is
  refused, without change, when blocked. Callers keep the current stance when it is missing
  or returns false.
- **RenderService**: the optional `assets` (D-026) loads GLBs and KTX2 textures once per URL
  per renderer and hands out independent `AssetLease`s. Treat the leased asset as immutable:
  clone or instance it, replace materials only on clones, and release the lease after the last
  placement is removed. Release results that arrive after their owner has unloaded. Load on
  demand, never per frame; fall back to placeholders when `assets` is absent.
  Use `render.add(root, 'viewmodel')` for first-person hands and held tools. This layer
  uses camera-local metres, +Y up, −Z forward, 58° vertical field of view and a 1 cm to
  3 m depth range. The renderer clears depth after the world. Remove the root with
  `render.remove(root)` before disposing or releasing its assets. Keep body and interaction
  targets in the world.
  The optional `setSeaShade` puts the shadow of one long body on the sea bed. The last caller wins,
  so only one system may use it.
- **WorldService**: `heightAt` returns `null` where nothing is loaded; callers must handle it.
  `setFocus` is called every frame with the player position. The optional `waterSurfaces`
  (D-027) lists validated water footprints for rendering (XZ, `min` inclusive, `max`
  exclusive), stable for the world's lifetime; `sampleWater` stays authoritative for gameplay.
  `addAirPocket` holds the sea out of a built or moving space; `sampleWater` then answers for the
  air inside, with `around` as the depth of sea above it. `addWaterMover` adds something that
  pushes the sea about: it is asked for every sample in open water, and what it writes is added to
  the authored current, so keep it cheap and return false when it is far away.
- **SkyService** (optional: a world without hours has none): the hour, the weather and what they do,
  as levels from 0 to 1. `daylight` already counts cloud. `outlook()` tells how long a sleeper
  would rest and until when; whoever then calls `pass(seconds)` also moves their own systems on by
  the same time, using `ahead(seconds)` for the sunlight in between.
- **SurvivalService** (optional): the mode, how the explorer is as levels from 0 to 1, what it
  feels like in degrees, the depth the suit is rated for and what is doing harm now, if anything.
  Read it for instruments and feedback. Never use it to decide what somebody may do.
- **InputService**: actions, not keys. Bindings use `KeyboardEvent.code` (layout-independent)
  and are rebindable. `wasPressed` is true for exactly one frame.
- **DiscoveryService**: `record` returns false for duplicates and unmet prerequisites.
  `proposeConnection` earns an insight only for an exact match of a `connection` trigger, and
  gives no hint otherwise. `hasInsight` is for presentation only; **never gate on it**.
- **PersistenceService**: providers register once at boot; `load` restores all registered
  sections atomically.
- **AudioService**: `play` returns `null` while audio is locked by the browser.

## Systems (`system.ts`)

`GameSystem { id, order, init?, fixedUpdate?, update?, dispose? }`. Fixed step is 1/60 s. Use
the `SYSTEM_ORDER` band for your module and keep per-frame work inside your budget.

## Content schemas (`content.ts`)

All definitions share `schemaVersion: 1`, `id`, optional `deprecated`. Objects are strict:
unknown fields are errors.

| Kind          | Key fields                                                                                                                                                                     |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `regions`     | `name`, `biome`, `bounds {min,max}`, `adjacent[]`, `spawn?`, `ambience?`, `notes?`                                                                                             |
| `discoveries` | `region`, `type`, `title`, `observation`, `trigger`, `location?`, `chapter?`, `storyMoment?`, `relatedDiscoveries[]`, `reveals[]` (patterns), `prerequisites[]`, `spoilerTier` |
| `patterns`    | `description` (internal), `spoilerTier`                                                                                                                                        |
| `insights`    | `title`, `statement`, `supportedBy[]`, `earnedBy[]` (`connection` / `solution` / `observation`), `recontextualizes[] {discovery, annotation}`, `spoilerTier`                   |
| `puzzles`     | `region`, `mechanism` (internal), `explainedBy[]` (insights, author-facing), `spoilerTier`                                                                                     |
| `creatures`   | `name`, `regions[]`, `model?`, `scanDiscovery?`, `habit?`, `grounds[] {at, radius, count}`, `round[]?`, `spoilerTier`                                                          |
| `structures`  | `name`, `region`, `model?`, `position?`, `discoveries[]`, `spoilerTier`                                                                                                        |
| `story`       | `title`, `regions[]`, `opening {title, subtitle, beats[], firstGoal}`, `arrivalCards[]`, `chapters[]`, `goals[]`, `equipmentGrants[]`, `revelation?`, `spoilerTier`            |
| `items`       | `name`, `description`, `source?`, `category`, `stack`, `icon`, `tint`, `equipment? {slot, effects}`, `use?`                                                                    |
| `recipes`     | `group`, `ingredients[]`, `result`, `power`, `seconds`, `unlock` (`start` / `materials` / `blueprint`), `fragments?`                                                           |
| `deposits`    | `region`, `name`, `model`, `yields[]`, `toolTier`, `seconds`, `regrowSeconds`, `sites [x, z, size][]`                                                                          |
| `salvage`     | `name`, `model`, `at [x, z]`, `heading`, `parts[] {part, label, toolTier, seconds, yields[], blueprint?, note?}`                                                               |

`interaction:focus-changed` can carry `label` (names the target), `blocked` (the action cannot
succeed yet, shown without a key) and `scan` (a second action on the scan key).

The optional `storyMoment.motif` holds three integers from 0 to 4. These
scale degrees set the spacing of three glints and the pitches of three notes.
The reader passes them to the score in `PlayOptions.motif` on first play and
replay. They have no effect on interaction, discovery or saves. Sites without
a motif keep the ordinary light and score.

An `all_discoveries` condition can include `followUps`, a map from IDs in its
`discoveries` list to short questions. After a partial survey, gameplay presents
the question for the first outstanding observation, falling back to the goal
prompt. Text can change while the goal ID stays the same.
The HUD reads the emitted text and derives counts from the same records.
No extra state is saved.

### Graph validation (`tools/validators/content-graph.ts`)

Errors (fail CI): duplicate IDs, missing references, invalid bounds, self-prerequisites,
prerequisite cycles, unreachable discoveries, unreachable insights, duplicate connection members.
Warnings: unused or lonely patterns (a pattern needs at least two discoveries), isolated
discoveries, insights earned only by observation, references to deprecated content.

## Save format (`save.ts`)

```jsonc
{
  "format": "beyond-the-known-save",
  "envelopeVersion": 1,
  "gameVersion": "0.1.0+abc1234",
  "slot": "slot_1",
  "createdAt": "…",
  "updatedAt": "…",
  "playtimeSeconds": 1234.5,
  "sections": {
    "discovery": { "version": 1, "data": { "discoveries": [], "insights": [] } },
  },
}
```

- Section keys: `player`, `discovery`, `world`, `puzzles`, `settings`, `expedition`, `survival`
  (adding one is minor). A provider's optional `reset()` runs when a save has no such section, so an older save
  starts that system empty instead of keeping what the page held.
- When a section's data shape changes, bump its `version` and add a
  `SaveMigration { from, migrate }`. Migrations are never deleted.
- A section newer than the running game is rejected (no silent data loss).
