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
