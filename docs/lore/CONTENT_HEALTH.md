# Content report and graph health summary

**Spoiler-free status dashboard** for the creative director and coordinator (`T-M3-A3-22`). Contains
structural counts, schema/validator results and reachability status only—no story details, discovery
text, mechanism solutions or object descriptions.

_Last verified: 2026-12-20 (Session 6, top of stack `#253`–`#269`). Reproducible anytime via
`npm run content:report` and `npm run validate:content -- --strict`._

---

## 1. Live `main` content set (M4 vertical slice)

| Kind        | Count | Breakdown (spoiler-free)                                                       |
| ----------- | ----: | ------------------------------------------------------------------------------ |
| Regions     |     2 | Starting region (`19` discoveries), second region (`10` discoveries)           |
| Discoveries |    29 | Spoiler tiers: `T0: 11`, `T1: 17`, `T2: 1`, `T3: 0`                            |
| Patterns    |     5 | Author-facing tags; every pattern appears on `>= 4` live discoveries           |
| Insights    |     5 | `29` earnable routes (`27` connection + `2` solution), `8` journal annotations |
| Puzzles     |     2 | `T0: 1`, `T1: 1` — both strictly knowledge-free (D-006)                        |
| Creatures   |     2 | `1` per region, each linked to a live scan discovery and GLB asset path        |
| Structures  |    13 | `9` starting region, `4` second region, all grounded on baked terrain          |

### Trigger distribution (`main`, `29` discoveries)

| Trigger     | Count | Share |
| ----------- | ----: | ----: |
| `scan`      |    17 | 58.6% |
| `listen`    |     5 | 17.2% |
| `proximity` |     3 | 10.3% |
| `read`      |     2 |  6.9% |
| `interact`  |     2 |  6.9% |

---

## 2. Staged M5 draft bundle (Chain 2, offline validated)

Staged under `docs/lore/drafts/` (agents only, zero bytes in `dist/`) so the second mystery chain is
graph-validated ahead of M5 terrain delivery without altering the live M4 vertical slice:

| Bundle                          | Regions | Discoveries | Patterns | Insights | Puzzles | Creatures | Structures |
| ------------------------------- | ------: | ----------: | -------: | -------: | ------: | --------: | ---------: |
| Live `main` (M4)                |       2 |          29 |        5 |        5 |       2 |         2 |         13 |
| Staged Chain 2 draft (M5 #1)    |      +1 |         +18 |       +5 |       +4 |      +2 |        +1 |         +4 |
| **Combined validated snapshot** | **6\*** |      **47** |   **10** |    **9** |   **4** |     **3** |     **17** |

_\* Validated against the non-overlapping 6-region D-020 world grid layout (`m5-regions.test.ts`)._

---

## 3. Graph & authoring hygiene checks

| Check                                            | Live `main` (`29` disc.) | Combined M4 + Chain 2 draft (`47` disc.) |
| ------------------------------------------------ | ------------------------ | ---------------------------------------- |
| `validate:content -- --strict` errors            | `0`                      | `0`                                      |
| `validate:content -- --strict` warnings          | `0`                      | `0`                                      |
| Reachable discoveries                            | `29 / 29` (100%)         | `47 / 47` (100%)                         |
| Reachable insights                               | `5 / 5` (100%)           | `9 / 9` (100%)                           |
| Prerequisite cycles                              | `0` (max depth `1`)      | `0` (max depth `1`)                      |
| Unused / lonely patterns                         | `0` / `0`                | `0` / `0`                                |
| Isolated discoveries                             | `0`                      | `0`                                      |
| Observation-only insights (`told-not-deduced`)   | `0`                      | `0`                                      |
| Asymmetric within-region `relatedDiscoveries`    | `0`                      | `0`                                      |
| Colliding connection trigger sets                | `0` (`27` unique)        | `0` (`41` unique)                        |
| British English & Pillar 2 neutrality checks     | Pass (`100%`)            | Pass (`100%`)                            |
| Terrain grounding, passage & swim BFS checks     | Pass (`100%`)            | D-020 envelope bounds verified           |
| Headless Chromium E2E (`focus-sites`, `journey`) | Pass (`29 / 29` live)    | Pending M5 terrain (`T-M5-A2-01`)        |

---

## 4. Session 6 PR ledger (spoiler-free)

| PR    | Task                    | Summary                                                                  | Status              |
| ----- | ----------------------- | ------------------------------------------------------------------------ | ------------------- |
| #253  | T-M3-A3-20              | First-chain blind-test readiness, passage clearance, +8 deduction routes | Merged (`main`)     |
| #257  | T-M4-A3-04              | Second-region revelation placement verified against final `#216`/`#220`  | Merged (`main`)     |
| #260  | T-M4-A3-05              | Second-region observation-only wording pass and style checks             | Ready for review    |
| #261  | T-M4-A3-06              | +6 optional discoveries (`3` per region) and `1` optional insight        | Ready for review    |
| #262  | T-M4-A3-07              | Second-region creature behaviour brief for A5 and A4 (agents only)       | Ready for review    |
| #265  | T-M3-A3-21              | Mystery Editor v1 polish: search, shortcuts, inline edit, hygiene audit  | Ready (independent) |
| #267  | T-M5-A3-01              | M5 region briefs and validated 6-region D-020 grid bounds (agents only)  | Ready for review    |
| #269  | T-M5-A3-02              | Chain 2 content drafts (`18` disc., `4` ins., `2` puz.) + strict tests   | Ready for review    |
| Final | T-M6-A3-01 / T-M3-A3-22 | M6 scaling plan (`180` target), health dashboard, Lane A3 & handoff      | This PR             |
