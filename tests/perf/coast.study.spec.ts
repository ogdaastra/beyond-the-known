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

test('the two distant cliff profiles show relief through the haze at spawn', async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 360 });
  await page.goto('/?debug');
  await page.waitForFunction(() => {
    const scene = (window as Host).__BTK__?.render.scene;
    const fins = scene?.getObjectByName('basin-horizon-fins');
    return (
      scene?.getObjectByName('coast-cloud') &&
      fins &&
      'material' in fins &&
      (fins.material as { map?: { name: string } }).map?.name === 'coast-cliff'
    );
  });
  const pixels = await page.evaluate(async () => {
    const game = (window as Host).__BTK__;
    if (!game) throw new Error('Missing game');
    game.clock.setPaused(true);
    const { scene } = game.render;
    const read = () =>
      new Promise<Uint8Array>((resolve) => {
        const previous = scene.onAfterRender.bind(scene);
        scene.onAfterRender = (renderer) => {
          scene.onAfterRender = previous;
          const gl = renderer.getContext();
          const top = new Uint8Array(640 * 180 * 4);
          gl.readPixels(0, 180, 640, 180, gl.RGBA, gl.UNSIGNED_BYTE, top);
          resolve(top);
        };
      });
    const original = await read();
    for (const name of ['basin-horizon-fins', 'basin-horizon-cleft']) {
      const profile = scene.getObjectByName(name);
      if (!profile || !('material' in profile)) throw new Error('Missing profile');
      const material = profile.material as Material;
      delete material.defines?.['BTK_STONE'];
      material.needsUpdate = true;
    }
    const base = await read();
    const counts = { left: 0, right: 0 };
    for (let i = 0; i < base.length; i += 4) {
      if (Math.abs((base[i] ?? 0) - (original[i] ?? 0)) < 4) continue;
      if ((i / 4) % 640 < 320) counts.left++;
      else counts.right++;
    }
    return counts;
  });
  console.info('Distant profile pixels', pixels);
  expect(pixels.left).toBeGreaterThan(200);
  expect(pixels.right).toBeGreaterThan(50);
});
