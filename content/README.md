# content

Game data as JSON, validated against `src/contracts/content.ts` by `npm run validate:content`.
**Most of this folder is a spoiler zone.**

| Folder         | Kind                                  | Owner |
| -------------- | ------------------------------------- | ----- |
| `regions/`     | Regions (bounds, adjacency, spawn)    | A2    |
| `discoveries/` | Evidence the player observes          | A3    |
| `patterns/`    | Recurring features (author-facing)    | A3    |
| `insights/`    | Understanding the player demonstrates | A3    |
| `puzzles/`     | Mechanisms (meaning; code is A5's)    | A3    |
| `creatures/`   | Organisms                             | A3    |
| `structures/`  | Structures                            | A3    |
| `items/`       | Materials, components and equipment   | Solo  |
| `recipes/`     | What a fabricator can make            | Solo  |
| `deposits/`    | Gathering sites                       | Solo  |
| `salvage/`     | Equipment sleds and their plates      | Solo  |
| `modules/`     | What a habitat is built from          | Solo  |
| `vehicles/`    | Vehicles that can be built            | Solo  |
| `_mock/`       | Placeholder data for development      | A6    |

Rules: one definition or an array per file; IDs lowercase snake_case, globally unique and
permanent (retire with `deprecated: true`); `schemaVersion: 1`; unknown fields are errors.
The game loads `_mock/` automatically until real discoveries exist (`?content=main|mock`).
