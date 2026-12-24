import { expect, test } from './play';
import type { GameServices } from '../../src/contracts';

type Host = Window & { __BTK__?: GameServices };

test('swim across the streamed region boundary, restore and swim back', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 180 });
  await page.goto('/?debug');
  await page.waitForFunction(() => !!(window as Host).__BTK__);
  await page.evaluate(() => (window as Host).__BTK__?.render.setQuality('low'));
  await page.evaluate(() => {
    (window as Host).__BTK__?.bus.emit('debug:teleport-requested', { position: [-60, -1.4, -125] });
  });
  await page.waitForFunction(() => {
    const game = (window as Host).__BTK__;
    return game && game.render.camera.position.x === -60 && game.world.heightAt(0, -176) !== null;
  });
  // The same water surface and current must remain active all the way onto the next shelf.
  const continuous = await page.evaluate(() => {
    const game = (window as Host).__BTK__;
    if (!game) throw new Error('Missing game');
    for (let z = -74; z >= -176; z--) {
      const water = game.world.sampleWater([-60, -5, z]);
      if (!water.submerged || water.surfaceY !== 0 || water.current?.[2] !== -0.16) return false;
    }
    return true;
  });
  expect(continuous).toBe(true);
  const swim = async (key: 'w' | 's') => {
    await page.keyboard.down(key);
    try {
      await page.waitForFunction((forward) => {
        const game = (window as Host).__BTK__;
        if (!game) return false;
        const { x, y, z } = game.render.camera.position;
        return (
          (forward ? z < -132 : z > -124) &&
          game.world.regionAt([x, y, z]) === (forward ? 'submerged_ruins' : 'arrival_basin') &&
          game.world.sampleWater([x, -1, z]).submerged
        );
      }, key === 'w');
    } finally {
      await page.keyboard.up(key);
    }
  };
  await swim('w');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Saves', exact: true }).click();
  await page.getByText('Save now').click();
  await expect(page.locator('.save-controls')).toContainText('Saved on this device');
  await page.reload();
  await page.waitForFunction(() => Boolean((window as Host).__BTK__));
  await page.evaluate(() => (window as Host).__BTK__?.render.setQuality('low'));
  await expect(page.locator('.save-controls')).toContainText('Local save restored', {
    timeout: 90000,
  });
  await page.waitForFunction(() => {
    const game = (window as Host).__BTK__;
    if (!game) return false;
    const { x, y, z } = game.render.camera.position;
    return (
      game.world.regionAt([x, y, z]) === 'submerged_ruins' && game.world.heightAt(x, z) !== null
    );
  });
  await swim('s');
});
