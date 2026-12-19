# Mystery editor design note (M3 v0)

**Spoiler-free.** Design specification for `tools/mystery-editor/`, owned by Agent 3 and scheduled
for implementation in **M3** alongside the first chain's content JSON.

_Status: v1 design note (M1, T-M1-A3-06). Aligned with `src/contracts/content.ts`,
`tools/validators/content-graph.ts`, and DECISIONS.md (D-001, D-005, D-006, D-012)._

---

## 1. Purpose and non-goals

As the mystery network grows from 20 discoveries in M3 to 150–250 entries in M6, text-only review of
JSON files cannot easily spot dead branches, weak pattern density, uneven regional pacing or missing
recontextualisation links.

**Goal (M3 v0):** Provide a lightweight, dev-only browser tool under `tools/mystery-editor/` that
renders the live content bundle and the output of `validateContentGraph(bundle)` as an interactive,
filterable evidence graph.

**Non-goals:**

- **Not shipped to production:** Excluded from the Vite production bundle (`dist/`); zero impact on
  game download weight or frame budget.
- **No external services or paid dependencies:** Zero runtime npm dependencies added; runs locally
  against repository JSON files.
- **Not a replacement for Git JSON:** `content/` JSON remains the single source of truth. M3 v0 is
  a read-only visualiser and diagnostic inspector (authoring edits stay in version-controlled JSON
  with live reload).

---

## 2. Inputs and module boundaries

- **Content schemas:** Parses `content/` (or `content/_mock/` via a dataset switcher) against
  `CONTENT_KINDS` in `src/contracts/content.ts`.
- **Graph validation:** Calls `validateContentGraph(bundle)` from
  `tools/validators/content-graph.ts` directly (pure function, zero duplication of validation
  rules) to obtain `errors`, `warnings`, `reachableDiscoveries` and `reachableInsights`.
- **Boundary compliance:** Imports only from `src/contracts/` and `tools/validators/content-graph.ts`
  (no runtime engine or gameplay imports; keeps `npm run validate:boundaries` green).

---

## 3. Core views (M3 v0)

### A. Layered graph canvas (SVG/Canvas)

Displays the mystery network arranged left-to-right (or top-to-bottom by depth layer) with distinct
node shapes and line styles so every category is readable without relying on colour alone:

| Content kind | Visual encoding                                                                      | Key badge data                         |
| ------------ | ------------------------------------------------------------------------------------ | -------------------------------------- |
| Discovery    | Rounded rectangle, grouped/tinted by `region`                                        | `id`, `type`, `trigger`, `spoilerTier` |
| Pattern      | Dashed oval (marked author-only)                                                     | `id`, supporting discovery count       |
| Puzzle       | Hexagon (marked knowledge-free per D-006)                                            | `id`, `region`, `explainedBy` count    |
| Insight      | Solid diamond/frame; **double border** if `recontextualizes.length > 0` (Revelation) | `id`, trigger kinds, `spoilerTier`     |

**Edge types:**

- `prerequisites`: solid directed arrow (Discovery → Discovery).
- `reveals`: dotted edge (Discovery → Pattern).
- `supportedBy`: thin edge (Discovery → Insight).
- `earnedBy`: bold labelled edge (`connection`, `solution`, or `observation` warning badge).
- `recontextualizes`: curved amber back-edge (Insight → earlier Discovery), highlighting where
  revelations change the past.
- `explainedBy`: dashed non-gating edge (Puzzle → Insight).

### B. Validator and health sidebar

- Displays live `GraphReport` diagnostics grouped by severity:
  - **Errors** (blocking CI): `duplicate-id`, `missing-reference`, `invalid-bounds`,
    `self-prerequisite`, `prerequisite-cycle`, `unreachable-discovery`, `unreachable-insight`,
    `duplicate-connection-member`.
  - **Warnings** (design smells): `told-not-deduced`, `unused-pattern`, `lonely-pattern`,
    `isolated-discovery`, `deprecated-reference`.
- Clicking any issue pans/zooms the canvas to the offending node and opens it in the inspector.
- Displays live structural counts matching `npm run content:report` (counts per kind, per region,
  per `spoilerTier`, and total recontextualisation edges).

### C. Node inspector panel

When a node is selected:

- Shows all schema fields (`id`, `region`, `type`, `trigger`, `spoilerTier`, `deprecated`), incoming
  and outgoing links, and reachability status.
- For **Insights** with `recontextualizes` entries, displays each target Discovery's original
  `observation` side by side with the appended `annotation` so Agent 3 can review the "before vs.
  after" shift in meaning.
- For **Discoveries**, highlights whether the entry is neutral observation (manual review aid) and
  lists every Insight that recontextualises it.

### D. Filters and spoiler-safe mode

- Filter checkboxes for `region`, `kind`, `spoilerTier` (0–3), `deprecated` visibility, and
  "issues only".
- **Spoiler-safe mode (D-012):** One-click toggle that masks all `observation`, `statement`,
  `mechanism`, `description` and `annotation` text for entries above `spoilerTier: 0` (showing only
  IDs, shapes, counts and edges), plus a "Copy structural summary" button so Agent 3 can share
  graph health with the creative director without risking spoilers.

---

## 4. Technical constraints and M3 acceptance

- **Implementation:** Pure TypeScript + HTML/CSS + SVG under `tools/mystery-editor/` (dev-only
  entrypoint, e.g. `npm run editor:mystery` or dev-server route).
- **Accessibility:** Full keyboard selection/panning, ≥ 4.5:1 text contrast, tabular numerals for
  counts, and shape/line-style encoding independent of hue.
- **M3 v0 acceptance:** Loads both `content/_mock/` and the M3 first chain (`content/`), renders
  all nodes/edges cleanly in under 50 ms on a 250-node graph, surfaces every `validateContentGraph`
  error and warning accurately, and exports a verified spoiler-safe structural summary.
