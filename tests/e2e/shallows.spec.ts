import { expect, test } from '@playwright/test';
import type { GameServices } from '../../src/contracts';
type Host = Window & { __BTK__?: GameServices };
test('a swimmer from the shallow bank clears the first rock pair and reaches the shelf', async ({
  page,
}) => {
  test.slow();
  await page.setViewportSize({ width: 360, height: 203 });
  await page.goto('/?debug');
  await page.waitForFunction(() => Boolean((window as Host).__BTK__));
  await page.evaluate(() => {
    const game = (window as Host).__BTK__;
    game?.render.setQuality('low');
    game?.bus.emit('debug:teleport-requested', { position: [-33, -3.7, -6.7] });
  });
  await page.waitForFunction(() => (window as Host).__BTK__?.render.camera.position.x === -33);
  await page.locator('#game-canvas').click();
  await page.waitForFunction(() => Boolean(document.pointerLockElement));
  await page.evaluate(async () => {
    for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame);
    const camera = (window as Host).__BTK__?.render.camera;
    if (!camera) throw new Error('No camera');
    document.dispatchEvent(
      new MouseEvent('mousemove', { movementX: Math.round((camera.rotation.y - 1.12) / 0.002) }),
    );
  });
  await expect
    .poll(() => page.evaluate(() => (window as Host).__BTK__?.render.camera.rotation.y))
    .toBeCloseTo(1.12, 2);
  await page.keyboard.down('w');
  try {
    await page.waitForFunction(
      () => ((window as Host).__BTK__?.render.camera.position.x ?? 0) < -45.5,
    );
  } finally {
    await page.keyboard.up('w');
  }
  const end = await page.evaluate(() => {
    const game = (window as Host).__BTK__;
    if (!game) throw new Error('Missing game');
    const { x, y, z } = game.render.camera.position;
    return {
      wet: game.world.sampleWater([x, y, z]).submerged,
      bed: game.world.heightAt(x, z),
      y,
      z,
    };
  });
  expect(end.wet).toBe(true);
  expect(end.y).toBeLessThan(-1.5);
  expect(end.bed).toBeLessThan(-8);
  expect(Math.abs(end.z + 14)).toBeLessThan(2);
});
