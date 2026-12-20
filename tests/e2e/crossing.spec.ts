import { openCrossing } from './crossing-input';
import { expect, test } from '@playwright/test';
import type { GameServices } from '../../src/contracts';
type Host = Window & { __BTK__?: GameServices };
test('the last pair of exposed crests brackets a swim into the next region', async ({ page }) => {
  test.setTimeout(120000);
  await page.setViewportSize({ width: 320, height: 180 });
  await page.goto('/?debug');
  await page.waitForFunction(() => Boolean((window as Host).__BTK__));
  await page.evaluate(() => {
    const game = (window as Host).__BTK__;
    game?.render.setQuality('low');
    game?.bus.emit('debug:teleport-requested', { position: [-60, -1.4, -104] });
  });
  await page.waitForFunction(() => (window as Host).__BTK__?.render.camera.position.x === -60);
  const banks = await page.evaluate(() => {
    const game = (window as Host).__BTK__;
    if (!game) throw new Error('No game');
    return [game.world.heightAt(-70, -108), game.world.heightAt(-52, -112)];
  });
  for (const h of banks) expect(h).toBeGreaterThan(2);
  const sealed = await page.evaluate(() => {
    const g = (window as Host).__BTK__;
    if (!g) throw new Error('No game');
    return [
      [-60, 0],
      [-60, -15],
      [-36, -2],
      [-46, 2],
      [10, 8],
    ].map(([x = 0, y = 0]) => g.physics.raycast([x, y, -124], [0, 0, -1], 5, ['static'])?.userData);
  });
  expect(sealed).toEqual(['divide', 'divide', 'divide', 'divide', 'divide']);
  await openCrossing(page);
  const clear = await page.evaluate(() => {
    const game = (window as Host).__BTK__;
    if (!game) throw new Error('Missing game');
    // A5's walking deck follows this line above the water.
    return [-47, -46, -45].every(
      (x) => !game.physics.raycast([x, 2, -60], [0, 0, -1], 108, ['static']),
    );
  });
  expect(clear).toBe(true);
  await page.keyboard.down('w');
  try {
    await page.waitForFunction(
      () => ((window as Host).__BTK__?.render.camera.position.z ?? 0) < -130,
    );
  } finally {
    await page.keyboard.up('w');
  }
  const arrival = await page.evaluate(() => {
    const game = (window as Host).__BTK__;
    if (!game) throw new Error('No game');
    const { x, y, z } = game.render.camera.position;
    return {
      region: game.world.regionAt([x, y, z]),
      wet: game.world.sampleWater([x, y - 1, z]).submerged,
    };
  });
  expect(arrival).toEqual({ region: 'submerged_ruins', wet: true });
});
