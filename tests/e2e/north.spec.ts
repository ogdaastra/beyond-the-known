import { expect, test } from '@playwright/test';
import type { GameServices } from '../../src/contracts';
type Host = Window & { __BTK__?: GameServices };

test('swim to the northern landing between the two projecting banks', async ({ page }) => {
  test.slow();
  await page.setViewportSize({ width: 360, height: 203 });
  await page.goto('/?debug');
  await page.waitForFunction(() => Boolean((window as Host).__BTK__));
  await page.evaluate(() => {
    const game = (window as Host).__BTK__;
    game?.render.setQuality('low');
    game?.bus.emit('debug:teleport-requested', { position: [0, -7.8, -166] });
  });
  await page.waitForFunction(() => {
    const game = (window as Host).__BTK__;
    return (
      game &&
      game.render.camera.position.z < -165 &&
      game.world.heightAt(-8, -182) !== null &&
      game.world.heightAt(8, -176) !== null
    );
  });
  await page.keyboard.down('w');
  try {
    await page.waitForFunction(
      () => ((window as Host).__BTK__?.render.camera.position.z ?? 0) < -176,
    );
  } finally {
    await page.keyboard.up('w');
  }
  const arrival = await page.evaluate(() => {
    const game = (window as Host).__BTK__;
    if (!game) throw new Error('Missing game');
    const {
      world,
      render: { camera },
    } = game;
    const { x, y, z } = camera.position;
    return {
      x,
      region: world.regionAt([x, y, z]),
      swimming: world.sampleWater([x, y, z]).submerged,
      bed: world.heightAt(0, -176),
      west: world.heightAt(-8, -182),
      east: world.heightAt(8, -176),
    };
  });
  expect(arrival).toMatchObject({
    x: expect.closeTo(0, 1),
    region: 'submerged_ruins',
    swimming: true,
    bed: -12,
  });
  expect(arrival.west).toBeGreaterThan(2);
  expect(arrival.east).toBeGreaterThan(2);
});
