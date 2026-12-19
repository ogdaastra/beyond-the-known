import { expect, test } from '@playwright/test';
import type { Scene } from 'three';
import type { GameServices } from '../../src/contracts';

type Host = Window & { __BTK__?: GameServices & { render: { view: { scene: Scene } } } };

test('the playable basin draws both gloves and switches the fitted tools', async ({ page }) => {
  test.slow();
  await page.setViewportSize({ width: 640, height: 360 });
  const file = page.waitForResponse(
    (r) => r.url().includes('/field-kit-') && r.url().endsWith('.glb'),
  );
  await page.goto('/');
  expect((await file).ok()).toBe(true);
  await page.goto('/?debug');
  const parts = () =>
    page.evaluate(async () => {
      const render = (window as Host).__BTK__?.render;
      const names = new Set<string>();
      const restore: (() => void)[] = [];
      // Count the submitted parts themselves. Other streamed models can finish
      // decoding between frames, so a change in scene totals is inconclusive.
      render?.view.scene.traverse((child) => {
        if (!['open-glove', 'grip', 'held-scanner', 'held-receiver'].includes(child.name)) return;
        const original = child.onAfterRender.bind(child);
        child.onAfterRender = (...args) => {
          original(...args);
          const [, , camera, geometry] = args;
          const pos = geometry.getAttribute('position');
          if (!geometry.hasAttribute('position') || !pos.count) return;
          names.add(child.name);
          if (child.name !== 'held-scanner') return;
          // Check the bright graduations against the camera that drew the model.
          // This also works when the separate foreground layer is present.
          const colour = geometry.getAttribute('color');
          const point = camera.position.clone();
          let marks = 0;
          for (let i = 0; i < pos.count; i++) {
            if (colour.getY(i) < 0.98 || colour.getZ(i) < 0.7) continue;
            point.fromBufferAttribute(pos, i).applyMatrix4(child.matrixWorld).project(camera);
            if (Math.abs(point.x) > 1 || Math.abs(point.y) > 0.98 || Math.abs(point.z) > 1) return;
            marks++;
          }
          if (marks) names.add('readout');
        };
        restore.push(() => {
          child.onAfterRender = original;
        });
      });
      try {
        for (let frame = 0; frame < 2; frame++)
          await new Promise<number>((resolve) => requestAnimationFrame(resolve));
        return [...names].sort();
      } finally {
        for (const reset of restore) reset();
      }
    });
  await expect
    .poll(parts, { timeout: 15000 })
    .toEqual(['grip', 'held-scanner', 'open-glove', 'readout']);
  await page.keyboard.down('f');
  await expect.poll(parts).toEqual(['grip', 'held-receiver', 'open-glove']);
  await page.keyboard.up('f');
  await expect.poll(parts).toEqual(['grip', 'held-scanner', 'open-glove', 'readout']);
});
