import { expect, test } from '@playwright/test';
import type { GameServices } from '../../src/contracts';

type Host = Window & { __BTK__?: GameServices; __BTK_STATUS__?: { ready: boolean } };

test('climb both basin faces and walk onto the upper landing', async ({ page }) => {
  test.slow();
  await page.setViewportSize({ width: 480, height: 270 });
  await page.goto('/?debug');
  await page.waitForFunction(() => (window as Host).__BTK_STATUS__?.ready);
  await page.evaluate(() => {
    const game = (window as Host).__BTK__;
    if (!game) throw new Error('No game');
    game.bus.emit('debug:teleport-requested', { position: [26, 8, 71] });
  });
  await page.waitForFunction(() => {
    const p = (window as Host).__BTK__?.render.camera.position;
    return p && Math.abs(p.x - 26) < 0.05 && Math.abs(p.z - 71) < 0.15;
  });
  await page.keyboard.down('w');
  try {
    await page.waitForFunction(() => {
      const game = (window as Host).__BTK__;
      return game && game.render.camera.position.z < 70.49;
    });
    await page.keyboard.down('Space');
    await page.waitForFunction(() => {
      const game = (window as Host).__BTK__;
      return game && game.render.camera.position.z < 65;
    });
  } finally {
    await page.keyboard.up('Space');
    await page.keyboard.up('w');
  }
  await expect
    .poll(() => page.evaluate(() => (window as Host).__BTK__?.render.camera.position.y))
    .toBeCloseTo(11.75 + 1.62, 1);
});
