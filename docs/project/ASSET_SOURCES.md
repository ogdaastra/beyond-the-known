# Free asset sources (D-032, D-033)

Agent cloud environments allow GitHub and the npm registry but not most asset websites. Use the
sources below; they need no network change. Licences must be CC0 (or CC-BY with credit). Record
every asset in `assets/CREDITS.md` with source, author and licence. Spoiler-free.

## Reachable now

| Source                                              | How                                      | What                                                                                |
| --------------------------------------------------- | ---------------------------------------- | ----------------------------------------------------------------------------------- |
| `@pmndrs/assets` (npm, CC0)                         | dev dependency, extract at build (D-033) | Poly Haven skies (512 px EXR), textures and normal maps (512 px WebP), a few models |
| `github.com/ToxSam/cc0-models-Polygonal-Mind` (CC0) | raw.githubusercontent.com or clone       | GLB environments and props                                                          |
| `github.com/zuujis-cc0` packs (CC0)                 | repository files or release ZIPs         | models, sounds, effects                                                             |
| `github.com/KhronosGroup/glTF-Sample-Assets`        | repository files                         | reference models; licence differs per model, check each                             |
| `github.com/madjin/awesome-cc0`                     | list                                     | further CC0 sources; use only the GitHub- or npm-hosted ones                        |

## Not reachable without a network change

polyhaven.com (full-resolution textures), kenney.nl, quaternius.com, ambientcg.com,
opengameart.org. If the creative director later adds these under Allowed domains, they become
usable; until then, note any blocked host in your lane and pick a reachable source.

## Rules

- No AI-generated asset libraries or generation services (hard rule 2), even when free. Some
  "free CC0" collections are AI-made; check the source page before using it.
- Compress through A4's pipeline (meshopt, KTX2) and stay inside the asset size caps.
- Keep one consistent style: mixing unrelated packs looks worse than a few matched ones. A4 decides.
