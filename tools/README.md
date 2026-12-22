# tools

| Folder            | Purpose                                               |
| ----------------- | ----------------------------------------------------- |
| `validators/`     | Content graph, boundaries, assets, bundle size        |
| `world-editor/`   | Author terrain, regions, placements (M1)              |
| `mystery-editor/` | Visualise and edit the discovery graph (M3)           |
| `asset-pipeline/` | Generate and compress assets reproducibly (M1)        |
| `blender/`        | Headless Blender (bpy) install, runner and smoke test |
| `guards/`         | Instructions and feature checklist                    |
| `cloud/`          | Setup script for cloud sessions                       |

Scripts are TypeScript run with `tsx`, except Blender scripts (Python, run with
`tools/blender/run.sh`) and the cloud setup (bash). Dev-only pages may be served by Vite.
