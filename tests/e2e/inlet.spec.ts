import { expect, test } from '@playwright/test';
import type { GameServices } from '../../src/contracts';
type Host = Window & { __BTK__?: GameServices };
test('swim out of the inlet onto the graded southern path', async ({ page }) => {
  test.slow();
  await page.setViewportSize({ width: 360, height: 203 });
  await page.goto('/?debug');
  await page.waitForFunction(() => !!(window as Host).__BTK__);
  await page.evaluate(() => {
    const game = (window as Host).__BTK__;
    game?.render.setQuality('low');
    game?.bus.emit('debug:teleport-requested', { position: [-58, -1.4, 62] });
  });
  await page.waitForFunction(() => {
    const game = (window as Host).__BTK__;
    return (
      game?.render.camera.position.x === -58 && game.world.sampleWater([-58, -1, 62]).submerged
    );
  });
  await page.keyboard.down('s');
  try {
    await page.waitForFunction(() => {
      const p = (window as Host).__BTK__?.render.camera.position;
      return p && p.z > 71;
    });
  } finally {
    await page.keyboard.up('s');
  }
  const result = await page.evaluate(() => {
    const game = (window as Host).__BTK__;
    if (!game) throw new Error('Missing game');
    const { x, y, z } = game.render.camera.position;
    const land = game.world.heightAt(x, z);
    return {
      land,
      eye: land === null ? null : y - land,
      foot: game.world.heightAt(-58, 70),
      ridge: game.world.heightAt(-34, 88),
    };
  });
  expect(result.land).toBeGreaterThan(1);
  expect(result.eye).toBeCloseTo(1.62, 1);
  expect(result.foot).toBeCloseTo(1.491790771484375);
  expect(result.ridge).toBeGreaterThan(24);
});
