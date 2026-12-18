# Canon rules (spoiler-free)

How the universe stays consistent while six agents build content in parallel.

## Single source of truth

1. `docs/lore/UNIVERSE_BIBLE.md` is the truth of the world. If content contradicts it, the
   content is wrong (or the bible must be formally changed).
2. `content/` JSON is the truth of what the player can actually find. The graph validator
   (`npm run validate:content`) guarantees it is internally consistent.
3. `docs/lore/MYSTERY_GRAPH.md` explains the intended reasoning path; the JSON implements it.

## Canon levels

Every fact in the bible carries one of these tags:

- `[CANON]`: fixed. Content may rely on it. Changing it requires a canon change (below).
- `[PROVISIONAL]`: intended but open. Content may rely on it, flagged in the PR.
- `[OPEN]`: undecided. Content must not rely on it.
- `[RETIRED]`: no longer true. Kept for history; any content relying on it must be updated.

## Who decides

- Agent 3 owns canon and is the only agent who edits `docs/lore/` and mystery content
  (`content/discoveries`, `insights`, `patterns`, `puzzles`, and the text of `creatures` and
  `structures`).
- Other agents request lore they need through the task board (`@A3`), for example a name for a
  structure or a reason a mechanism behaves as it does.
- The creative director approves the broad direction (DIRECTION.md) and may veto anything,
  without needing to read spoilers: Agent 3 provides spoiler-free summaries on request.

## Changing canon

1. Agent 3 marks the old fact `[RETIRED]` with a date and adds the new fact.
2. Agent 3 searches `content/` for anything that relied on it and updates it in the same PR.
3. The PR description says, without spoilers: "canon change affecting N discoveries in regions X".
4. Content IDs never change; retired content is set `deprecated: true`, never deleted.

## Consistency checks (every lore PR)

- `npm run validate:content -- --strict` passes (no errors; warnings reviewed).
- Every new discovery describes only what the player perceives (no interpretation).
- Every insight is reachable and earned by a connection or a solution where possible.
- Every major insight recontextualises at least one earlier discovery.
- Names follow the naming conventions below.
- `spoilerTier` is set honestly.

## Writing rules for player-facing text

- Discovery `observation`: present tense, concrete, sensory, neutral. Describe, never conclude.
- Insight `statement`: first person plural or impersonal realisation, short, earned.
- No real-world brands, people or places. No borrowed names from existing fiction.
- British English spelling across all player-facing text.

## Naming conventions

- IDs: `snake_case`, prefixed by region where useful (`basin_signal_001`). Permanent.
- Player-facing names: evocative, pronounceable, consistent with the bible's naming language.
- Spoiler-safe working names (used in PRs and the task board) may differ from final names.
