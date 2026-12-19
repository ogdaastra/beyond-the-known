import { expect, test } from '@playwright/test';
import type { GameServices } from '../../src/contracts';

type Host = Window & { __BTK__?: GameServices };

test('default terrain frames the approach and both dive shelves with resident art', async ({
  page,
}) => {
  await page.setViewportSize({ width: 480, height: 270 });
  await page.goto('/?debug');
  await expect
    .poll(
      () =>
        page.evaluate(() => {
          const game = (window as Host).__BTK__;
          if (!game) return null;
          const { scene } = game.render;
          const bands = new Set<string>();
          let batches = 0;
          scene.traverseVisible((node) => {
            if (node.name === 'basin-outcrops') batches++;
            if (!node.name.startsWith('coastal-') || !('instanceMatrix' in node)) return;
            const matrix = node.instanceMatrix as { array: Float32Array };
            for (let i = 13; i < matrix.array.length; i += 16) {
              const y = matrix.array[i];
              if (y !== undefined)
                bands.add(y < -16 ? 'deep' : y < 0 ? 'shelf' : y < 2 ? 'coast' : 'approach');
            }
          });
          return { batches, bands: [...bands].sort() };
        }),
      { timeout: 30000 },
    )
    .toEqual({ batches: 4, bands: ['approach', 'coast', 'deep', 'shelf'] });
});
