# Mystery editor v0 (`tools/mystery-editor`)

Dev-only mystery graph visualiser and validator UI, owned by Agent 3 (Universe architect).
Excluded from the Vite production bundle (`dist/`); zero impact on game download weight or frame
budget.

## Usage

Run `npm run dev` and open `http://localhost:5173/tools/mystery-editor/`.

- Switch between the **Main** (`content/`) and **Mock** (`content/_mock/`) bundles.
- Filter by region, content kind, spoiler tier (`T0`–`T3`), deprecated entries, or validator
  issues only.
- **Spoiler-safe mode (D-012)** is on by default, masking `T1`–`T3` text while keeping IDs, shapes,
  edges and counts inspectable. Use **Copy structural summary** to copy a verified spoiler-free
  health report.
- Click any node or validator issue to inspect fields, incoming/outgoing links, and side-by-side
  before/after recontextualisation annotations.
- Drag or use arrow keys on the canvas to pan; scroll wheel zooms; **Reset view** recentres.

## References

- Design specification (M1, T-M1-A3-06): [DESIGN.md](DESIGN.md)
- Role brief: [AGENT_3_UNIVERSE.md](../../docs/project/agents/AGENT_3_UNIVERSE.md)
