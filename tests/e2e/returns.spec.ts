import { openCrossing } from './crossing-input';
import { expect, test, type Page } from '@playwright/test';
import type { GameServices, Vec3 } from '../../src/contracts';
type Host = Window & { __BTK__?: GameServices };

async function place(page: Page, position: Vec3) {
  await page.setViewportSize({ width: 320, height: 180 });
  await page.goto('/?debug');
  await page.waitForFunction(() => Boolean((window as Host).__BTK__));
  await page.evaluate((position) => {
    const game = (window as Host).__BTK__;
    game?.render.setQuality('low');
    game?.bus.emit('debug:teleport-requested', { position });
  }, position);
  await page.waitForFunction(([x, , z]) => {
    const p = (window as Host).__BTK__?.render.camera.position;
    return p && Math.abs(p.x - x) < 0.25 && Math.abs(p.z - z) < 1;
  }, position);
}
async function swimBack(page: Page, goal: number) {
  await page.keyboard.down('s');
  try {
    await page.waitForFunction(
      (z) => ((window as Host).__BTK__?.render.camera.position.z ?? -Infinity) > z,
      goal,
      { timeout: 240000 },
    );
  } finally {
    await page.keyboard.up('s');
  }
  return page.evaluate(() => {
    const game = (window as Host).__BTK__;
    if (!game) throw new Error('Missing game');
    const { x, y, z } = game.render.camera.position;
    return {
      x,
      y,
      wet: game.world.sampleWater([x, y, z]).submerged,
      region: game.world.regionAt([x, y, z]),
      roof: game.physics.raycast([x, y, z], [0, 1, 0], 32, ['static'])?.distance,
    };
  });
}
for (const [side, x, y, z] of [
  ['west', -32, -12, -178],
  ['east', 24, -19, -198],
] as const) {
  test('reverse through the ' + side + ' passage against the current', async ({ page }) => {
    test.setTimeout(360000);
    await place(page, [x, y + 0.5, z - 12]);
    const middle = await swimBack(page, z - 6);
    const drawn = await page.evaluate(async (side) => {
      const sand = (window as Host).__BTK__?.render.scene.getObjectByName(
        'shelf-' + side + '-sand',
      );
      if (!sand) return false;
      const after = sand.onAfterRender.bind(sand);
      await new Promise<void>((resolve) => {
        sand.onAfterRender = () => {
          sand.onAfterRender = after;
          resolve();
        };
      });
      return true;
    }, side);
    expect(drawn).toBe(true);
    expect(middle.roof).toBeGreaterThan(1);
    const out = await swimBack(page, z + 1);
    expect(out.roof).toBeUndefined();
    expect(out.wet).toBe(true);
    expect(out.x).toBeCloseTo(x, 1);
    expect(out.y).toBeCloseTo(y + 0.5 + 1.62, 1);
  });
}
test('climb out from beneath the east roof using only the swim-up key', async ({ page }) => {
  test.setTimeout(360000);
  await place(page, [24, -18.5, -202]);
  await page.keyboard.down('Space');
  try {
    await page.waitForFunction(
      () => ((window as Host).__BTK__?.render.camera.position.y ?? -1) > 0,
      undefined,
      { timeout: 240000 },
    );
  } finally {
    await page.keyboard.up('Space');
  }
  const z = await page.evaluate(() => (window as Host).__BTK__?.render.camera.position.z);
  expect(z).toBeLessThan(-208);
});
test('swim back between the two banks of the upper shelf', async ({ page }) => {
  test.setTimeout(360000);
  await place(page, [0, -7.8, -179]);
  const out = await swimBack(page, -166);
  expect(out.wet).toBe(true);
  expect(out.x).toBeCloseTo(0, 1);
  expect(out.roof).toBeUndefined();
});
test('swim back through the outer gap and reach the basin', async ({ page }) => {
  test.setTimeout(360000);
  await place(page, [-60, -3, -132]);
  await openCrossing(page);
  const out = await swimBack(page, -104);
  expect(out.region).toBe('arrival_basin');
  expect(out.x).toBeCloseTo(-60, 1);
  expect(out.wet).toBe(true);
});
