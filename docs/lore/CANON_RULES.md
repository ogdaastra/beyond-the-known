# Canon rules (spoiler-free)

How the universe stays consistent as content grows.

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

- The developer decides canon, and writes it down here before building on it. When a feature needs a
  name or a reason, add it to the bible first.
- The creative director approves the broad direction (DIRECTION.md) and may veto anything,
  without needing to read spoilers. Give them spoiler-free summaries when they ask.

## Changing canon

1. Mark the old fact `[RETIRED]` with a date and add the new fact.
2. Search `content/` for anything that relied on it and update it in the same PR.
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
- Spoiler-safe working names (used in pull requests and the feature list) may differ from final names.
