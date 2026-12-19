# Modular stone kit v1

Every row has two independently loadable, opaque GLBs named `<piece>-lod0.glb` and
`<piece>-lod1.glb`. Select one level per placement. Use the same base-centre pivot at Y=0,
metres, +Y up, front +Z, scale 1. Both levels preserve the silhouette cuts, bounds and
traversal dimensions. Begin with LOD0 near the camera and test the switch at 40 m with
hysteresis. Instance repeated pieces of one level together. Colours live on vertices.
No texture fetches or emissive markers.

| Piece        | Width × height × depth (m) | Clear width × height (m) | Triangles near / far |
| ------------ | -------------------------- | ------------------------ | -------------------- |
| pillar-split | 1 × 4 × 1                  | —                        | 152 / 48             |
| pillar-spire | 1 × 6 × 1                  | —                        | 152 / 48             |
| slab-deck    | 4 × 0.5 × 4                | —                        | 56 / 20              |
| slab-bridge  | 4 × 0.5 × 2                | —                        | 56 / 20              |
| arch-bay     | 4 × 4 × 1                  | 2.5 × 2.5                | 316 / 44             |
| arch-span    | 8 × 6 × 1                  | 6 × 3.5                  | 316 / 44             |
| doorway      | 3 × 3.5 × 1                | 1.5 × 2.25               | 212 / 60             |
| stairs       | 2 × 2 × 4                  | —                        | 284 / 84             |

For collision proxies use separate jambs and a lintel around each clear rectangle.
The doorway is an empty frame. Stairs rise toward −Z in ten 0.2 m rises with 0.4 m treads.
Place the lower approach at Z=2, Y=0 and the upper landing at Z=−2, Y=2. A deck centred
at (0, 1.5, −4) meets the top. Keep collision independent of visual LOD.

## Regenerate and inspect

Requires the pipeline from T-M1-A4-02. Run from the repository root after npm ci.

```sh
node --import tsx tools/asset-pipeline/kit.ts > /tmp/kit.json
node --import tsx tools/asset-pipeline/pipeline.ts /tmp/kit.json
npm run validate:assets
git diff --exit-code -- assets/models/modular/*.glb
```

For a comparison with plain bounds, run `node --import tsx tools/asset-pipeline/capture.ts`
with Playwright Chromium installed or PLAYWRIGHT_CHROMIUM_PATH set. The script renders
2400 × 1200 stills into the ignored .previews directory. The block reference, near kit
and far kit use identical framing and shadows. Render counts include the floor and shadow
pass. This is an offline review fixture. No assets are registered in the application yet.
