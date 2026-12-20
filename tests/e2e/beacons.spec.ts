import { test, expect } from '@playwright/test';
import type { GameServices } from '../../src/contracts';
type Host = Window & { __BTK__?: GameServices };
test('the swimmer can see both crowns from the crossing', async ({ page }) => {
  test.slow();
  await page.setViewportSize({ width: 480, height: 270 });
  await page.goto('/?debug');
  await page.waitForFunction(() => Boolean((window as Host).__BTK__));
  await page.evaluate(() => {
    const game = (window as Host).__BTK__;
    game?.render.setQuality('low');
    game?.bus.emit('debug:teleport-requested', { position: [-60, -1.4, -132] });
  });
  await page.waitForFunction(() => {
    const game = (window as Host).__BTK__;
    return (
      game &&
      Math.abs(game.render.camera.position.x + 60) < 0.25 &&
      game.world.heightAt(-82, -160) !== null
    );
  });
  const sight = await page.evaluate(() => {
    const game = (window as Host).__BTK__;
    if (!game) throw new Error('No game');
    const { x, y, z } = game.render.camera.position;
    return [
      [-80, -158, 17],
      [-46, -178, 25],
    ].map(([u, v, h]) => {
      if (u === undefined || v === undefined || h === undefined) throw new Error('Missing bearing');
      const dx = u - x,
        dy = h - y,
        dz = v - z;
      const distance = Math.hypot(dx, dy, dz);
      const hit = game.physics.raycast(
        [x, y, z],
        [dx / distance, dy / distance, dz / distance],
        distance,
        ['terrain', 'static'],
      );
      return hit && distance - hit.distance;
    });
  });
  for (const gap of sight) expect(gap).toBeLessThan(6);
});
