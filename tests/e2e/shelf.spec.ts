import { openCrossing } from './crossing-input';
import { expect, test } from '@playwright/test';
import type { GameServices } from '../../src/contracts';

type Host = Window & { __BTK__?: GameServices };

test('swim across the streamed region boundary, restore and swim back', async ({ page }) => {
  test.slow();
  await page.setViewportSize({ width: 320, height: 180 });
  await page.goto('/?debug');
  await page.waitForFunction(() => !!(window as Host).__BTK__);
  await page.evaluate(() => (window as Host).__BTK__?.render.setQuality('low'));
  await page.evaluate(() => {
    (window as Host).__BTK__?.bus.emit('debug:teleport-requested', { position: [-60, -1.4, -125] });
  });
  await page.waitForFunction(() => {
    const game = (window as Host).__BTK__;
    return game && game.render.camera.position.x === -60 && game.world.heightAt(0, -176) === -12;
  });
  // The same water surface and current must remain active all the way onto
  // the next shelf, including on both sides of the shared terrain face.
  const continuous = await page.evaluate(() => {
    const game = (window as Host).__BTK__;
    if (!game) throw new Error('Missing game');
    for (let z = -74; z >= -176; z--) {
      const x = z >= -128 ? -60 : (-60 * (z + 176)) / 48;
      const water = game.world.sampleWater([x, -5, z]);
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
  await page.keyboard.down('w');
  try {
    await page.waitForFunction(
      () => ((window as Host).__BTK__?.render.camera.position.z ?? 0) < -126.4,
    );
    await page.evaluate(async () => {
      for (let i = 0; i < 12; i++) await new Promise(requestAnimationFrame);
    });
    expect(
      await page.evaluate(() => (window as Host).__BTK__?.render.camera.position.z),
    ).toBeGreaterThan(-127);
  } finally {
    await page.keyboard.up('w');
  }
  await openCrossing(page);
  await swim('w');
  await page.keyboard.press('Escape');
  await page.locator('.save-controls summary').click();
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
