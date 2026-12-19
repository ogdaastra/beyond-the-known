# Free asset sources (D-032, D-033)

Agents have web access, so they can download from the main free libraries directly. Licences
must be CC0 (or CC-BY with credit). Record every asset in `assets/CREDITS.md` with source,
author and licence. Spoiler-free.

## Recommended sources

| Source                                              | What                                                      | Licence          |
| --------------------------------------------------- | --------------------------------------------------------- | ---------------- |
| polyhaven.com (api.polyhaven.com, dl.polyhaven.org) | terrain and rock textures, skies (HDRIs), scanned models  | CC0              |
| ambientcg.com                                       | PBR textures, some models                                 | CC0              |
| kenney.nl                                           | stylised model packs, sounds, UI                          | CC0              |
| quaternius.com                                      | low-poly nature, creatures, characters (useful for hands) | CC0              |
| opengameart.org                                     | sounds and music; filter by CC0                           | check per asset  |
| `@pmndrs/assets` (npm)                              | small web-ready skies, textures and normal maps           | CC0              |
| `github.com/ToxSam/cc0-models-Polygonal-Mind`       | GLB environments and props                                | CC0              |
| `github.com/madjin/awesome-cc0`                     | index of further CC0 sources                              | check per source |

If a download fails in your environment, note the host in your lane and use another source.

## Rules

- No AI-generated asset libraries or generation services (hard rule 2), even when free. Some
  "free CC0" collections are AI-made; check the source page before using it.
- Commit assets through A4's pipeline (meshopt, KTX2), at web resolution (usually 1k textures),
  inside the asset size caps. Never commit 4k or larger source files.
- Keep one consistent style: mixing unrelated packs looks worse than a few matched ones. A4
  chooses the packs; others ask A4 before adding visual assets.
- `@pmndrs/assets` is a dev dependency only (D-033): extract files into `assets/`, never import
  it at runtime.
