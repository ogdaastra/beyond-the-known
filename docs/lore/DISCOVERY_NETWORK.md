> ⚠️ **Spoilers.** How the discoveries, patterns, insights and revelations grow across all seven regions.

# The whole discovery network

The full mystery needs the 90 in [MYSTERY_GRAPH.md](MYSTERY_GRAPH.md). The optional ones are ideas to pick
from, and most of them will never be made: the game aims for few finds that matter, in **under ten places
to a region**, and not for a number. Several finds share a place, and most of them are in the large ones.
See [BASIN_PLACEMENT.md](BASIN_PLACEMENT.md) for how that looks on the ground.

---

## How the story holds together

There are no chapters, no order and no list of open questions: a question gives away what comes later, so the
game never says what is still to be found out. Insights come by themselves once enough of their finds are on record, and their words are kept
with each find that they rest on (`supportedBy`).

`content/story/chain1_slice.json` holds the layers of the sea, one for each suit: 28, 50, 140, 330, 560, 690
and 820 metres. What a player wears decides what is within reach. That is the only gate there is, apart
from the door at the bottom. The PDA shows no more than one layer past the deepest that they have been.

The first of the insights, `ins_taken_in_turns`, needs any two of three
finds that a bare suit reaches: `basin_watch_pegs` (2 m, off the landing), `basin_pit_seat` (14 m) and
`ruins_handover_slab` (12 m). That they took turns is the idea that belongs to this game alone, so it is met
early, before the empty city, the machines or the voices. Later realisations look back on these finds.

`story-slice.test.ts` fails if a new insight cannot be earned from the sea alone. A new
region has to be completely under water.

---

## 1. What each region holds

| Region ID         |  In the game |   Core |           Optional | **Discoveries in all** | Puzzles |  Core + optional insights | Creatures | Structures |
| ----------------- | -----------: | -----: | -----------------: | ---------------------: | ------: | ------------------------: | --------: | ---------: |
| `arrival_basin`   |           19 |     13 | +17 (`6` live now) |                     30 |       1 |            2 + 1 optional |         1 |         10 |
| `submerged_ruins` |           10 |      7 | +18 (`3` live now) |                     25 |       1 |      2 (incl. Rev 1) + 0* |         1 |          6 |
| `silent_city`     | _(18 draft)_ |     18 |                +17 |                     35 |       2 |            4 + 1 optional |         1 |          8 |
| `drowned_expanse` |            0 |     18 |                +17 |                     35 |       2 |       4 (incl. Rev 2) + 1 |         2 |          8 |
| `the_fracture`    |            0 |     18 |                +14 |                     32 |       2 |       4 (incl. Rev 3) + 1 |         1 |          7 |
| `the_hollow`      |            0 |     16 |                 +7 |                     23 |       2 |       4 (incl. Rev 4) + 1 |         1 |          6 |
| **Total**         |       **29** | **90** |            **+90** |                **180** |  **10** | **25** (`4` rev, `5` opt) |     **7** |     **45** |

_\* `ins_opt_flank_conduits` spans both `arrival_basin` and `submerged_ruins`. The
remaining optional synthesis insights (`ins_opt_beacon_invitation`, `ins_opt_steward_vigil`,
`ins_opt_living_instruments`, plus `1` regional Silent City / Drowned Expanse craftsmanship
synthesis) attach purely to curious-player evidence without ever gating progression._

`the_sounding`, the rooms under the trench, came later and is not in these totals. It has 12 finds, one
puzzle, two insights and 7 structures, and one more find beside the hole that leads down to it. None of it is
needed for any of the four revelations. [THE_SOUNDING.md](THE_SOUNDING.md) says what it means.

Places are far apart. An attentive player can walk for ten minutes and meet only land, weather and
animals, and almost never sees two places at once. The table counts what has been written, not what each
region has to reach.

---

## 2. Mix and pacing

### How they are found

| Trigger     | In the game (`29`) | Share of all | Count in all | What it is for                                                                      |
| ----------- | -----------------: | -----------: | -----------: | ----------------------------------------------------------------------------------- |
| `scan`      |                 17 |         ~52% |           94 | Primary field-kit observation on structures, geology, artifacts and wildlife        |
| `listen`    |                  5 |         ~17% |           30 | Receiver audio telemetry (subterranean hum, echoes, flutes, chorus filaments)       |
| `read`      |                  2 |         ~13% |           24 | Wordless ratio markings, structural diagrams, celestial tables and inscriptions     |
| `proximity` |                  3 |         ~10% |           18 | Vista reveals, horizon curvature, plaza emptiness, radial swells and cavity arrival |
| `interact`  |                  2 |          ~8% |           14 | Direct physical mechanism observation (10 puzzles + 4 auxiliary world instruments)  |

### How much they give away

- **Tier 0 (`~15%`, `25–30` entries):** Concentrated in `arrival_basin` and the opening silhouettes.
  They give nothing away.
- **Tier 1 (`~35%`, `60–65` entries):** Layer A anomalies, coastal/submerged mechanisms, regional
  wildlife and outer-walk curiosity clues across `arrival_basin`, `submerged_ruins` and outer
  `silent_city`.
- **Tier 2 (`~32%`, `55–60` entries):** Layer B twists, Revelation 1, Silent City archive/observatory,
  upper Drowned Expanse and Fracture nodal stasis.
- **Tier 3 (`~18%`, `30–35` entries):** Layer D→C pre-accretion roots, Revelation 2, Revelation 3,
  The Hollow, Revelation 4 and the two-way physical ending instruments.

### Patterns

Each of the 12 patterns shows up in at least 6 discoveries, so players notice it coming back in several
regions without ever being told its name.
