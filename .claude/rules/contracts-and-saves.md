---
paths:
  - 'src/contracts/**'
  - 'src/persistence/**'
  - 'src/main.ts'
---

# Contracts, saves and wiring

- Services do things, events report facts that already happened (`domain:past-tense`, plain data).
- Prefer additions: a new event, an optional field, a method with a stub. Update
  `docs/technical/INTERFACES.md` in the same pull request and start its title with `[contract]`.
- For a rename, a removal or a change of meaning, change every caller in the same pull request and
  record why in `docs/project/DECISIONS.md`. Merged IDs, event names and save keys never change.
- When a save section changes shape, raise its `version` and add a migration. Migrations are never
  deleted. Test with a save from before the change and with a damaged one.
- `src/main.ts` only chooses implementations and connects them. Put behaviour in the module.
