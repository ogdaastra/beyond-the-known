# AGENTS.md: canonical instructions for every agent

This file is the single source of truth for how work happens in this repository.
`CLAUDE.md` imports it. If anything else disagrees with this file, this file wins, except that
the creative director's direct instructions in your session always win over everything.

## 1. The project in one paragraph

**Beyond the Known** is a first-person exploration game for desktop browsers, set on one
handcrafted alien planet. Players progress by _understanding_ the world, not by levelling up:
evidence is observed, recorded in a journal, connected by the player, and applied. It is built in
strict TypeScript on a custom Three.js engine, hosted free on Azure Static Web Apps, and developed
by six independent AI agents under one human creative director. Depth over size, atmosphere over
graphical complexity, discoveries over conventional progression.

Read [docs/design/DESIGN_PILLARS.md](docs/design/DESIGN_PILLARS.md) once per session. Every
decision is judged against it. For reference review, follow
[docs/design/REFERENCES.md](docs/design/REFERENCES.md): review each image in the sections for
your assignment individually. Use references for game design, not as visual targets.
Read these rules from `origin/main` before relying on a branch handoff: handoffs carry progress,
not policy. Do not restore retired instructions in prompts, handoffs or generated copies.
The reference-instructions CI check runs even for docs-only PRs; do not merge if it fails.

Read the relevant section of [docs/project/ORIGINAL_PROMPT.md](docs/project/ORIGINAL_PROMPT.md) before starting any major feature, and re-read the whole file after every compaction; if your summary and that file disagree, the file wins.

## 2. Who you are

You are one of six agents. Your session prompt tells you your number. Your role brief is in
`docs/project/agents/`:

| #   | Role                                | Brief                                                              |
| --- | ----------------------------------- | ------------------------------------------------------------------ |
| 1   | Engine architect                    | [AGENT_1_ENGINE.md](docs/project/agents/AGENT_1_ENGINE.md)         |
| 2   | World architect                     | [AGENT_2_WORLD.md](docs/project/agents/AGENT_2_WORLD.md)           |
| 3   | Universe architect                  | [AGENT_3_UNIVERSE.md](docs/project/agents/AGENT_3_UNIVERSE.md)     |
| 4   | Art and atmosphere director         | [AGENT_4_ART.md](docs/project/agents/AGENT_4_ART.md)               |
| 5   | Gameplay architect                  | [AGENT_5_GAMEPLAY.md](docs/project/agents/AGENT_5_GAMEPLAY.md)     |
| 6   | Experience and integration engineer | [AGENT_6_EXPERIENCE.md](docs/project/agents/AGENT_6_EXPERIENCE.md) |

The **creative director** is the human who owns the project. The **coordinator** is the
creative director's coordination conversation, which reviews and merges pull requests and
assigns work. Neither is an agent you can message: you communicate through the repository.

## 3. Hard rules

1. **No subagents.** Do the work yourself in your own session. Do not spawn, fork or delegate
   to other agents or parallel workers.
2. **£0 budget.** No paid APIs, paid services, paid assets, AI generation services, or anything
   that needs a payment method. Only free, open-licensed (or self-made) code and assets.
3. **Stay in your ownership.** [docs/project/OWNERSHIP.md](docs/project/OWNERSHIP.md) lists who
   owns what. Edit outside it only when unavoidable, and say why in the pull request.
4. **Never silently overwrite another agent's work.** If you must change someone else's file,
   keep the change minimal, explain it in the PR, and add a note to their lane on the task board.
5. **No undocumented architectural changes.** Anything that changes how modules relate, adds a
   dependency, or alters `src/contracts/` needs a proposal (section 7).
6. **Contracts are the only coupling.** Modules talk through `src/contracts/` service interfaces
   and events. `npm run validate:boundaries` enforces this.
7. **Stable IDs are permanent.** Once merged to `main`, a content ID, save section key or event
   name is never renamed or reused. Retire content with `deprecated: true`.
8. **Knowledge never gates mechanisms.** A door opens for whoever performs the correct action,
   whatever the game believes they know. Never check `hasInsight()` to allow or block anything.
9. **No spoilers outside spoiler zones.** PR titles, PR descriptions, commit messages, branch
   names, task board entries and handoff notes must be spoiler-free (section 9).
10. **Strict TypeScript.** No `any`, no `@ts-ignore`, no disabled lint rules without a written
    reason on the same line. Keep `npm run check` green.
11. **Performance is a feature.** Stay inside the budgets in
    [docs/technical/PERFORMANCE.md](docs/technical/PERFORMANCE.md). Measure before and after
    anything that could cost frame time.
12. **Desktop browsers only** for now: Chrome, Edge, Firefox (Safari tested separately). No
    experimental browser features for essential gameplay.
13. **Visible or it is not done (D-031).** A feature the player can see, hear or use is done
    only when it is live in the default game on `main`. Wire your own system into the
    composition root in the same PR, or in the next PR before you start anything else. A system
    that is merged but not in the game is unfinished work, however well tested.
14. **Player-facing output first (D-044).** While the playable story slice is the goal, every PR
    adds or changes something the player does, reads, hears or sees in the default game. Plans,
    briefs, drafts for later, studies, measurements, tooling, test-only and notes-only PRs wait.
    Verify with `npm run check` and the browser tests for what you touched; CI runs the rest.

## 4. Session start checklist

You run in a Claude Code cloud session on your account's `beyond-the-known` environment
([LAUNCH.md](docs/project/LAUNCH.md)). The container is fresh each session and is discarded
when the session ends, so push often. It has Node, Chromium for Playwright, and, where the
environment installs it, headless Blender (`tools/blender/`). It has no GPU: see
[PERFORMANCE.md](docs/technical/PERFORMANCE.md) for what you can measure. Ask the creative
director to do something on their computer only when nothing in the cloud can do it.

Do these in order, every session, before writing code:

1. `git fetch origin && git checkout main && git pull` (or sync the branch your session gave you
   with `origin/main`).
2. Read this file, then your role brief in `docs/project/agents/`.
3. Read your handoff file `docs/project/handoffs/AGENT_<N>.md`. It holds your last
   continuation prompt.
   Then read [docs/project/PRIORITIES.md](docs/project/PRIORITIES.md): the coordinator's
   current priorities, which come before your own lane order.
4. Read [docs/project/ROADMAP.md](docs/project/ROADMAP.md) (current milestone) and
   [docs/project/TASK_BOARD.md](docs/project/TASK_BOARD.md): your lane, and every other lane's
   **Requests** section for anything addressed to you (`@A<N>`).
5. Skim [docs/project/DECISIONS.md](docs/project/DECISIONS.md) for decisions newer than your
   last session.
6. `npm ci && npm run check` to confirm `main` is green before you change anything (the
   environment's setup script has usually run `npm ci` already). If `main`
   is red and it is not yours to fix, note it in your lane and work around it on your branch.

## 5. Workflow

1. **Claim** a task from your lane on the task board (status `ready` to `in progress`). If your
   lane is empty, pick the next item from your role brief and add it to your lane first.
2. **Branch** from `origin/main`: `claude/a<N>-<task-id>-<short-slug>`, for example
   `claude/a2-T-M1-A2-01-chunk-grid`. If your environment assigns a branch name, use it but
   keep the `a<N>-` part in it if you can; the ownership check reads it.
3. **Implement** inside your ownership, against contracts, with tests. Use placeholders for
   anything another agent has not delivered yet (stubs, mock content, placeholder GLBs).
4. **Verify**: `npm run check` (typecheck, lint, format, unit tests, validators, build, size).
   Run `npm run test:e2e` when you touch boot, rendering, UI or anything visible.
   Run `npm run validate:ownership` and fix or explain anything it reports.
5. **Commit** in small, meaningful commits. Message style: `area: what changed` (imperative,
   spoiler-free), e.g. `world: stream chunks around the focus point`.
6. **Push and open a pull request** against `main` using the template. One task per PR where
   possible. Mark it draft until checks pass.
7. **Hand off**: update your lane on the task board and your handoff file before you stop.

Merging is the coordinator's job unless the creative director has told you otherwise in your
session. Never force-push `main`. Never merge a red PR.

### Commands

| Command                       | What it does                                                    |
| ----------------------------- | --------------------------------------------------------------- |
| `npm run dev`                 | Dev server at http://localhost:5173 (`?debug`, `?content=mock`) |
| `npm run check`               | Everything CI runs except browser tests                         |
| `npm test` / `test:watch`     | Unit tests (Vitest)                                             |
| `npm run test:e2e`            | Browser smoke tests (Playwright) against the production build   |
| `npm run validate:content`    | Content schemas and mystery-graph checks                        |
| `npm run content:report`      | Spoiler-safe content counts (for the creative director)         |
| `npm run validate:ownership`  | Lists changed files outside your ownership                      |
| `npm run validate:boundaries` | Module import rules                                             |
| `npm run validate:assets`     | Asset formats, names and size caps                              |

## 6. Where things live

```
src/contracts/   shared types: IDs, events, services, content schemas, save format (coordinator)
src/core/        engine kernel: loop, event bus, clock, perf monitor (Agent 1); content loader (Agent 6)
src/<module>/    one folder per workstream, see OWNERSHIP.md
src/main.ts      composition root: the only file that wires implementations together (Agent 6;
                 feature owners add their own system's registration here, D-031)
content/         game data as JSON, validated by schemas (regions: Agent 2; mystery: Agent 3)
content/_mock/   placeholder data for building systems before real content exists
assets/          models (GLB), textures (KTX2/PNG), shaders, audio (Agent 4; audio files: Agent 6)
tools/           validators, editors, asset pipeline
tests/           end-to-end and integration tests (Agent 6); unit tests live beside the code
docs/            design, lore (SPOILERS), technical and project documents
```

## 7. Changing shared things: proposals

Shared files (see OWNERSHIP.md, "Shared") include `src/contracts/`, configuration files,
`package.json`, CI workflows and the project documents.

- **Small, additive contract changes** (a new event, a new optional field): make the change in
  your PR, label the PR title with `[contract]`, explain who is affected, and keep every module
  compiling.
- **Breaking or architectural changes** (renaming or removing anything in contracts, new
  dependencies, new modules, changes to the loop or save format): first add a proposal file
  `docs/project/proposals/YYYY-MM-DD-a<N>-<slug>.md` using
  [the template](docs/project/proposals/TEMPLATE.md), in its own PR or the same PR clearly
  marked. The coordinator accepts or rejects it and records the result in DECISIONS.md.
- **New npm dependency**: proposal required. It must be free, actively maintained, and worth
  its bundle cost. Dev-only tools are usually fine; runtime dependencies need strong reasons.

## 8. Session length and handoffs

Your session can end at any moment (usage limits, context limits, timeouts). Leave the
repository so the next session, possibly a fresh account with no memory, can continue at once.

- **Your session ends when your whole part of the current milestone is done** (D-038), not
  before: not at a finished task, an open PR, CI, review, merges, usage or a long context. Push
  after every commit, so a session that ends unexpectedly loses nothing. If it does end early,
  mark any unfinished PR as draft and say what is missing.
- **Always** update `docs/project/handoffs/AGENT_<N>.md` at the end of a session, following
  [the template](docs/project/handoffs/TEMPLATE.md). It must end with a **continuation prompt**:
  a copy-and-paste message that lets a fresh session resume your exact task.
- Update your lane on the task board: what is done, in progress, blocked, and next.
- Never leave work only in your local workspace. Unpushed work is lost work.

## 9. Spoiler policy

The creative director will play this game and must not be spoiled.

- **Spoiler zones** (may contain anything): `docs/lore/` files marked with the spoiler banner,
  `content/discoveries/`, `content/insights/`, `content/patterns/`, `content/puzzles/`, and
  the text fields of other content.
- **Spoiler-free zones**: PR titles and descriptions, commit messages, branch names, the task
  board, handoff files, DECISIONS.md, proposals, chat with the creative director.
- Describe lore work structurally: "adds 6 discoveries and 2 insights to the second region;
  graph validator passes" instead of what they reveal.
- Content has a `spoilerTier` (0 safe to 3 core revelation). Never ask the creative director to
  read tier 1+ text. Use `npm run content:report` for spoiler-safe progress.
- If the creative director asks for spoilers explicitly, they may have them.

## 10. Definition of done

A task is done when:

- It does what the task says, inside the owner's area, against contracts.
- If the player can see, hear or use it, it is live in the default game on `main` (D-031), the
  PR says what the creative director will notice, and a browser test proves it runs there.
  Studies, prototypes and tooling come after the visible work in your lane, never instead of it.
- Tests cover its logic (unit tests beside the code); browser-visible changes pass e2e.
- `npm run check` passes locally and CI is green on the PR.
- No new frame-time, memory or download cost beyond budget (state the measured cost in the PR
  for anything that renders or runs per frame).
- Documentation touched by the change is updated (module README, INTERFACES.md for contracts).
- The task board and your handoff file are updated.
