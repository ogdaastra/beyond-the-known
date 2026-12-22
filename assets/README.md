# assets

| Folder      | Formats                              | Notes                               |
| ----------- | ------------------------------------ | ----------------------------------- |
| `models/`   | `.glb` (meshopt-compressed)          | Metres, +Y up, origin at base, LODs |
| `textures/` | `.ktx2` preferred; `.png/.jpg/.webp` | Power-of-two sizes, shared atlases  |
| `shaders/`  | `.glsl`, `.vert`, `.frag`            | Material and look snippets (`?raw`) |
| `audio/`    | `.ogg`, `.mp3`, `.m4a`; small `.wav` | Played by `src/audio`               |

Rules (enforced by `npm run validate:assets`): lowercase kebab-case or snake_case names,
≤ 8 MB per file, ≤ 150 MB total. Only CC0 or self-made assets; record sources and generating
scripts in `CREDITS.md`. Budgets: docs/technical/PERFORMANCE.md.
