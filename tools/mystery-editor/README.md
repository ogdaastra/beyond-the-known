# Mystery editor v1 (`tools/mystery-editor`)

Dev-only mystery graph editor, live validator overlay and `content/` JSON write-back tool, owned by
Agent 3 (Universe architect). Excluded from the Vite production bundle (`dist/`); zero impact on
game download weight or frame budget.

## Usage

Run `npm run dev` and open `http://localhost:5173/tools/mystery-editor/`.

### Inspecting & filtering

- Switch between the **Main** (`content/`) and **Mock** (`content/_mock/`) bundles.
- Filter by region, content kind, spoiler tier (`T0`–`T3`), deprecated entries, or validator
  issues only.
- **Spoiler-safe mode (D-012)** is on by default, masking `T1`–`T3` text while keeping IDs, shapes,
  edges and counts inspectable. Use **Copy summary** to copy a verified spoiler-free health report.
- Drag or use arrow keys on the canvas to pan; scroll wheel zooms; **Reset view** recentres.

### Editing links in place (v1)

- Select any **Discovery**, **Puzzle** or **Insight** to add or remove links directly inside the
  inspector:
  - **Discoveries:** `prerequisites`, `reveals` (patterns), and `relatedDiscoveries` (with an
    optional **Symmetric** toggle to keep links bidirectional in one click).
  - **Puzzles:** `explainedBy` (author-only, non-gating per D-006).
  - **Insights:** `supportedBy`, `earnedBy` (`connection` sets and `solution` puzzles), and
    `recontextualizes` (with side-by-side before/after annotation preview).
- Use **Undo**, **Redo** and **Revert** at any time; the sidebar lists every modified `content/*.json`
  file.

### Live validator overlay (v1)

- Toggle **Validator overlay** in the topbar (on by default) to display:
  - A live canvas HUD reporting strict-clean / warning / blocked status with delta vs baseline
    (`Errors`, `Warnings`, `Unreachable`, `Unsaved files`).
  - Per-node error and warning pills (`1E · prerequisite-cycle`, `1W · lonely-pattern`, etc.) and
    dimmed unreachable styling.
  - Edge highlighting for newly added links (bright cyan) and prerequisite cycles (dashed crimson).

### Writing back to `content/` (v1)

Every write-back path re-validates modified files against `CONTENT_KINDS` (`src/contracts/content.ts`)
before writing formatted JSON (`2`-space indent, trailing newline):

1. **Direct browser write-back (Chrome / Edge):** Click **Connect content/** once to grant
   read-write access to `content/` (or the repo root), then click **Write back (N)** to write only
   the modified JSON files directly to disk.
2. **Optional localhost dev bridge (any browser):** Run
   `npx tsx tools/mystery-editor/writeback-node.ts` alongside `npm run dev`, then click
   **Write back (N)** to save through `http://127.0.0.1:5174/write` (strictly confined to
   `content/*.json`).
3. **Fallback download:** Click **Export JSON** to download every modified file cleanly.

## References

- Design specification (M1, T-M1-A3-06): [DESIGN.md](DESIGN.md)
- Role brief: [AGENT_3_UNIVERSE.md](../../docs/project/agents/AGENT_3_UNIVERSE.md)
