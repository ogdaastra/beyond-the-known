import { expect, test } from '@playwright/test';
import type { GameServices } from '../../src/contracts';

type Host = Window & { __BTK__?: GameServices };

test('a focused receiver hold records once in the default journal', async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 360 });
  await page.goto('/?debug');
  await expect(page.locator('.save-controls')).toContainText('Autosaves');
  const count = () =>
    page.evaluate(() => (window as Host).__BTK__?.discovery.recordedDiscoveries().length);
  await page.evaluate(() =>
    (window as Host).__BTK__?.bus.emit('debug:teleport-requested', { position: [0, 5, 15] }),
  );
  await expect(page.locator('.interaction-prompt')).toHaveText('E · listen');
  expect(await count()).toBe(0);
  await page.keyboard.down('f');
  await expect.poll(count).toBe(1);
  await expect(page.locator('.save-controls')).toContainText('Saved on this device');
  await page.keyboard.up('f');
  await page.keyboard.press('e');
  await expect(page.locator('.hud-notifications')).toContainText('Already in journal');
  expect(await count()).toBe(1);
});
