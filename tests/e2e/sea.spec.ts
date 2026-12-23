import { expect, test } from './play';
import type { GameServices } from '../../src/contracts';

type Host = Window & { __BTK__?: GameServices };

test('the default sea connects the inlet to diveable shelves and open water', async ({ page }) => {
  await page.setViewportSize({ width: 480, height: 270 });
  await page.goto('/?debug');
  await page.waitForFunction(() => {
    const game = (window as Host).__BTK__;
    return (
      !!game &&
      game.world.heightAt(-46, -46) !== null &&
      !!game.render.scene.getObjectByName('water-surfaces')?.children.length
    );
  });
  // One sheet of water from the beach out to the deep, getting deeper all the way.
  const beds = await page.evaluate(() => {
    const game = (window as Host).__BTK__;
    if (!game) throw new Error('Missing game');
    const { world, bus } = game;
    for (let z = 20; z >= -130; z -= 2)
      if (!world.sampleWater([-46, -0.6, z]).submerged)
        throw new Error('Dry crossing at ' + String(z));
    bus.emit('debug:teleport-requested', { position: [-46, -1.4, -14] });
    return [20, -14, -90].map((z) => world.heightAt(-46, z) ?? NaN);
  });
  expect(beds).toEqual([...beds].sort((a, b) => b - a));
  expect(beds[2]).toBeLessThan(-15);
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
