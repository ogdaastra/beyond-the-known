# Kit and material review

The review uses A1's sky, height fog, quality settings and render system. Compare
the eight pieces on their own shelves. Drag to orbit, scroll to zoom and right-drag
to pan. **Kit** resets the shot. **Materials** frames dry stone, wet stone, alloy
and a citron rim sample above four water tints, ordered from shallow to deep.
**LOD 0 / LOD 1** switches geometry without changing the camera. **Exit** returns
to the game. Append `&debug` to `?lookdev` for the existing readout.

## Integration for A6

Lazy-import `./rendering/materials/lookdev` from the composition root only when
`params.has('lookdev')`. Register `createLookDev(canvas, uiRoot)` in place of
gameplay, the test environment, orbit camera and save/menu controls. Keep the
renderer, HUD and boot status. The system loads the kit in `init`, responds to
input without an update loop and releases controls and GPU resources in `dispose`.
The test harness patch in `tools/asset-pipeline/lookdev.patch` demonstrates the
wiring against e532520. Adapt it if player wiring has changed.

## Review scope

Vite emits the 16 kit and two wildlife GLBs as URLs in the lazy chunk. Both levels are loaded
for instant comparison. The small scene-local reader uses Three's bundled Meshopt
decoder until A1's loader is available. The far silhouettes use instanced LOD 1.
The still water study uses baked vertex tints and a pale horizon. The four swatches
isolate the actual tint stops. No live reflections, animation or refraction.

Once wired, run `npm run build` then `node --import tsx tools/asset-pipeline/review.ts`
with Playwright Chromium available. This checks that ordinary boot requests no kit
files, exercises both framings and the LOD control, verifies Exit and records 2×
screenshots in the ignored `.previews/` directory.

## Water palette

**Water** returns to the kit view and opens four sRGB swatches. Drag the sight path
slider or use arrow keys in 1 m steps. Home and End compare 0 and 50 m. Down and
Grazing compare the surface from above. Level and Up compare the same optical path
underwater. The panel shows unlit targets outside the scene's tone mapping. It updates
on input only and does not simulate a dive or recolour the static study plane.

## Wildlife

**Wildlife** frames the placeholder at its authored scale. Both files under
`assets/models/placeholder/` are single-mesh, vertex-coloured, Meshopt GLBs.
For A5/A6 use the base filename at near detail and the `-far` suffix at distance.
Use a base-centre pivot, +Y up, −Z forward. The review uses the kit's shared
vertex-colour material. Movement and spawning stay outside the art study.

To rebuild from the repository root run

```sh
node --import tsx --input-type=module <<'JS'
import { wildlife } from './tools/asset-pipeline/wildlife.ts'
import { writeFileSync } from 'node:fs'
for (const level of [0, 1]) {
  const {name, glb} = await wildlife(level)
  writeFileSync('assets/models/placeholder/' + name + '.glb', glb)
}
JS
```
