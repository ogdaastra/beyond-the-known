---
paths:
  - 'content/**'
  - 'docs/lore/**'
  - 'tools/mystery-editor/**'
---

# Story and content

- Everything here may spoil the game for the creative director. Keep it out of pull requests,
  commits, `docs/project/` and chat: report counts from `npm run content:report`.
- Discoveries are evidence, insights are understanding. An observation says what the player saw and
  never what it means. An insight is earned by a connection or by solving something.
- A major insight should change what an earlier discovery means (`recontextualizes`).
- There is one truth, in `docs/lore/UNIVERSE_BIBLE.md`. Check new evidence against it, and follow
  `docs/lore/CANON_RULES.md` when you add to it.
- Player-facing text is in British English.
- Place finds on real ground: use surveyed positions, check them at eye height, and make sure the
  player can reach and leave them by ordinary movement.
- Unknown fields are errors, and IDs are lowercase `snake_case`, unique across every kind.
- Finish with `npm run validate:content -- --strict`. Explain any warning you leave.
