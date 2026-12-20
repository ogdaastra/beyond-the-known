import { expect, test } from '@playwright/test';
import type { GameServices } from '../../src/contracts';
type Host = Window & { __BTK__?: GameServices };

for (const offset of [0.65, 1.05]) {
  test(
    'walk through the basin passage in both directions at standing height, offset ' +
      String(offset),
    async ({ page }) => {
      test.slow();
      await page.setViewportSize({ width: 480, height: 270 });
      await page.goto('/?debug');
      await page.waitForFunction(
        () => (window as Host).__BTK__?.render.scene.getObjectByName('basin-passage')?.visible,
      );
      // Default controller, including gravity, collision, tile focus and camera
      // interpolation. Start on different sides of the centre line for each pass.
      for (const direction of [1, -1]) {
        const x = 58 + direction * offset;
        const start = direction === 1 ? 16 : 2;
        await page.evaluate(
          ({ x, start }) => {
            const game = (window as Host).__BTK__;
            const ground = game?.world.heightAt(x, start);
            if (!game || typeof ground !== 'number') throw new Error('Missing ground');
            game.bus.emit('debug:teleport-requested', { position: [x, ground, start] });
          },
          { x, start },
        );
        await page.waitForFunction(
          ({ x, start }) => {
            const p = (window as Host).__BTK__?.render.camera.position;
            return p && Math.abs(p.x - x) < 0.05 && Math.abs(p.z - start) < 0.15;
          },
          { x, start },
        );
        const key = direction === 1 ? 'w' : 's';
        await page.keyboard.down(key);
        try {
          // Check the full route through the narrow section. A shoulder
          // collision that pushes the capsule sideways can hide at the exit.
          const drift = await page.evaluate(
            async ({ direction, x }) => {
              const game = (window as Host).__BTK__;
              if (!game) throw new Error('No player');
              let max = 0;
              const p = game.render.camera.position;
              while (direction === 1 ? p.z >= 3 : p.z <= 15) {
                await new Promise<number>((resolve) => requestAnimationFrame(resolve));
                max = Math.max(max, Math.abs(p.x - x));
              }
              return max;
            },
            { direction, x },
          );
          expect(drift).toBeLessThan(0.15);
        } finally {
          await page.keyboard.up(key);
        }
        await expect
          .poll(() =>
            page.evaluate(() => {
              const game = (window as Host).__BTK__;
              if (!game) return null;
              const { x, y, z } = game.render.camera.position;
              const ground = game.world.heightAt(x, z);
              return ground === null ? null : { x, eye: y - ground };
            }),
          )
          .toMatchObject({ x: expect.closeTo(x, 0), eye: expect.closeTo(1.62, 1) });
      }
    },
  );
}
