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
          let plants = 0;
          let channelRocks = 0;
          let channelPlants = 0;
          scene.traverseVisible((node) => {
            const stone = node.name === 'basin-outcrops';
            if ((!stone && !node.name.startsWith('coastal-')) || !('instanceMatrix' in node))
              return;
            if (stone) batches++;
            else plants++;
            const matrix = node.instanceMatrix as { array: Float32Array };
            for (let i = 13; i < matrix.array.length; i += 16) {
              const x = matrix.array[i - 1];
              const z = matrix.array[i + 1];
              if (x !== undefined && z !== undefined && x < -48 && z < -25 && z > -40) {
                if (stone) channelRocks++;
                else channelPlants++;
              }
              if (stone) continue;
              const y = matrix.array[i];
              if (y !== undefined)
                bands.add(y < -16 ? 'deep' : y < 0 ? 'shelf' : y < 2 ? 'coast' : 'approach');
            }
          });
          return {
            batches,
            plants,
            channel: channelRocks >= 6 && channelPlants >= 10,
            bands: [...bands].sort(),
          };
        }),
      { timeout: 30000 },
    )
    .toEqual({
      batches: 6,
      plants: 6,
      channel: true,
      bands: ['approach', 'coast', 'deep', 'shelf'],
    });
});
