# Beyond the Known

A first-person exploration game for desktop browsers, set on one handcrafted alien planet,
where progress comes from understanding the world rather than levelling up.

> **Agents:** read [AGENTS.md](AGENTS.md) before doing anything.
> **Creative director:** start with [docs/project/ROADMAP.md](docs/project/ROADMAP.md) and the
> launch checklist in [docs/project/LAUNCH.md](docs/project/LAUNCH.md). Avoid `docs/lore/` and
> `content/` unless you want spoilers.

## Quick start

Requires Node.js 22.12+ and Git.

```bash
npm ci
npm run dev        # http://localhost:5173  (add ?debug for the performance readout)
npm run check      # typecheck, lint, format, unit tests, validators, build, size budget
npm run test:e2e   # browser smoke tests (first time: npx playwright install chromium)
```

Until real content exists the game loads placeholder data from `content/_mock/`. Force either
set with `?content=mock` or `?content=main`.

## Technology

| Area        | Choice                                                                 |
| ----------- | ---------------------------------------------------------------------- |
| Language    | TypeScript (strict)                                                    |
| Rendering   | Three.js on WebGL 2 (WebGPU later, optional)                           |
| Physics     | Rapier (`@dimforge/rapier3d-compat`)                                   |
| Build       | Vite                                                                   |
| Data        | JSON content validated with Zod schemas                                |
| Saves       | IndexedDB, versioned sections, export/import                           |
| Tests       | Vitest (unit), Playwright (browser)                                    |
| CI / deploy | GitHub Actions, Azure Static Web Apps (free plan)                      |
| Assets      | glTF binary (GLB), KTX2 textures, authored in code or headless Blender |

## Repository map

| Path              | Purpose                                                                        |
| ----------------- | ------------------------------------------------------------------------------ |
| `src/contracts/`  | Shared interfaces between all workstreams                                      |
| `src/core/`       | Engine kernel (loop, events, clock, perf, content loader)                      |
| `src/<module>/`   | Rendering, physics, world, player, discovery, gameplay, audio, UI, persistence |
| `src/main.ts`     | Composition root                                                               |
| `content/`        | Game data (regions, discoveries, insights, puzzles…)                           |
| `assets/`         | Models, textures, shaders, audio                                               |
| `tools/`          | Validators, editors, asset pipeline                                            |
| `tests/`          | Browser and integration tests                                                  |
| `docs/design/`    | Game design, pillars, art direction                                            |
| `docs/lore/`      | Universe bible and mystery (**spoilers**)                                      |
| `docs/technical/` | Architecture, interfaces, performance                                          |
| `docs/project/`   | Roadmap, task board, ownership, decisions, handoffs, agent briefs              |

## Team

Six AI agents, each owning one workstream, coordinated through this repository by a human
creative director. See [docs/project/OWNERSHIP.md](docs/project/OWNERSHIP.md).
