# Content report and graph health summary

**Spoiler-free status dashboard** for the creative director and coordinator (`T-M3-A3-22`). Contains
structural counts, schema/validator results and reachability status only—no story details, discovery
text, mechanism solutions or object descriptions.

_Last verified: 2026-12-20 (Session 7, M3 playable story slice stack `#295`–final PR). Reproducible
anytime via `npm run content:report` and `npm run validate:content -- --strict`._

---

## 1. Live `main` content set (M3 playable story slice)

| Kind        | Count | Breakdown (spoiler-free)                                                            |
| ----------- | ----: | ----------------------------------------------------------------------------------- |
| Regions     |     4 | `2` active slice regions (`19` + `10` discoveries); `2` M5 blockouts (`0` live)     |
| Discoveries |    29 | Spoiler tiers: `T0: 11`, `T1: 17`, `T2: 1`, `T3: 0`; `29 / 29` assigned chapters    |
| Story slice |     1 | `4` opening beats, `2` arrival cards, `4` chapters, `9` goals, `3` equip., `1` rev. |
| Story mom.  |    18 | `10` starting region, `8` second region (`4` read, `5` listen, `9` witness)         |
| Patterns    |     5 | Author-facing tags; every pattern appears on `>= 4` live discoveries                |
| Insights    |     5 | `31` earnable routes (`29` connection + `2` solution), `9` journal annotations      |
| Puzzles     |     2 | `T0: 1`, `T1: 1` — both strictly knowledge-free (D-006)                             |
| Creatures   |     2 | `1` per slice region, each linked to a live scan discovery and GLB asset path       |
| Structures  |    13 | `9` starting region, `4` second region, all grounded on baked terrain               |

### Trigger distribution (`main`, `29` discoveries)

| Trigger     | Count | Share |
| ----------- | ----: | ----: |
| `scan`      |    17 | 58.6% |
| `listen`    |     5 | 17.2% |
| `proximity` |     3 | 10.3% |
| `read`      |     2 |  6.9% |
| `interact`  |     2 |  6.9% |

---

## 2. Graph & authoring hygiene checks

| Check                                            | Live `main` (`29` disc.) |
| ------------------------------------------------ | ------------------------ |
| `validate:content -- --strict` errors            | `0`                      |
| `validate:content -- --strict` warnings          | `0`                      |
| Reachable discoveries                            | `29 / 29` (100%)         |
| Reachable insights                               | `5 / 5` (100%)           |
| Prerequisite cycles                              | `0` (max depth `1`)      |
| Unused / lonely patterns                         | `0` / `0`                |
| Isolated discoveries                             | `0`                      |
| Observation-only insights (`told-not-deduced`)   | `0`                      |
| Asymmetric within-region `relatedDiscoveries`    | `0`                      |
| Colliding connection trigger sets                | `0` (`29` unique)        |
| Story-slice chapter coverage (`1..4`)            | `29 / 29` (100%)         |
| Story moments grounded on baked terrain          | `18 / 18` (100%)         |
| Equipment grants bound to physical discoveries   | `3 / 3` (knowledge-free) |
| British English & Pillar 2 neutrality checks     | Pass (`100%`)            |
| Terrain grounding, passage & swim BFS checks     | Pass (`100%`)            |
| Headless Chromium E2E (`focus-sites`, `journal`) | Pass                     |

---

## 3. Session 7 PR ledger (M3 playable story slice, spoiler-free)

| PR    | Task                   | Summary                                                                    | Status           |
| ----- | ---------------------- | -------------------------------------------------------------------------- | ---------------- |
| #295  | T-M3-A3-23, T-M3-A3-25 | `[contract]` First-chain opening (`4` beats), arrival cards, `9` goals     | Ready for review |
| #303  | T-M3-A3-24             | `[contract]` `18` grounded route story moments across both slice regions   | Ready for review |
| #305  | T-M3-A3-28             | `[contract]` `3` knowledge-free equipment grants bound to discoveries      | Ready for review |
| #311  | T-M3-A3-26             | `[contract]` Staged first revelation (`3` beats), `+2` routes, `+1` note   | Ready for review |
| Final | T-M3-A3-27             | Chaptered journal record (`29/29` chapters), health report, board, handoff | This PR          |
