# Arrival Basin working surface

The basin fits four D-020 tiles in a 256 m square around the origin.
The start region comes from the content bundle. The layout in
`public/streamed/world.json` lists its ID, tile indices, filenames and two
water footprints. The default renderer clips each surface against opaque terrain.
Both footprints run past the high preset horizon. They divide at Z = 26
to keep the inlet still. Water queries require resident ground. When
adding other water levels, split or reorder these footprints first.

## Editing

The hand-drawn height table in `tools/world-editor/blockout/basin.ts` uses
16 m spacing. Edit rows from north to south. The offline bake interpolates
each patch onto the 2 m lattice and repeats perimeter values at the outer
halo. The final pass in `focus.ts` cuts the western sea from hand-drawn
sections, then sculpts the lower shelves and the skyline. Each binary stores 67 × 67 little-endian floats, including the halo.
Regenerate all six tiles, including the two in [the north](SHELF.md), together from the repository root.

```sh
node --import tsx tools/world-editor/blockout/basin.ts
npm test -- tools/world-editor/blockout
```

Keep the initial feet position on the flat pad. Test the northward approach
and the banks on foot in the default game.
The high perimeter is a rough silhouette. It is not a final traversal boundary.

## Water probes

Both bodies use Y = 0. Use the layout rectangles for surface extents and
let opaque terrain hide the dry edges. Query the loaded ground through
`sampleWater` for swimming and the camera medium. The current is in m/s.
The wading apron joins the sea on the 2 m lattice after interpolation.

| X, Z (m) | Bed Y (m) | Check                                 |
| -------- | --------: | ------------------------------------- |
| −38, 48  |     −0.56 | Still, below the swim threshold       |
| −58, 56  |      −3.2 | Still, enough room to submerge        |
| −48, −32 |        −7 | Upper lip with 0.16 m/s toward −Z     |
| −60, 26  |     −10.4 | Open swim across the current boundary |
| −46, −14 |       −10 | Mid shelf                             |
| −50, −22 |     −11.5 | Mid shelf flank                       |
| −68, −44 |       −20 | Lower shelf                           |
| −76, −32 |       −31 | Deep channel                          |

Use `tests/e2e/sea.spec.ts` for the keyboard dive and return. The terrain
stream, collider and surface registration all run on the existing default
boot path. The offshore water past the surveyed perimeter is visual only.

## Outer approaches

The low western and eastern passes end in a rock slope. On the original
mesh a normal walk went beyond the last sample in both places. The
profiles in `tools/world-editor/blockout/rim.ts` control the final four
metres of the survey. Keep the two adjacent regions open to one another
and use the same triangles for collision and rendering. Move the outer
profiles with the survey when extending the terrain.

Run `npm run test:e2e -- rim.spec.ts` for the two outward walks and
returns. The editor tests cover the slopes, normal samples, two metres
of headroom inside region bounds and the long views over both saddles.
