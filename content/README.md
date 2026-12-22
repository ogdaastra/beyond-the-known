# content

Game data as JSON, validated against `src/contracts/content.ts` by `npm run validate:content`.
**Most of this folder is a spoiler zone.**

| Folder         | Kind                                                      |
| -------------- | --------------------------------------------------------- |
| `regions/`     | Regions (bounds, adjacency, spawn)                        |
| `discoveries/` | Evidence the player observes                              |
| `patterns/`    | Recurring features (author-facing)                        |
| `insights/`    | Understanding the player demonstrates                     |
| `puzzles/`     | Mechanisms (their meaning; the code is in `src/gameplay`) |
| `creatures/`   | Organisms                                                 |
| `structures/`  | Structures                                                |
| `items/`       | Materials, components and equipment                       |
| `recipes/`     | What a fabricator can make                                |
| `deposits/`    | Gathering sites                                           |
| `salvage/`     | Equipment sleds and their plates                          |
| `modules/`     | What a habitat is built from                              |
| `vehicles/`    | Vehicles that can be built                                |
| `_mock/`       | Placeholder data for development                          |

Rules: one definition or an array per file; IDs lowercase snake_case, globally unique and
permanent (retire with `deprecated: true`); `schemaVersion: 1`; unknown fields are errors.
The game loads `_mock/` automatically until real discoveries exist (`?content=main|mock`).
