import { test, expect } from '@playwright/test';
import type { GameServices } from '../../src/contracts';
type Host = Window & { __BTK__?: GameServices };
test('swim into the deeper survey, check the last drop and return through the shared trench', async ({
  page,
}) => {
  test.setTimeout(360000);
  await page.setViewportSize({ width: 320, height: 180 });
  await page.goto('/?debug');
  await page.waitForFunction(() => Boolean((window as Host).__BTK__));
  await page.evaluate(() => {
    const game = (window as Host).__BTK__;
    game?.render.setQuality('low');
    game?.bus.emit('debug:teleport-requested', { position: [-32, -39, -249] });
  });
  await page.waitForFunction(
    () => ((window as Host).__BTK__?.render.camera.position.z ?? 0) < -248,
  );
  for (const [key, id] of [
    ['w', 'drowned_expanse'],
    ['s', 'submerged_ruins'],
  ] as const) {
    await page.keyboard.down(key);
    try {
      await page.waitForFunction(
        (key) => {
          const p = (window as Host).__BTK__?.render.camera.position;
          return p && (key === 'w' ? p.z < -266 : p.z > -251);
        },
        key,
        { timeout: 120000 },
      );
    } finally {
      await page.keyboard.up(key);
    }
    const status = await page.evaluate(() => {
      const game = (window as Host).__BTK__;
      if (!game) throw new Error('No game');
      const { x, y, z } = game.render.camera.position;
      return {
        region: game.world.regionAt([x, y, z]),
        wet: game.world.sampleWater([x, y, z]).submerged,
        y,
        deep: game.world.sampleWater([-32, -300, -360]).submerged,
        floor: game.physics.raycast([-32, -300, -360], [0, -1, 0], 40, ['terrain', 'static'])
          ?.distance,
        open: !game.physics.raycast([-32, -300, -360], [0, 1, 0], 310, ['terrain', 'static']),
      };
    });
    expect(status.region).toBe(id);
    expect(status.wet).toBe(true);
    expect(status.y).toBeLessThan(-35);
    expect(status.deep).toBe(true);
    expect(status.floor).toBeCloseTo(17, 1);
    expect(status.open).toBe(true);
  }
});
