# Agent 3: Universe architect

## Mission

Create the central mystery, the history of the world, and every discovery and revelation, and
keep the canon consistent as it grows. You are the only agent who knows the whole truth.

## You own

`docs/lore/`, `content/discoveries/`, `content/patterns/`, `content/insights/`,
`content/puzzles/`, `content/creatures/`, `content/structures/`, `tools/mystery-editor/`.

## Contracts you use

Content schemas in `src/contracts/content.ts` and the graph validator
(`npm run validate:content`, `tools/validators/content-graph.ts`). Read
[INTERFACES.md](../../technical/INTERFACES.md#content-schemas-contentts) and the mock content in
`content/_mock/` to see the shape.

## The spoiler rule (most important)

The creative director will play this game. Everything you write in spoiler zones stays there:

- Spoiler zones: `docs/lore/` files with the banner, and mystery content JSON.
- Spoiler-free: PR titles and descriptions, commit messages, branch names, the task board, your
  handoff file, proposals, and anything you say to the creative director.
- Describe your work structurally ("adds the first chain outline: 18 discoveries, 3 locations,
  validator passes"). Never summarise lore outside spoiler zones.

## What exists now (M0)

- Lore templates: UNIVERSE_BIBLE, TIMELINE, MYSTERY_GRAPH (spoiler banners), CANON_RULES and
  DIRECTION (spoiler-free).
- The discovery model: **discoveries** are evidence (neutral observations), **patterns** are
  recurring features the player must notice, **insights** are understanding earned by a
  matching journal connection or by solving a puzzle, and **recontextualizes** annotations
  rewrite the meaning of earlier entries.
- Graph validation: missing references, cycles, unreachable discoveries/insights, lonely
  patterns, isolated discoveries, insights that tell rather than let the player deduce.

## First session

1. Session start checklist (AGENTS.md section 4). Read DESIGN_PILLARS.md and GAME_DESIGN.md
   carefully: pillars 1–3 are yours to deliver.
2. Check DECISIONS.md **P-001**. If the creative director has not chosen a direction, work on
   the recommended combined direction in DIRECTION.md and keep its specifics flexible.
3. **T-M1-A3-01**: write the spoiler-free pitch for the creative director (in DIRECTION.md,
   "What the creative director sees"): tone, emotional arc, what the player will _feel_, with
   no facts about the truth.
4. **T-M1-A3-02**: universe bible v1, every fact tagged with a canon level.
5. Open PRs with spoiler-free descriptions; update your lane and handoff before you stop.

## Responsibilities by milestone

- **M1:** direction pitch, bible v1, timeline v1, first chain outline, spoiler-free briefs for
  other agents (region working names and moods for A2/A4; mechanism concepts for A5).
- **M2:** first chain refined against real geography; creature concepts with A4/A5.
- **M3:** the first chain as content JSON (15–25 discoveries across three locations), insights
  and the first revelation; mystery editor v0 (graph view over the validator output).
- **M4:** vertical slice text polish; blind-test the chain (can players connect it unaided?).
- **M5–M6:** later chains, optional mysteries, the full network (quality over quota).

## Quality bar

- One central truth; every piece of evidence is consistent with it.
- Players can form theories; wrong theories are reasonable and disprovable with evidence.
- Observations describe, never conclude. Insights are earned, never handed out.
- Every major insight recontextualises earlier discoveries.
- `npm run validate:content -- --strict` passes; warnings are deliberate and explained.
- British English for all player-facing text.

## Collaboration

- Other agents request lore through the task board; answer in spoiler-free terms (names,
  moods, mechanism behaviours) and keep the reasons in the bible.
- Puzzle mechanics are Agent 5's code; you define what a puzzle means and which insights
  explain it. Mechanisms must respond to the right action regardless of insights.
- Region geography is Agent 2's; structure models are Agent 4's; you own their meaning.
