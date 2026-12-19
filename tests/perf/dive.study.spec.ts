import { expect, test } from '@playwright/test';
import type { GameServices } from '../../src/contracts';
import type { ThreeRenderService } from '../../src/rendering';
import type { FogExp2 } from 'three';

type Host = Window & { __BTK__?: GameServices };

test('the basin camera dims and recovers with real swim controls', async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 360 });
  await page.goto('/?debug');
  await page.waitForFunction(() => Boolean((window as Host).__BTK__));
  const read = () =>
    page.evaluate(() => {
      const game = (window as Host).__BTK__;
      if (!game) throw new Error('Missing player');
      const { scene, renderer, camera } = game.render as ThreeRenderService;
      return {
        density: (scene.fog as FogExp2).density,
        exposure: renderer.toneMappingExposure,
        y: camera.position.y,
      };
    });
  const air = await read();
  await page.evaluate(() => {
    (window as Host).__BTK__?.bus.emit('debug:teleport-requested', { position: [-48, -1.3, -32] });
  });
  await expect.poll(async () => (await read()).y).toBeLessThan(1);
  await page.keyboard.down('c');
  try {
    await expect.poll(async () => (await read()).y).toBeLessThan(-0.3);
    const shallow = await read();
    expect(shallow.density).toBeGreaterThan(air.density);
    await expect.poll(async () => (await read()).y, { timeout: 15000 }).toBeLessThan(-3.5);
    const deep = await read();
    expect(deep.density).toBeGreaterThan(shallow.density);
    expect(deep.exposure).toBeLessThan(shallow.exposure);
  } finally {
    await page.keyboard.up('c');
  }
  await page.keyboard.down('Space');
  try {
    await expect
      .poll(read, { timeout: 15000 })
      .toMatchObject({ density: air.density, exposure: air.exposure });
  } finally {
    await page.keyboard.up('Space');
  }
});
