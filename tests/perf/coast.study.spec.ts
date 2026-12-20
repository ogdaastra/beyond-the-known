import { test, expect } from '@playwright/test';
import type { GameServices } from '../../src/contracts';
import type { Material } from 'three';

type Host = Window & { __BTK__?: GameServices };

test('default coast draws both relief finishes at the starting view', async ({ page }) => {
  await page.setViewportSize({ width: 480, height: 270 });
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.goto('/?debug');
  await page.waitForFunction(() =>
    (window as Host).__BTK__?.render.scene.getObjectByName('coast-cloud'),
  );
  const changed = await page.evaluate(async () => {
    const game = (window as Host).__BTK__;
    if (!game) throw new Error('Missing game');
    game.clock.setPaused(true);
    const { scene } = game.render;
    const surfaces = new Set<Material>();
    scene.traverseVisible((object) => {
      if (!('material' in object)) return;
      const m = object.material as Material;
      if (m.defines?.['BTK_STONE'] !== undefined) surfaces.add(m);
    });
    const read = () =>
      new Promise<Uint8Array>((resolve) => {
        const previous = scene.onAfterRender.bind(scene);
        scene.onAfterRender = (renderer) => {
          scene.onAfterRender = previous;
          const gl = renderer.getContext();
          const w = gl.drawingBufferWidth,
            h = gl.drawingBufferHeight / 2;
          const pixels = new Uint8Array(w * h * 4);
          gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
          resolve(pixels);
        };
      });
    const diffs = [];
    let last = await read();
    for (const kind of [1, 0]) {
      for (const m of surfaces)
        if (m.defines?.['BTK_STONE'] === kind) {
          delete m.defines['BTK_STONE'];
          m.needsUpdate = true;
        }
      const next = await read();
      let count = 0;
      for (let i = 0; i < last.length; i += 4)
        if (Math.abs((last[i] ?? 0) - (next[i] ?? 0)) > 6) count++;
      diffs.push(count);
      last = next;
    }
    return diffs;
  });
  console.info('Changed stone and ground pixels', changed);
  expect(errors).toEqual([]);
  expect(changed[0]).toBeGreaterThan(300);
  expect(changed[1]).toBeGreaterThan(2500);
});
