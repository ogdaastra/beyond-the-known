import { expect, test } from '@playwright/test';
import { enterGame } from '../enter-game';

test('the title offers a protected restart and a playable checkpoint', async ({ page }) => {
  test.slow();
  await page.setViewportSize({ width: 640, height: 360 });
  await page.goto('/');
  const start = page.getByRole('button', { name: 'New game', exact: true });
  const resume = page.getByRole('button', { name: 'Continue', exact: true });
  await expect(start).toBeFocused({ timeout: 20000 });
  await expect(resume).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(start).toBeFocused();
  await enterGame(page);
  await page.getByRole('button', { name: 'Dismiss control hints' }).click();
  await expect(page.locator('.save-controls')).toContainText('Saved on this device');
  await page.reload();
  await expect(resume).toBeFocused({ timeout: 20000 });
  await start.click();
  await expect(page.getByRole('button', { name: 'Cancel' })).toBeFocused();
  await page.keyboard.press('Escape');
  await enterGame(page, true);
  await expect(page.locator('.save-controls')).toContainText('Local save restored');
  await page.reload();
  await start.click();
  await page.getByRole('button', { name: 'Replace save' }).click();
  await expect(page.locator('.pause-open')).toBeVisible();
  await expect(page.locator('.control-hints')).toBeHidden();
});
