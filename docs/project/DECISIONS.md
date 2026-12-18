# Decisions

Accepted decisions, newest last. Recorded by the coordinator. Agents propose changes through
`docs/project/proposals/` (see AGENTS.md section 7). Spoiler-free.

Format: `D-<nnn>` accepted, `P-<nnn>` pending the creative director.

## Pending the creative director

| ID    | Question                                               | Recommendation                                                                                               | Blocks                                                  |
| ----- | ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------- |
| P-001 | Direction of the central mystery (A/B/C/D or combined) | Combine all four into one coherent mystery (docs/lore/DIRECTION.md)                                          | Agent 3's bible (works on the recommendation meanwhile) |
| P-002 | Target hardware definition                             | Baseline integrated GPU at 1080p low/30 FPS; target mid-range discrete at 1080p high/60 FPS (PERFORMANCE.md) | Perf acceptance in M1+                                  |
| P-003 | Combat                                                 | None. Danger is environmental                                                                                | Nothing yet                                             |

## Accepted

| ID    | Date       | Decision                                                                                                                                                                          | Why                                                                                         |
| ----- | ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| D-001 | 2026-12-18 | Stack per the master plan: TypeScript (strict), Vite, Three.js (WebGL 2), Rapier, Vitest, Playwright, GitHub Actions, Azure Static Web Apps free plan, IndexedDB saves            | Master plan                                                                                 |
| D-002 | 2026-12-18 | Shared contracts live in `src/contracts/`, owned by the coordinator; modules couple only through them (enforced by `validate:boundaries`)                                         | Six agents must work in parallel against stable interfaces                                  |
| D-003 | 2026-12-18 | Services perform actions; events report facts (`domain:past-tense`, serialisable payloads)                                                                                        | Clear direction of dependency; testable, replayable                                         |
| D-004 | 2026-12-18 | Fixed 60 Hz simulation step with interpolated rendering; systems ordered by `SYSTEM_ORDER` bands                                                                                  | Deterministic gameplay and physics at any refresh rate                                      |
| D-005 | 2026-12-18 | Content is JSON validated by Zod schemas; IDs are lowercase snake_case, globally unique, permanent                                                                                | Content scales without engine changes; saves stay valid                                     |
| D-006 | 2026-12-18 | Evidence (discoveries) and understanding (insights) are separate; insights are earned by connections or solutions; mechanisms never check insights                                | Knowledge-based progression without story flags                                             |
| D-007 | 2026-12-18 | Saves are envelopes of independently versioned sections, one per owning system, with migrations                                                                                   | No agent edits another's save code; old saves keep loading                                  |
| D-008 | 2026-12-18 | Every service starts as a stub wired in `src/main.ts`; owners replace stubs with one-line changes                                                                                 | Nobody waits for anybody                                                                    |
| D-009 | 2026-12-18 | TypeScript pinned to 6.0.x (typescript-eslint does not yet support 7.x); Playwright pinned to 1.63.0 to match the browsers pre-installed in Claude Code cloud containers          | Working toolchain in every agent's environment                                              |
| D-010 | 2026-12-18 | No Git LFS for now; assets committed directly under per-file (8 MB) and total (150 MB) caps                                                                                       | LFS free quota (10 GiB bandwidth/month) is easy to exhaust with six cloning agents and CI   |
| D-011 | 2026-12-18 | Branches `claude/a<N>-<task-id>-<slug>`; per-agent task board lanes and handoff files                                                                                             | Ownership checks and no merge conflicts on shared logs                                      |
| D-012 | 2026-12-18 | Spoiler policy: lore in spoiler zones only; PRs, commits, board and handoffs spoiler-free; `spoilerTier` on content                                                               | The creative director will play the game                                                    |
| D-013 | 2026-12-18 | All GLSL for engine-level rendering lives in `src/rendering/`; Agent 4's material and look shaders in `assets/shaders/` or `src/rendering/materials/`                             | Clear split between engine (A1) and look (A4)                                               |
| D-014 | 2026-12-18 | Azure Static Web App `zealous-ground-02a972e10` (free plan) serves `main`; `deploy.yml` is the only deploy workflow and runs after CI passes. No pull request preview deployments | One build path, red builds never ship, and the free plan allows only 3 preview environments |
