import { expect, test } from './play';
import type { GameServices } from '../../src/contracts';
type Host = Window & { __BTK__?: GameServices };
test('walk onto the eastern crossing and return to the basin without a load screen', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 180 });
  await page.goto('/?debug');
  await page.waitForFunction(
    () => typeof (window as Host).__BTK__?.world.heightAt(120, 24) === 'number',
  );
  await page.evaluate(() => {
    const game = (window as Host).__BTK__;
    const y = game?.world.heightAt(120, 24);
    if (!game || typeof y !== 'number') throw new Error('Missing crossing');
    game.render.setQuality('low');
    game.bus.emit('debug:teleport-requested', { position: [120, y, 24] });
  });
  await page.waitForFunction(
    () => Math.abs(((window as Host).__BTK__?.render.camera.position.x ?? 0) - 120) < 0.2,
  );
  for (const [key, region] of [
    ['d', 'silent_city'],
    ['a', 'arrival_basin'],
  ] as const) {
    await page.keyboard.down('Shift');
    await page.keyboard.down(key);
    try {
      await page.waitForFunction(
        (key) => {
          const p = (window as Host).__BTK__?.render.camera.position;
          return p && (key === 'd' ? p.x > 172 : p.x < 121);
        },
        key,
        { timeout: 120000 },
      );
    } finally {
      await page.keyboard.up(key);
      await page.keyboard.up('Shift');
    }
    const status = await page.evaluate(() => {
      const game = (window as Host).__BTK__;
      if (!game) throw new Error('Missing game');
      const { x, y, z } = game.render.camera.position;
      // The deck of the bridge on the far side, and bare ground on this one.
      const floor = game.physics.raycast([x, y, z], [0, -1, 0], 5, ['static', 'terrain']);
      return {
        id: game.world.regionAt([x, y, z]),
        eye: floor?.distance,
        z,
        // The top of the headland on the far side.
        crest: game.world.heightAt(352, 36),
        pool: game.world.sampleWater([152, -1, 88]).submerged,
      };
    });
    expect(status.id).toBe(region);
    expect(status.crest).toBeGreaterThan(100);
    expect(status.pool).toBe(true);
    // The wind on the crossing carries a walker over to its wall, which lets them slide along.
    expect(Math.abs(status.z - 24)).toBeLessThan(3.1);
    expect(status.eye).toBeCloseTo(1.62, 1);
  }
});
