import { expect, test } from '@playwright/test';
import type { GameServices } from '../../src/contracts';
type Host = Window & { __BTK__?: GameServices };
for (const [depth, x, z, yaw, pitch] of [
  ['upper', -33, -6.7, 1.12, 0],
  ['lower', -33.58, -7.6, 1.094, -0.12],
] as const)
  test(
    'the ' + depth + ' swim clears the first rock pair and reaches the shelf',
    async ({ page }) => {
      test.slow();
      await page.setViewportSize({ width: 360, height: 203 });
      await page.goto('/?debug');
      await page.waitForFunction(() => Boolean((window as Host).__BTK__));
      await page.evaluate(
        ({ x, z, depth }) => {
          const game = (window as Host).__BTK__;
          game?.render.setQuality('low');
          game?.bus.emit('debug:teleport-requested', {
            position: [x, depth === 'upper' ? -3.7 : -4.225, z],
          });
        },
        { x, z, depth },
      );
      await page.waitForFunction(
        (x) => (window as Host).__BTK__?.render.camera.position.x === x,
        x,
      );
      await page.locator('#game-canvas').click();
      await page.waitForFunction(() => Boolean(document.pointerLockElement));
      await page.evaluate(
        async ({ yaw, pitch }) => {
          for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame);
          const camera = (window as Host).__BTK__?.render.camera;
          if (!camera) throw new Error('No camera');
          document.dispatchEvent(
            new MouseEvent('mousemove', {
              movementX: Math.round((camera.rotation.y - yaw) / 0.002),
              movementY: Math.round((camera.rotation.x - pitch) / 0.002),
            }),
          );
        },
        { yaw, pitch },
      );
      await expect
        .poll(() => page.evaluate(() => (window as Host).__BTK__?.render.camera.rotation.y))
        .toBeCloseTo(yaw, 2);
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
    },
  );
