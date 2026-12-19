# Arrival Basin working surface

The M1 blockout fits four D-020 tiles in a 256 m square around the origin.
The start region comes from the content bundle. The layout in
`public/streamed/world.json` lists its ID, tile indices, filenames and two
water footprints. The surface clips each footprint to the bed. There is no
water shader, final art, structure placement or narrative content in this pass.

## Editing

The hand-drawn height table in `tools/world-editor/blockout/basin.ts` uses
16 m spacing. Edit rows from north to south. The offline bake interpolates
each patch onto the 2 m lattice and repeats perimeter values at the outer
halo. Each binary stores 67 × 67 little-endian floats, including the halo.
Regenerate all four together from the repository root.

```sh
node --import tsx tools/world-editor/blockout/basin.ts
npm test -- tools/world-editor/blockout
```

Keep the initial feet position on the flat pad. Test the northward approach
and the banks on foot after A6 enables main-content boot with streamed ground.
The high perimeter is a rough silhouette. It is not a final traversal boundary.

## Water probes

Both bodies use Y = 0. Use the layout rectangles for surface extents and
let opaque terrain hide the dry edges. Query the loaded ground through
`sampleWater` for swimming and the camera medium. The current is in m/s.
The inner pool is cut on the 2 m lattice after interpolation.

| X, Z (m) | Bed Y (m) | Check                             |
| -------- | --------: | --------------------------------- |
| −38, 48  |     −0.56 | Still, below the swim threshold   |
| −58, 56  |      −3.2 | Still, enough room to submerge    |
| −48, −32 |        −7 | Deep swim with 0.16 m/s toward −Z |
| −48, 26  |  positive | Dry separation                    |
