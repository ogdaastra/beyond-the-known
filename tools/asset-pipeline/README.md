# Modular asset pipeline

From the repository root, run `npm ci`, then use Node 22.12+ with the locked tsx loader.
Mesh compression uses meshoptimizer 1.1.1 from the existing lock. No browser or Blender
installation is needed for these generated shapes.

```sh
node --import tsx tools/asset-pipeline/pipeline.ts
node --import tsx tools/asset-pipeline/pipeline.ts /tmp/shapes.json
npm run validate:assets
```

With no inputs the command reports the current assets total. With inputs it checks all
outputs together before replacing matching paths. It prints bounds, triangles, decoded
vertex bytes, compressed file bytes and draw count per model. The default limits are 5,000 triangles
per piece, 8 MiB per file and 150 MiB for the tree, including unchanged files.

## Swimming model

Rebuild both detail levels and their separate light bands together.
The open shell faces forward along +Z and shares the existing animation pivot.

```sh
node --import tsx --input-type=module -e "import {swimmerModel} from './tools/asset-pipeline/swimmer.ts'; import {writeFileSync} from 'node:fs'; writeFileSync('assets/models/creatures/phase-drifter.glb',(await swimmerModel()).glb)"
```

## Model recipe

Save this example as /tmp/shapes.json. Each array entry becomes a separate GLB in
`assets/models/modular/`. Generate a separate entry for each LOD. Test samples can be
removed after review.

```json
[
  {
    "name": "sample-lod0",
    "parts": [
      {
        "outline": [
          [-1, 0],
          [1, 0],
          [1, 0.8],
          [0.8, 1],
          [-1, 1]
        ],
        "depth": 0.5,
        "tint": "#56616a"
      }
    ]
  }
]
```

Supply simple closed profiles without repeating the first point. Coordinates are X,Y in
metres. Extrude along Z about optional `centre` (default 0). For stairs use `side: true`
to draw along −Z,Y and extrude along X. Keep the lowest Y at zero. Use flat sRGB tints.
Each file has one opaque primitive, linear vertex colours and an EXT_meshopt_compression
stream. Set Three's MeshoptDecoder before loading. The generator targets flat modular
geometry, with no UVs, animation, imported Blender files or engine dependencies.

## Field kit

Six rigid parts share one meshopt stream. This camera-facing model has its own 65,000-triangle allowance. The three separate fittings keep the original limit. The joint origin option keeps signed
coordinates around each wrist, grip, eye or hip. Grounded kit pieces still use
the base check. Author in millimetres and export in metres. Rebuild with

```sh
node --import tsx --input-type=module -e "import {fieldKitModel} from './tools/asset-pipeline/field.ts'; import {writeFileSync} from 'node:fs'; writeFileSync('assets/models/field-kit.glb',(await fieldKitModel()).glb)"
node --import tsx --input-type=module -e "import {fieldFittings} from './tools/asset-pipeline/field.ts'; import {writeFileSync} from 'node:fs'; writeFileSync('assets/models/field-fittings.glb',(await fieldFittings()).glb)"
```

## Separate colour atlases

The reference encoder is **Basis Universal v1.15**, official GitHub release
`v1.15_rel2`. The [authoring proposal](../../docs/project/proposals/2026-12-19-a4-offline-encoders.md)
describes the original trial. The installer pins and checks both the release archive and
the Linux x86-64 SSE4.1 binary with SHA-256. It needs curl, unzip and sha256sum. It prints
the executable path and reuses a verified installation without downloading again.
Set BTK_BASISU_PREFIX to override the default ~/.cache/btk-basisu/v1.15_rel2 directory.
For a self-made, power-of-two sRGB PNG (up to 2048 per side):

```sh
BASISU=$(bash tools/asset-pipeline/install-basisu.sh)
export BASISU
node --import tsx tools/asset-pipeline/pipeline.ts /tmp/mineral.png
"$BASISU" -validate -file assets/textures/mineral.ktx2
```

The command accepts multiple JSON and PNG paths. The PNG basename becomes the texture
name. Use lowercase kebab-case. The CLI generates single-threaded ETC1S KTX2 with a full
mip chain for later use by materials. Keep original artwork or its generation script and
provenance. Do not use this colour path for normals or linear data.

## Photographic coast surfaces

Run `bash tools/blender/run.sh tools/asset-pipeline/coast.py` at the repository root
with the pinned Blender environment, curl and the Basis encoder on PATH. The script
fetches six 1k Poly Haven sources into temporary storage, verifies SHA-256, then uses
Blender's linear pixels to extract relief colour, a leaf crop and a cloud mask. The
existing texture step checks mip counts, compression and budgets before writing.
Pass `cliff` to rebuild the cliff scan alone, `gravel` for the trail or `coast` for the original four.
Only the KTX2 derivatives ship. The browser never contacts the library.

Check each source page and author against [credits](../../assets/CREDITS.md) before
changing any digest. Add one exact credit row per output. Run `npm run check` to
validate coverage and the asset caps. Then check the decoded maps in the basin browser test.

## Sky radiance

Use the same original CC0 Kloofendal HDRI as the cloud mask. The importer checks
its digest. Use Node 22.15 or later for built-in Zstandard support.

```sh
curl -fsSL https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/1k/kloofendal_48d_partly_cloudy_puresky_1k.hdr -o /tmp/basin.hdr
node --import tsx tools/asset-pipeline/sky.ts /tmp/basin.hdr
```

The 128 × 64, linear RGBA16F KTX2 carries a single blurred level sampled at LOD 0.
The Zstandard payload preserves values above white. ETC1S would clip them.
There is no second cloud layer. The existing sky shader supplies the disc,
horizon blend and low-preset gradient. The file is loaded by the existing
Basin sky hook, with linear filtering and repeat along longitude.

## Scanned footings

Run `node --import tsx tools/asset-pipeline/shelf-rock.ts` from the repository
root. An optional path supplies the original Coast Land Rocks 03 binary offline.
Verify its licence and accessor layout before changing the digest. The importer
reprojects the reduced scan onto our existing CC0 map. Both levels have one
origin and cover 8 × 5 m. Keep the original source out of Git.
