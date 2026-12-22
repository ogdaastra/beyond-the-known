# Beyond the Known

A first-person exploration game for desktop browsers, set on one handcrafted alien planet,
where progress comes from understanding the world rather than levelling up.

**Play it:** https://beyond-the-known-smoky.vercel.app

> **Coding sessions:** read [AGENTS.md](AGENTS.md) first.
> **Creative director:** see [docs/project/ROADMAP.md](docs/project/ROADMAP.md) for where the game
> is and [docs/project/LAUNCH.md](docs/project/LAUNCH.md) for setup. Avoid `docs/lore/` and
> `content/` unless you want spoilers.

## Quick start

Requires Node.js 22.12+ and Git.

```bash
npm ci
npm run dev        # http://localhost:5173  (add ?debug for the performance readout)
npm run check      # typecheck, lint, format, unit tests, validators, build, size budget
npm run test:e2e   # browser smoke tests (first time: npx playwright install chromium)
```

The game loads the real content. Add `?content=mock` for placeholder data.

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
| CI / deploy | GitHub Actions, Vercel (Azure Static Web Apps as fallback)             |
| Assets      | glTF binary (GLB), KTX2 textures, authored in code or headless Blender |

## Repository map

| Path              | Purpose                                                                                    |
| ----------------- | ------------------------------------------------------------------------------------------ |
| `src/contracts/`  | Shared interfaces between all modules                                                      |
| `src/core/`       | Engine kernel (loop, events, clock, perf, content loader)                                  |
| `src/<module>/`   | Rendering, physics, world, player, discovery, gameplay, expedition, audio, UI, persistence |
| `src/main.ts`     | Composition root                                                                           |
| `content/`        | Game data (regions, discoveries, insights, puzzles…)                                       |
| `assets/`         | Models, textures, shaders, audio                                                           |
| `tools/`          | Validators, editors, asset pipeline                                                        |
| `tests/`          | Browser and integration tests                                                              |
| `.claude/`        | Rules for particular folders, and skills for shipping, playing and polishing               |
| `docs/design/`    | Game design, pillars, art direction                                                        |
| `docs/lore/`      | Universe bible and mystery (**spoilers**)                                                  |
| `docs/technical/` | Architecture, interfaces, performance                                                      |
| `docs/project/`   | Roadmap, feature checklist, notes, decisions, prompts                                      |

## Team

A human creative director, who owns the vision and plays the game without knowing its story, and one AI
developer, who builds all of it.
