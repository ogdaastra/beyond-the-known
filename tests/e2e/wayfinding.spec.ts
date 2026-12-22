import { expect, test } from '@playwright/test';
import type { GameServices } from '../../src/contracts';
type Host = Window & { __BTK__?: GameServices };

test('follow the fins from the starting view to the open swim and lower approach', async ({
  page,
}) => {
  test.setTimeout(360000);
  await page.setViewportSize({ width: 360, height: 203 });
  await page.goto('/?debug');
  await page.waitForFunction(() => Boolean((window as Host).__BTK__));
  await page.evaluate(() => (window as Host).__BTK__?.render.setQuality('low'));
  for (const [key, x, y, z] of [
    ['0,0', 16, 8, 80],
    ['-1,-1', -60, -1.4, -76],
    ['0,-2', 0, -10, -184],
  ] as const) {
    await page.evaluate(
      (position: [number, number, number]) =>
        (window as Host).__BTK__?.bus.emit('debug:teleport-requested', { position }),
      [x, y, z] as [number, number, number],
    );
    await page.waitForFunction(
      ({ key, z }) => {
        const game = (window as Host).__BTK__;
        return (
          game &&
          Math.abs(game.render.camera.position.z - z) < 1 &&
          game.render.scene.getObjectByName('route-fins-' + key) !== undefined
        );
      },
      { key, z },
    );
    await page.evaluate(async (key) => {
      const mesh = (window as Host).__BTK__?.render.scene.getObjectByName('route-fins-' + key);
      if (!mesh) throw new Error('Missing route');
      const after = mesh.onAfterRender.bind(mesh);
      await new Promise<void>((resolve) => {
        mesh.onAfterRender = (...args) => {
          mesh.onAfterRender = after;
          after(...args);
          resolve();
        };
      });
    }, key);
    if (key === '-1,-1') {
      await page.keyboard.down('w');
      try {
        await page.waitForFunction(
          () => ((window as Host).__BTK__?.render.camera.position.z ?? 0) < -94,
          undefined,
          { timeout: 180000 },
        );
      } finally {
        await page.keyboard.up('w');
      }
      expect(
        await page.evaluate(() => (window as Host).__BTK__?.render.camera.position.x),
      ).toBeCloseTo(-60, 1);
    }
  }
});
