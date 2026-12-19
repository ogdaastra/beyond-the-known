import { expect, test } from '@playwright/test';

test('holding equipment produces repeat pulses in the default basin', async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 360 });
  await page.goto('/');
  await expect(page.locator('.save-controls')).toContainText('Autosaves');
  const pulses = page.locator('.hud-notification').filter({ hasText: 'A pulse sounds.' });
  await expect(pulses).toHaveCount(0);
  await page.keyboard.down('f');
  await expect(pulses.nth(1)).toBeVisible();
  await page.keyboard.up('f');
  await expect(pulses).toHaveCount(0, { timeout: 10_000 });
});
