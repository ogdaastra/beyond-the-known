import { expect, test } from '@playwright/test';

test('lookdev loads only the review controls and exits to play', async ({ page }) => {
  const requests: string[] = [];
  page.on('request', (request) => requests.push(request.url()));
  await page.setViewportSize({ width: 900, height: 520 });
  await page.goto('/?lookdev&debug&orbit');
  const panel = page.getByRole('region', { name: 'Material and kit review' });
  await expect(panel).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('.hud-debug')).toContainText('fps');
  await expect(page.locator('.save-controls, .interaction-prompt, .pause-menu')).toHaveCount(0);
  expect(requests.filter((url) => /rapier|\/streamed\//.test(url))).toEqual([]);
  expect(await page.evaluate(() => indexedDB.databases())).toEqual([]);
  await panel.getByRole('button', { name: 'Materials' }).click();
  await expect(panel).toContainText('Dry stone');
  await panel.getByRole('button', { name: 'LOD 0' }).click();
  await expect(panel.getByRole('button', { name: 'LOD 1' })).toBeVisible();
  await panel.getByRole('link', { name: 'Exit' }).click();
  await expect(page.locator('.save-controls')).toHaveCount(1, { timeout: 30_000 });
  await expect(panel).toHaveCount(0);
});
