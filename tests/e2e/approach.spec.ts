import { test, expect } from '@playwright/test';
import type { GameServices } from '../../src/contracts';
import type { BufferGeometry } from 'three';
type Host = Window & { __BTK__?: GameServices };
test('the chalk approach leads up to a shaded foot at the high turn', async ({ page }) => {
  test.slow();
  await page.setViewportSize({ width: 480, height: 270 });
  await page.goto('/?debug');
  await page.waitForFunction(() =>
    Boolean((window as Host).__BTK__?.render.scene.getObjectByName('basin_site_02')),
  );
  const result = await page.evaluate(() => {
    const scene = (window as Host).__BTK__?.render.scene;
    if (!scene) throw new Error('Missing coast');
    const sample = (x: number, z: number) => {
      for (const object of scene.children) {
        const g = (object as { geometry?: BufferGeometry }).geometry;
        if (!g || object.position.x !== 0 || object.position.z !== 0) continue;
        const pos = g.getAttribute('position'),
          tint = g.getAttribute('color');
        if (!g.hasAttribute('position') || !g.hasAttribute('color') || pos.count < 4000) continue;
        for (let i = 0; i < pos.count; i++)
          if (pos.getX(i) === x && pos.getZ(i) === z && pos.getY(i) > 10) return tint.getX(i);
      }
      throw new Error('Missing terrain sample');
    };
    const turn = scene.getObjectByName('basin_site_02') as { geometry?: BufferGeometry };
    // Follow the centre of the walk. The next row crosses a shaded stone.
    return {
      low: turn.geometry?.boundingBox?.min.y,
      base: sample(64, 64),
      walk: sample(58, 64),
      rock: sample(58, 66),
    };
  });
  expect(result.low).toBeLessThan(-2);
  expect(result.walk).toBeGreaterThan(2 * result.base);
  expect(result.walk).toBeGreaterThan(result.rock);
});
