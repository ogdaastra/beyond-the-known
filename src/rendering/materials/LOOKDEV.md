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

Vite emits the 16 original GLBs as URLs in the lazy chunk. Both levels are loaded
for instant comparison. The small scene-local reader uses Three's bundled Meshopt
decoder until A1's loader is available. The far silhouettes use instanced LOD 1.
The still water study uses baked vertex tints and a pale horizon. The four swatches
isolate the actual tint stops. No live reflections, animation or refraction.

Once wired, run `npm run build` then `node --import tsx tools/asset-pipeline/review.ts`
with Playwright Chromium available. This checks that ordinary boot requests no kit
files, exercises both framings and the LOD control, verifies Exit and records 2×
screenshots in the ignored `.previews/` directory.
