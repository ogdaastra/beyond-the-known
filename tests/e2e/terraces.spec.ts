import { test, expect } from '@playwright/test';
import type { GameServices } from '../../src/contracts';
type Host = Window & { __BTK__?: GameServices };
test('the central descent stays open between the submerged crests', async ({ page }) => {
  test.slow();
  await page.setViewportSize({ width: 360, height: 203 });
  await page.goto('/?debug');
  await page.waitForFunction(() => Boolean((window as Host).__BTK__));
  await page.evaluate(() => {
    const game = (window as Host).__BTK__;
    game?.render.setQuality('low');
    game?.bus.emit('debug:teleport-requested', { position: [0, -12, -198] });
  });
  await page.waitForFunction(() => {
    const game = (window as Host).__BTK__;
    return game && game.render.camera.position.z < -196 && game.world.heightAt(-10, -208) !== null;
  });
  const open = await page.evaluate(() => {
    const game = (window as Host).__BTK__;
    if (!game) throw new Error('No game');
    const { world } = game;
    for (let i = 0; i <= 96; i++) {
      const z = -176 - i / 2;
      const eye = -10.38 - (14 * i) / 96;
      if (!world.sampleWater([0, eye, z]).submerged) return false;
    }
    return (
      [
        [8, -190],
        [-10, -208],
        [8, -222],
      ] as const
    ).every(
      ([x, z]) =>
        !world.sampleWater([x, -15, z]).submerged && world.sampleWater([x, -1, z]).submerged,
    );
  });
  expect(open).toBe(true);
  await page.keyboard.down('c');
  try {
    await page.waitForFunction(
      () => ((window as Host).__BTK__?.render.camera.position.y ?? 0) < -15,
    );
  } finally {
    await page.keyboard.up('c');
  }
});
