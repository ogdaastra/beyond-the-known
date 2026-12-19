import { expect, test } from '@playwright/test';
import type { GameServices } from '../../src/contracts';
type Host = Window & { __BTK__?: GameServices };

test('both low passes stop a continuous walk and let the player return', async ({ page }) => {
  test.slow();
  await page.setViewportSize({ width: 480, height: 270 });
  await page.goto('/?debug');
  for (const [x, z, key, back] of [
    [120, 38, 'd', 'a'],
    [-120, 64, 'a', 'd'],
  ] as const) {
    await page.waitForFunction(
      ({ x, z }) => typeof (window as Host).__BTK__?.world.heightAt(x, z) === 'number',
      { x, z },
    );
    await page.evaluate(
      ({ x, z }) => {
        const game = (window as Host).__BTK__;
        if (!game) throw new Error('Missing game');
        const y = game.world.heightAt(x, z);
        if (y === null) throw new Error('Missing approach');
        game.bus.emit('debug:teleport-requested', { position: [x, y, z] });
      },
      { x, z },
    );
    await page.waitForFunction(
      (x) => Math.abs(((window as Host).__BTK__?.render.camera.position.x ?? 0) - x) < 0.1,
      x,
    );
    const start = await page.evaluate(() => (window as Host).__BTK__?.clock.elapsed ?? 0);
    await page.keyboard.down(key);
    try {
      await page.waitForFunction(
        (start) => ((window as Host).__BTK__?.clock.elapsed ?? 0) - start > 3.5,
        start,
      );
    } finally {
      await page.keyboard.up(key);
    }
    const edge = await page.evaluate(() => {
      const game = (window as Host).__BTK__;
      if (!game) throw new Error('Missing game');
      const { x, z } = game.render.camera.position;
      return { x: Math.abs(x), ground: game.world.heightAt(x, z) };
    });
    expect(edge.x).toBeGreaterThan(122);
    expect(edge.x).toBeLessThan(127);
    expect(edge.ground).not.toBeNull();
    await page.keyboard.down(back);
    try {
      await page.waitForFunction(
        () => Math.abs((window as Host).__BTK__?.render.camera.position.x ?? Infinity) < 119,
      );
    } finally {
      await page.keyboard.up(back);
    }
  }
});
