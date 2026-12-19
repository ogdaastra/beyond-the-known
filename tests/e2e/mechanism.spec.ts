import { expect, test } from '@playwright/test';
import type { GameServices } from '../../src/contracts';

type DebugWindow = Window & { __BTK__?: GameServices };

test('using a basin control restores its visible position after reload', async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 360 });
  await page.goto('/?debug');
  await expect(page.locator('.save-controls')).toContainText('Autosaves');
  const marker = () =>
    page.evaluate(
      () =>
        (window as DebugWindow).__BTK__?.render.scene
          .getObjectByName('basin-mechanism')
          ?.getObjectByName('basin_control_2')?.position.y,
    );
  const initial = await marker();
  expect(initial).toBeDefined();
  await page.evaluate(() => {
    (window as DebugWindow).__BTK__?.bus.emit('debug:teleport-requested', {
      position: [-26, 2, -54],
    });
  });
  await page.waitForFunction(() => {
    const game = (window as DebugWindow).__BTK__;
    if (!game) return false;
    const { x, y, z } = game.render.camera.position;
    const ground = game.world.heightAt(x, z);
    return x < -25 && ground !== null && Math.abs(y - ground - 1.62) < 0.04;
  });
  await page.locator('#game-canvas').click();
  await page.waitForFunction(() => document.pointerLockElement !== null);
  await page.evaluate(() => {
    document.dispatchEvent(new MouseEvent('mousemove', { movementY: 245 }));
  });
  await expect(page.locator('.interaction-prompt')).toHaveText('E · use');
  await page.keyboard.press('e');
  await expect(page.locator('.save-controls')).toContainText('Saved on this device');
  const changed = await marker();
  expect(changed).toBeDefined();
  expect(changed).not.toEqual(initial);
  await page.reload();
  await expect(page.locator('.save-controls')).toContainText('Local save restored');
  expect(await marker()).toEqual(changed);
});
