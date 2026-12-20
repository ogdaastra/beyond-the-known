> ⚠️ **SPOILERS (agents only, D-028).** This directory holds `[PROVISIONAL]` Chain 2 content drafts
> for the first M5 region (`silent_city`). Creative director: do not read any file in this folder.

# Chain 2 content drafts (`silent_city` — T-M5-A3-02)

Schema-v1 JSON drafts (`src/contracts/content.ts`) implementing Chain 2 from
[MYSTERY_GRAPH.md](../../MYSTERY_GRAPH.md) and [M5_REGION_BRIEFS.md](../../M5_REGION_BRIEFS.md).

## Why these live in `docs/lore/drafts/` until M5

Per D-025 and Agent 2's region ownership (`content/regions/`), `silent_city` is staged here until
the M4 vertical-slice gate passes and `@A2` delivers `content/regions/silent_city.json` + streamed
tiles (`T-M5-A2-01`). Keeping these drafts here ensures:

- Zero runtime or `dist/` bundle impact during M4.
- Full automated verification right now via `tools/mystery-editor/chain2-drafts.test.ts`, which
  merges live `content/` (`main`) + `M5_PROPOSED_REGIONS` + every JSON file in this folder and
  asserts `parseContent`, `validateContentGraph` (`0` errors, `0` warnings), `DiscoveryEngine`
  trigger/save/restore parity, coordinate bounds, British English and Pillar 2 neutrality.

## Contents

| File               | Kind          | Count | Notes                                                                                                      |
| ------------------ | ------------- | ----: | ---------------------------------------------------------------------------------------------------------- |
| `discoveries.json` | `discoveries` |    18 | 6 Ballast Spire Plaza, 6 Stratigraphic Core Archive, 6 Star-Drift Observatory (`1` prereq)                 |
| `patterns.json`    | `patterns`    |     5 | Every new pattern appears on `>= 2` Chain 2 discoveries (`pat_dual_coupler_symmetry` joins with Chain 3–5) |
| `puzzles.json`     | `puzzles`     |     2 | `puz_city_counterweight_shaft` (`[2,3,4]`), `puz_city_observatory_shutter` (`[2,2]`), D-006                |
| `insights.json`    | `insights`    |     4 | `16` earnable routes (`14` connection + `2` solution), `1` Arrival Basin recontextualisation               |
| `creatures.json`   | `creatures`   |     1 | `city_shaft_kite` linked to `city_shaft_kite_updraft`                                                      |
| `structures.json`  | `structures`  |     4 | Primary landmarks spanning the 3 sub-locations                                                             |

## Promotion checklist when `T-M5-A2-01` lands

1. Move each JSON file to `content/<kind>/silent_city.json` (or `content/creatures/city_shaft_kite.json`).
2. Reconcile every discovery `location.position` and structure `position` against `@A2`'s baked
   `silent_city` heightmap.
3. Add reciprocal `relatedDiscoveries` back-links onto `basin_compact_horizon`,
   `basin_hollow_sounding`, and `basin_subterranean_hum` in `content/discoveries/arrival_basin.json`.
4. Run `npm run validate:content -- --strict` and extend live Playwright reachability coverage.
