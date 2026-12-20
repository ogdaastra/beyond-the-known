import { expect, test } from '@playwright/test';
import type { GameServices } from '../../src/contracts';

type Host = Window & { __BTK__?: GameServices };

test('the default sea connects the inlet to diveable shelves and open water', async ({ page }) => {
  test.slow();
  await page.setViewportSize({ width: 480, height: 270 });
  await page.goto('/?debug');
  // The survey straddles two independently streamed tiles.
  await page.waitForFunction(() => {
    const game = (window as Host).__BTK__;
    if (!game) return false;
    const { world, render } = game;
    return (
      world.heightAt(-68, -44) !== null &&
      world.heightAt(-60, 56) !== null &&
      render.scene.getObjectByName('water-surfaces')?.children.length === 2
    );
  });
  const survey = await page.evaluate(() => {
    const game = (window as Host).__BTK__;
    if (!game) throw new Error('Missing game');
    const { world, render, bus } = game;
    const visible = render.scene.getObjectByName('water-surfaces')?.children.length;
    for (let z = 56; z >= -74; z--) {
      if (!world.sampleWater([-60, -2, z]).submerged)
        throw new Error('Dry crossing at ' + String(z));
    }
    const shelf = world.heightAt(-46, -14);
    const deep = world.sampleWater([-76, -25, -32]).depth;
    const region = world.regionAt([-76, -25, -32]);
    bus.emit('debug:teleport-requested', { position: [-46, -1.4, -14] });
    return { visible, shelf, deep, region, floor: world.heightAt(-68, -44) };
  });
  expect(survey).toMatchObject({
    visible: 2,
    floor: -20,
    shelf: -10,
    deep: 25,
    region: 'arrival_basin',
  });
  await page.waitForFunction(() => {
    const p = (window as Host).__BTK__?.render.camera.position;
    return p && Math.hypot(p.x + 46, p.z + 14) < 0.1;
  });
  // Drive the real player from the waterline, including the current and the return.
  for (const [key, down] of [
    ['c', true],
    ['Space', false],
  ] as const) {
    await page.keyboard.down(key);
    try {
      await page.waitForFunction((diving) => {
        const p = (window as Host).__BTK__?.render.camera.position;
        return p && (diving ? p.y < -6 : p.y > 0);
      }, down);
    } finally {
      await page.keyboard.up(key);
    }
  }
});
