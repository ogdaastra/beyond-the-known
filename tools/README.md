# tools

| Folder            | Purpose                                                   | Owner |
| ----------------- | --------------------------------------------------------- | ----- |
| `validators/`     | Content graph, boundaries, ownership, assets, bundle size | A6    |
| `world-editor/`   | Author terrain, regions, placements (M1)                  | A2    |
| `mystery-editor/` | Visualise and edit the discovery graph (M3)               | A3    |
| `asset-pipeline/` | Generate and compress assets reproducibly (M1)            | A4    |
| `blender/`        | Headless Blender (bpy) install, runner and smoke test     | A4    |
| `cloud/`          | Setup script for the agents' cloud environments           | A6    |

Scripts are TypeScript run with `tsx`, except Blender scripts (Python, run with
`tools/blender/run.sh`) and the cloud setup (bash). Dev-only pages may be served by Vite.
