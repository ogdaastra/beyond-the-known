# Ownership

Every path has exactly one owner. The machine-readable version is
[ownership.json](ownership.json), used by `npm run validate:ownership`. If they disagree,
`ownership.json` wins and this file must be fixed. The most specific path wins
(`src/rendering/materials/` is Agent 4's even though `src/rendering/` is Agent 1's).

## Agents

| Agent | Role                                | Owns                                                                                                                                                                                                                                                                         |
| ----- | ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A1    | Engine architect                    | `src/core/` (except `src/core/content/`), `src/rendering/` (except `materials/`), `src/physics/`, `tests/perf/`, `docs/technical/PERFORMANCE.md`                                                                                                                             |
| A2    | World architect                     | `src/world/`, `content/regions/`, `tools/world-editor/`, `docs/design/world/`, `public/streamed/`                                                                                                                                                                            |
| A3    | Universe architect                  | `docs/lore/`, `content/discoveries/`, `content/patterns/`, `content/insights/`, `content/puzzles/`, `content/creatures/`, `content/structures/`, `tools/mystery-editor/`                                                                                                     |
| A4    | Art and atmosphere director         | `assets/`, `src/rendering/materials/`, `tools/asset-pipeline/`, `tools/blender/`, `docs/design/ART_DIRECTION.md`                                                                                                                                                             |
| A5    | Gameplay architect                  | `src/player/`, `src/gameplay/`, `src/discovery/`                                                                                                                                                                                                                             |
| A6    | Experience and integration engineer | `src/ui/`, `src/audio/`, `src/persistence/`, `src/core/content/`, `src/main.ts` (feature owners may add their own registration, D-031), `index.html`, `public/`, `tests/`, `tools/validators/`, `tools/cloud/`, `content/_mock/`, `playwright.config.ts`, `vitest.config.ts` |

Notes:

- Audio _files_ live in `assets/audio/` (Agent 4's folder) but are chosen and integrated by
  Agent 6. Agent 6 may add files there; Agent 4 reviews naming and budget.
- Puzzle _mechanics_ (code) are Agent 5's; puzzle _meaning_ (content JSON) is Agent 3's.
- Creature _behaviour_ is Agent 5's, creature _models_ Agent 4's, creature _lore and content_
  Agent 3's.
- Structure _placement_ in the world is Agent 2's (world editor), structure _content_ Agent 3's,
  structure _models_ Agent 4's.
- Unit tests live beside the code and belong to the code's owner.

## Shared (coordinator approval required)

`src/contracts/`, `AGENTS.md`, `CLAUDE.md`, `README.md`, `package.json`, `package-lock.json`,
TypeScript, Vite and ESLint configuration, `.github/`, editor and formatting configuration,
`docs/technical/ARCHITECTURE.md`, `docs/technical/INTERFACES.md`, `docs/design/GAME_DESIGN.md`,
`docs/design/DESIGN_PILLARS.md`, everything in `docs/project/` except the commons below, and the
top-level READMEs of `content/`, `assets/`, `src/` and `tools/`.

Agent 6 drafts CI and deployment changes in `.github/`; the coordinator approves them.

## Commons (every agent, own part only)

- `docs/project/TASK_BOARD.md`: edit only your own lane.
- `docs/project/handoffs/AGENT_<N>.md`: your own file only.
- `docs/project/proposals/`: add new files; do not edit other agents' proposals.

## Crossing ownership

Sometimes the right fix is in someone else's file. Then:

1. Keep the change minimal and directly necessary for your task.
2. Explain it in the PR under "Ownership".
3. Add a line to the owner's attention in your lane's **Requests** (`@A<N> FYI: changed …`).
4. Never rewrite, reformat or "tidy" another agent's code beyond the necessary change.
