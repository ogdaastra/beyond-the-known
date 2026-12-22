# Architecture

## Overview

Everything runs in the player's browser. Azure Static Web Apps only serves static files: there
is no game server, no database and no inference cost.

```
┌──────────────────────────────── Browser ────────────────────────────────┐
│                                                                          │
│  src/main.ts  (composition root: picks implementations, wires services)  │
│                                                                          │
│  ┌───────────┐ ┌─────────┐ ┌───────┐ ┌────────┐ ┌──────────┐ ┌────────┐  │
│  │ rendering │ │ physics │ │ world │ │ player │ │ discovery│ │gameplay│  │
│  │   (A1)    │ │  (A1)   │ │ (A2)  │ │  (A5)  │ │   (A5)   │ │  (A5)  │  │
│  └─────┬─────┘ └────┬────┘ └───┬───┘ └───┬────┘ └────┬─────┘ └───┬────┘  │
│  ┌─────┴─────┐ ┌────┴──────┐   │         │           │           │       │
│  │   audio   │ │    ui     │ ┌─┴─────────┴───────────┴───────────┴─┐     │
│  │   (A6)    │ │   (A6)    │ │ persistence (A6)                    │     │
│  └─────┬─────┘ └────┬──────┘ └─┬───────────────────────────────────┘     │
│        └────────────┴──────────┴──────────────┐                          │
│                                     ┌─────────┴───────────────────────┐  │
│                                     │ src/contracts: IDs, events,      │  │
│                                     │ services, content schemas, saves │  │
│                                     └─────────┬───────────────────────┘  │
│                                     ┌─────────┴───────────────────────┐  │
│                                     │ src/core: loop, event bus, clock,│  │
│                                     │ perf monitor, content loader     │  │
│                                     └──────────────────────────────────┘  │
│                                                                          │
│  content/*.json (bundled)     assets/* (fetched on demand)     IndexedDB │
└──────────────────────────────────────────────────────────────────────────┘
```

## Principles

1. **Contracts are the only coupling.** Feature modules import `src/contracts` and `src/core`,
   never each other (`npm run validate:boundaries`). This is what lets six agents work in
   parallel without waiting for one another.
2. **Composition root.** `src/main.ts` is the one place that chooses implementations. Each
   service starts as a stub (flat physics, test world, null audio, in-memory saves) and is
   replaced by its owner with a one-line change there.
3. **Content is data.** Regions, discoveries, insights, puzzles, creatures and structures are
   JSON validated by Zod schemas. Adding content never requires engine changes.
4. **Simulation is separate from rendering.** Gameplay and physics run on a fixed 60 Hz step
   using plain-data types (`Vec3` tuples), so they are unit-testable without a GPU.
5. **Events report facts, services perform actions.** A system that wants something done calls
   a service; a system that wants to know what happened subscribes to an event.

## Frame lifecycle

```
requestAnimationFrame
  └─ GameLoop.tick(time)
       ├─ while accumulator ≥ 1/60 s (max 5 steps):   fixedUpdate(1/60) for each system by order
       │    input 0 → player 100 → physics 200 → world 300 → gameplay 400 → discovery 500
       ├─ update(frameDt, alpha) for each system by order   (audio 600, ui 700, render 1000)
       └─ PerfMonitor records frame and per-system CPU time
```

- `SYSTEM_ORDER` bands are in `src/contracts/system.ts`. Pick the band of your module.
- `alpha` is the fraction of a fixed step left over: use it to interpolate visuals between
  simulation states for smooth motion at any refresh rate.
- While paused, `fixedUpdate` stops and `update` keeps running (menus, rendering).

## Services and events

All service interfaces are in `src/contracts/services.ts`, all events in
`src/contracts/events.ts`. See [INTERFACES.md](INTERFACES.md) for the rules and the full list.

| Service              | Owner | Purpose                                                |
| -------------------- | ----- | ------------------------------------------------------ |
| `GameClock`          | A1    | Simulation time, frame count, pause                    |
| `RenderService`      | A1    | Scene, camera, adding objects, quality presets, stats  |
| `PhysicsService`     | A1    | Character bodies, colliders, raycasts (Rapier)         |
| `WorldService`       | A2    | Terrain height, water, regions, streaming focus, spawn |
| `SkyService`         | A2    | Time of day, weather, sunlight, passing time in a rest |
| `InputService`       | A5    | Action-mapped keyboard and mouse, rebinding            |
| `DiscoveryService`   | A5    | Evidence and insights                                  |
| `AudioService`       | A6    | Cues, ambience, listener, volume                       |
| `PersistenceService` | A6    | Versioned save sections, slots, export/import          |
| `ContentService`     | A6    | Typed lookups into the content database                |

## World streaming (Agent 2)

- The world is a grid of square chunks (size decided by Agent 2 in M1, recorded in DECISIONS.md).
- Around the streaming focus: full-detail chunks nearby, low-detail chunks further out, unloaded
  beyond. Distant landmarks are separate always-loaded silhouettes.
- Terrain and collision data for a chunk are prepared in a Web Worker and transferred, never
  generated on the main thread during play.
- Streamed data that is not part of the initial download is emitted under `dist/streamed/`
  (excluded from the initial-download budget).
- Geography and important locations are authored by hand (world editor, `content/regions`).

## Rendering (Agents 1 and 4)

- Three.js `WebGLRenderer` on WebGL 2, sRGB output, ACES filmic tone mapping (baseline).
- Agent 1 owns the renderer, sky, water, terrain shading, shadows, post-processing and quality
  scaling. Agent 4 owns the look: materials (`src/rendering/materials/`), palettes, assets.
- Instancing for vegetation and repeated kit pieces; LODs for everything visible from afar.
- Shadows only near the camera (cascades or a single tight frustum); bake where practical.
- WebGPU is an optional later path; nothing essential may depend on it.

## Content pipeline

```
content/<kind>/*.json ──(Vite import.meta.glob, bundled)──► parseContent (Zod) ──► ContentService
                     └──(npm run validate:content)──► schema + mystery-graph checks in CI
```

- One file may hold one definition or an array. IDs are globally unique across all kinds.
- `content/_mock/` is placeholder data, loaded automatically while no real discoveries exist.
- When content outgrows the initial download, Agent 6 moves to per-region lazy loading behind
  the same `ContentService` interface.

## Persistence (Agent 6)

- A save is an envelope of independent, versioned sections (`player`, `discovery`, `world`,
  `puzzles`, `settings`). Each owner registers a `SaveSectionProvider` with migrations.
- Restoring migrates and validates every section before applying any, so a bad save changes
  nothing. Saves can be exported to and imported from JSON files.
- Storage: IndexedDB (in-memory stand-in during M0).

## Testing strategy

| Layer       | Tool       | Where                          | Owner        |
| ----------- | ---------- | ------------------------------ | ------------ |
| Unit        | Vitest     | `src/**/*.test.ts`, `tools/**` | Module owner |
| Integration | Vitest     | `tests/integration/`           | Agent 6      |
| Browser     | Playwright | `tests/e2e/`                   | Agent 6      |
| Content     | Validator  | `content/`                     | Agent 3 / 6  |
| Performance | Perf runs  | `tests/perf/` (M1)             | Agent 1      |

Browser tests use `window.__BTK_STATUS__` (always present) and `window.__BTK__` (dev builds or
`?debug`) to observe the game.

## Deployment

- CI (`.github/workflows/ci.yml`) runs on every pull request and push to `main`.
- The live site is on Vercel (https://beyond-the-known-smoky.vercel.app, D-047): Vercel's GitHub
  integration builds and deploys every push to `main` with the settings in `vercel.json`.
- Deploy (`.github/workflows/deploy.yml`) still uploads `dist/` to the Azure Static Web Apps
  fallback (https://zealous-ground-02a972e10.6.azurestaticapps.net) after CI passes; see
  docs/project/LAUNCH.md for the token secret.
- `public/staticwebapp.config.json` sets MIME types (`.wasm`, `.glb`, `.ktx2`), caching and
  security headers.
