# M3 shelf survey

`tools/world-editor/blockout/shelf.ts` returns two candidate 67 × 67
height arrays. Call `bakeShelf(-1)` and `bakeShelf(0)` for tile row −2.
Both fit the existing survey and worker inputs. The three southern rows
match the current coast, preserving the full and low detail normal halo.

The centre transect crosses dry ground before descending to two benches.
The deeper cut sits off that line. The dry perimeter contains a candidate
sea-level plane. Inspect the profiles with
`npx vitest run tools/world-editor/blockout/shelf.test.ts`.

This is an offline study. Before activating either tile, confirm the boundary
with A3, validate reciprocal region faces, test a continuous water footprint
and ground restore with A5 and A6, and budget the additional render work.
Keep the current save positions and world origin fixed.
