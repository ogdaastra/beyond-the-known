import { expect, test } from '@playwright/test';
import type { GameServices } from '../../src/contracts';

type Host = Window & { __BTK__?: GameServices };

test('a focused receiver hold records once in the default journal', async ({ page }) => {
  test.slow();
  await page.setViewportSize({ width: 640, height: 360 });
  await page.goto('/?debug');
  await page.waitForFunction(() => Boolean((window as Host).__BTK__));
  await expect(page.locator('.save-controls')).toContainText('Autosaves');
  const count = () =>
    page.evaluate(() => (window as Host).__BTK__?.discovery.recordedDiscoveries().length);
  // Start on the loaded ground. Falling from a nominal height can take
  // several wall seconds on software WebGL before the site enters focus.
  await page.waitForFunction(
    () => typeof (window as Host).__BTK__?.world.heightAt(0, 15) === 'number',
  );
  await page.evaluate(() => {
    const game = (window as Host).__BTK__;
    const floor = game?.world.heightAt(0, 15);
    if (!game || typeof floor !== 'number') throw new Error('No ground');
    game.bus.emit('debug:teleport-requested', { position: [0, floor, 15] });
  });
  await page.waitForFunction(
    () => Math.abs(((window as Host).__BTK__?.render.camera.position.z ?? 0) - 15) < 0.05,
  );
  await expect(page.locator('.interaction-prompt')).toHaveText('E · listen');
  expect(await count()).toBe(0);
  await page.keyboard.down('f');
  await expect.poll(count, { timeout: 15000 }).toBe(1);
  await expect(page.locator('.save-controls')).toContainText('Saved on this device');
  await page.keyboard.up('f');
  await page.keyboard.press('e');
  await expect(page.locator('.hud-notifications')).toContainText('Already in journal');
  expect(await count()).toBe(1);
});
