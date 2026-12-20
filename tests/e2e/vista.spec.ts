import { expect, test } from '@playwright/test';
import type { GameServices } from '../../src/contracts';

type Host = Window & { __BTK__?: GameServices };

test('both standing views on the upper walk reach the northern silhouettes', async ({ page }) => {
  test.slow();
  await page.setViewportSize({ width: 480, height: 270 });
  await page.goto('/?debug');
  for (const [x, z, targets] of [
    [
      16,
      -80,
      [
        [-40, -160],
        [-8, -182],
        [8, -176],
      ],
    ],
    [
      62,
      -78,
      [
        [8, -176],
        [48, -208],
      ],
    ],
  ] as const) {
    await page.waitForFunction(
      ({ x, z }) => typeof (window as Host).__BTK__?.world.heightAt(x, z) === 'number',
      { x, z },
    );
    await page.evaluate(
      ({ x, z }) => {
        const game = (window as Host).__BTK__;
        const y = game?.world.heightAt(x, z);
        if (typeof y !== 'number' || !game) throw new Error('Missing rim');
        game.render.setQuality('low');
        game.bus.emit('debug:teleport-requested', { position: [x, y, z] });
      },
      { x, z },
    );
    await page.waitForFunction(
      ({ z, targets }) => {
        const game = (window as Host).__BTK__;
        return (
          game &&
          Math.abs(game.render.camera.position.z - z) < 0.25 &&
          targets.every(([u, v]) => game.world.heightAt(u, v) !== null)
        );
      },
      { z, targets },
    );
    const gaps = await page.evaluate((targets) => {
      const game = (window as Host).__BTK__;
      if (!game) throw new Error('No game');
      const { x, y, z } = game.render.camera.position;
      return targets.map(([u, v]) => {
        const h = game.world.heightAt(u, v);
        if (h === null) throw new Error('Missing crest');
        const dx = u - x,
          dy = h - 0.5 - y,
          dz = v - z;
        const length = Math.hypot(dx, dy, dz);
        const hit = game.physics.raycast(
          [x, y, z],
          [dx / length, dy / length, dz / length],
          length + 1,
          ['terrain', 'static'],
        );
        return hit ? Math.abs(length - hit.distance) : null;
      });
    }, targets);
    for (const gap of gaps) expect(gap).toBeLessThan(3);
  }
});
