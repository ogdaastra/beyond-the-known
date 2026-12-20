import { test, expect } from '@playwright/test';
import type { GameServices } from '../../src/contracts';
type Host = Window & { __BTK__?: GameServices };

test('both sides of the submerged passages carry rooted growth and rocks', async ({ page }) => {
  test.slow();
  await page.setViewportSize({ width: 320, height: 180 });
  await page.goto('/?debug');
  await page.waitForFunction(() => Boolean((window as Host).__BTK__));
  await page.evaluate(() => {
    const game = (window as Host).__BTK__;
    game?.render.setQuality('low');
    game?.bus.emit('debug:teleport-requested', { position: [-32, -11.5, -175] });
  });
  await expect
    .poll(
      () =>
        page.evaluate(() => {
          const game = (window as Host).__BTK__;
          if (!game || game.render.camera.position.z > -170) return [];
          const counts = (
            [
              [-32, -178],
              [-32, -188],
              [24, -198],
              [24, -208],
            ] as const
          ).map(([u, v]) => ({ u, v, plants: 0, stones: 0 }));
          game.render.scene.traverseVisible((node) => {
            const stone = node.name === 'basin-outcrops';
            if ((!stone && !node.name.startsWith('coastal-')) || !('instanceMatrix' in node))
              return;
            const matrix = (node.instanceMatrix as { array: Float32Array }).array;
            for (let i = 12; i < matrix.length; i += 16) {
              const x = matrix[i],
                z = matrix[i + 2];
              if (x === undefined || z === undefined) continue;
              for (const c of counts) {
                if (Math.hypot(x - c.u, z - c.v) <= 5) {
                  if (stone) c.stones++;
                  else c.plants++;
                }
              }
            }
          });
          return counts.map((c) => c.stones > 0 && c.plants >= 3);
        }),
      { timeout: 30000 },
    )
    .toEqual([true, true, true, true]);
});
