> ⚠️ **SPOILERS (agents only, D-028).** This file details how the discovery network, regional
> mystery chains, patterns, insights and revelations scale from M4 (`29` live entries) to M6
> (`160–220` target across all six regions). Creative director: do not read.

# M6 discovery network plan: quality rules and regional counts

Agents-only scaling plan for **T-M6-A3-01** (D-028). Bridges the live M4 vertical slice (`29`
discoveries across `2` regions), the complete planet-wide core spine in
[MYSTERY_GRAPH.md](MYSTERY_GRAPH.md) (`90` load-bearing discoveries across `6` regions), and the M6
target band (`150–250` total discoveries per `docs/design/DESIGN_PILLARS.md` & `ROADMAP.md`, targeting
**`180` discoveries** — comfortably inside the band with strict quality-over-quota rules).

_Status: v1 (`[PROVISIONAL]` pending M4 blind-test gate, D-025)._

---

## 1. Quality-over-quota rules (binding for every M5/M6 entry)

Every discovery added beyond the `90`-node core spine MUST pass all eight rules before merging.
If a candidate fails any rule, cut it rather than padding a regional quota:

1. **No filler or collectibles:** Every discovery either (a) strengthens one of the `12` master
   patterns, (b) opens an alternate natural deduction route on an insight, or (c) deepens an optional
   cross-region mystery (`Pillar 5`). Zero lore diaries, zero numbered audio logs, zero checklists.
2. **Pillar 2 neutrality (automated in `content-style.test.ts`):** Present-tense British English,
   `<= 340` characters, ending with a full stop, describing strictly what the player sees, hears or
   measures—never conclusions, purpose statements or builder exposition.
3. **Grounded reachability:** Every entry with a `location` sits on verified baked terrain or an
   authored landmark surface inside its region's D-020 envelope, clear of collision props and
   passage walls, with interaction radius `>= 3.5 m` (land) or `>= 4.0 m` (underwater / wide
   landmarks).
4. **Symmetric graph hygiene:** Every within-region `relatedDiscoveries` edge is bidirectional,
   every connection trigger member appears in `supportedBy`, and no two insights share an identical
   unordered connection discovery set.
5. **Knowledge never gates mechanisms (D-006):** Zero insights are required to physically operate
   any of the `10` puzzles or either ending instrument.
6. **Shallow prerequisites only:** Maximum prerequisite depth is `1` (used solely for comparative
   signal recognition such as recognising the subterranean hum at depth); `0` prerequisite cycles.
7. **Multiple deduction paths:** Every core insight offers `>= 3` natural connection routes (or
   `>= 2` connections + `1` physical puzzle solution) so blind testers who explore in different
   orders can always demonstrate understanding without guessing one rigid pair.
8. **Strict validator clean (`--strict`):** Every PR maintains `0` errors and `0` warnings
   (`0` unused patterns, `0` lonely patterns, `0` isolated discoveries, `0` observation-only
   insights).

---

## 2. Regional discovery, insight, puzzle and structure targets (M4 → M5 → M6)

| Region ID         | Milestone | M4 live (`main`) | Core spine (`MYSTERY_GRAPH.md`) | Optional / curious-player additions | **M6 target discoveries** | Puzzles |  Core + optional insights | Creatures | Structures |
| ----------------- | --------- | ---------------: | ------------------------------: | ----------------------------------: | ------------------------: | ------: | ------------------------: | --------: | ---------: |
| `arrival_basin`   | M4 live   |               19 |                              13 |                  +17 (`6` live now) |                        30 |       1 |            2 + 1 optional |         1 |         10 |
| `submerged_ruins` | M4 live   |               10 |                               7 |                  +18 (`3` live now) |                        25 |       1 |      2 (incl. Rev 1) + 0* |         1 |          6 |
| `silent_city`     | M5 #1     |     _(18 draft)_ |                              18 |                                 +17 |                        35 |       2 |            4 + 1 optional |         1 |          8 |
| `drowned_expanse` | M5 #2     |                0 |                              18 |                                 +17 |                        35 |       2 |       4 (incl. Rev 2) + 1 |         2 |          8 |
| `the_fracture`    | M5 #3     |                0 |                              18 |                                 +14 |                        32 |       2 |       4 (incl. Rev 3) + 1 |         1 |          7 |
| `the_hollow`      | M5/M6     |                0 |                              16 |                                  +7 |                        23 |       2 |       4 (incl. Rev 4) + 1 |         1 |          6 |
| **Total**         | **M6**    |           **29** |                          **90** |                             **+90** |                   **180** |  **10** | **25** (`4` rev, `5` opt) |     **7** |     **45** |

_\* `ins_opt_flank_conduits` (live in M4) spans both `arrival_basin` and `submerged_ruins`. The
remaining optional synthesis insights (`ins_opt_beacon_invitation`, `ins_opt_steward_vigil`,
`ins_opt_living_instruments`, plus `1` regional Silent City / Drowned Expanse craftsmanship
synthesis) attach purely to curious-player evidence without ever gating progression._

### Why `180` (not `250`) is the primary M6 target

- **Pacing & readability:** At `180` discoveries across `6` regions (`23–35` per region, `~8–12` per
  sub-location), the Journal stays scannable (`T-M3-A6-11`), Mystery Editor layout stays well under
  its `50 ms` frame budget (`250`-node benchmark already passes), and an attentive player finds a
  genuinely meaningful observation every `2–4` minutes without journal fatigue.
- **Headroom:** Leaves a `70`-discovery ceiling below the `250` upper bound for post-playtest
  reinforcement clues wherever M5/M6 blind testers hesitate on a deduction link.

---

## 3. Trigger mix, spoiler-tier pacing & pattern coverage

### 3.1 Trigger-type balance (target across `180` discoveries)

| Trigger     | M4 live (`29`) | M6 target share | M6 target count | Design intent                                                                       |
| ----------- | -------------: | --------------: | --------------: | ----------------------------------------------------------------------------------- |
| `scan`      |             17 |            ~52% |              94 | Primary field-kit observation on structures, geology, artifacts and wildlife        |
| `listen`    |              5 |            ~17% |              30 | Receiver audio telemetry (subterranean hum, echoes, flutes, chorus filaments)       |
| `read`      |              2 |            ~13% |              24 | Wordless ratio markings, structural diagrams, celestial tables and inscriptions     |
| `proximity` |              3 |            ~10% |              18 | Vista reveals, horizon curvature, plaza emptiness, radial swells and cavity arrival |
| `interact`  |              2 |             ~8% |              14 | Direct physical mechanism observation (10 puzzles + 4 auxiliary world instruments)  |

### 3.2 Spoiler-tier distribution (enforcing gradual reveal)

- **Tier 0 (`~15%`, `25–30` entries):** Concentrated in `arrival_basin` and safe opening silhouettes;
  always safe for trailers, store screenshots and the creative director.
- **Tier 1 (`~35%`, `60–65` entries):** Layer A anomalies, coastal/submerged mechanisms, regional
  wildlife and outer-walk curiosity clues across `arrival_basin`, `submerged_ruins` and outer
  `silent_city`.
- **Tier 2 (`~32%`, `55–60` entries):** Layer B twists, Revelation 1, Silent City archive/observatory,
  upper Drowned Expanse and Fracture nodal stasis.
- **Tier 3 (`~18%`, `30–35` entries):** Layer D→C pre-accretion roots, Revelation 2, Revelation 3,
  The Hollow, Revelation 4 and the two-way physical ending instruments.

### 3.3 Pattern repetition floors (`12` master patterns)

- Every pattern in `content/patterns/` must be supported by **`>= 6` discoveries** in the M6 graph
  (already `4–6` per pattern in M4 and `2–5` per new pattern in Chain 2 drafts) so players notice
  recurrence organically across multiple regions without ever needing explicit pattern labels.

---

## 4. Staged authoring sequence & blind-test quality gates

| Stage   | Trigger condition                            | Deliverable                                                                              | Gate criterion                                                               |
| ------- | -------------------------------------------- | ---------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| **M4**  | Live now (`29` discoveries, `5` insights)    | Complete Chain 1 + optional flank clues + Rev 1 (`8` annotations)                        | M4 vertical-slice blind test (`BLIND_TEST_TEMPLATE.md`): `>= 80%` earn Rev 1 |
| **M5a** | `@A2` lands `silent_city` (`T-M5-A2-01`)     | Promote `docs/lore/drafts/chain2_silent_city/` (`18` core) + `10–17` optional            | Strict validator `0E/0W`, Playwright reachability + Journal reload           |
| **M5b** | `@A2` lands `drowned_expanse` (`T-M5-A2-02`) | Author Chain 3 (`18` core + Rev 2 + `10–17` optional)                                    | Strict validator `0E/0W`, dive breath & air-bell reachability verified       |
| **M5c** | `@A2` lands `the_fracture`                   | Author Chain 4 (`18` core + Rev 3 + `10–14` optional)                                    | Strict validator `0E/0W`, Nodal Stasis traversal reachability verified       |
| **M6**  | `@A2` lands `the_hollow`                     | Author Chain 5 (`16` core + Rev 4 + 2-way ending + `7` opt + `3` cross-region synthesis) | Full-planet blind test: zero dead ends, both endings reachable from minute 1 |

---

## 5. Automated hygiene & tool budgets

- **`validate:content -- --strict`:** `0` errors, `0` warnings at every commit.
- **`content-style.test.ts`:** Enforces British English, `<= 340` chars, punctuation, zero meta-jargon,
  and zero Pillar 2 conclusion phrasing across 100% of live discoveries and insights.
- **`placements-reachability.test.ts`:** Verifies terrain grounding (`< 0.001 m` for static sites),
  region D-020 envelopes, passage/outcrop clearance, BFS reachability from spawn, symmetric
  `relatedDiscoveries`, global connection uniqueness, and exhaustive `DiscoveryEngine` execution.
- **Mystery Editor (`tools/mystery-editor/`):** Live hygiene audit flags asymmetric links (with
  one-click repair), duplicate connection sets, and Pillar 2 style drift; `Copy PR report` exports
  the spoiler-free coordinator summary (`T-M3-A3-22`) in one click.
