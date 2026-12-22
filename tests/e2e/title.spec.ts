import { expect, test } from '@playwright/test';
import { enableOverlay, enterGame } from '../enter-game';

test('the title offers a protected restart and a playable checkpoint', async ({ page }) => {
  test.slow();
  await page.setViewportSize({ width: 640, height: 360 });
  await page.goto('/');
  const start = page.getByRole('button', { name: 'New game', exact: true });
  const resume = page.getByRole('button', { name: 'Continue', exact: true });
  await expect(start).toBeFocused({ timeout: 20000 });
  await expect(resume).toHaveCount(0);
  const landscape = page.locator('.title-landscape');
  await expect(landscape).toBeVisible();
  await landscape.evaluate(async (image: HTMLImageElement) => image.decode());
  expect(await landscape.boundingBox()).toMatchObject({ x: 0, y: 0, width: 640, height: 360 });
  await page.keyboard.press('Escape');
  await expect(start).toBeFocused();
  await enterGame(page);
  await expect(landscape).toHaveCount(0);
  await expect(page.locator('.control-hints')).toBeHidden();
  await expect(page.locator('.route-goal')).toBeHidden();
  await enableOverlay(page, 'Control hints');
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
  await page.getByRole('button', { name: 'Skip opening' }).click();
  await expect(page.locator('.pause-open')).toBeVisible();
  await expect(page.locator('.control-hints')).toBeHidden();
});

test('save slots keep copies independent, confirm deletion and remember the current slot', async ({
  page,
}) => {
  test.slow();
  await page.setViewportSize({ width: 800, height: 600 });
  await page.goto('/');
  await enterGame(page);
  await page.reload();
  const click = (name: string) => page.getByRole('button', { name, exact: true }).click();
  await click('Manage saves');
  const slot = (number: number) =>
    page.getByRole('region', { name: new RegExp('^Slot ' + String(number)) });
  await slot(1).getByText('Rename').click();
  await page.getByLabel('Slot name').fill('First walk');
  await click('Save name');
  await expect(slot(1)).toContainText('First walk');
  await slot(1).getByText('Copy').click();
  await click('Copy to Slot 2');
  await expect(slot(2)).not.toContainText('Empty');
  await slot(2).getByText('Use slot').click();
  await expect(page.locator('.title-screen')).toContainText('Slot 2');
  await enterGame(page, true);
  await expect(page.locator('.save-controls')).toContainText('Local save restored');
  await page.reload();
  await expect(page.locator('.title-screen')).toContainText('Slot 2');
  await click('Manage saves');
  await slot(2).getByText('Delete').click();
  await expect(page.getByRole('button', { name: 'Cancel' })).toBeFocused();
  await page.keyboard.press('Escape');
  await slot(2).getByText('Delete').click();
  await click('Delete permanently');
  await expect(slot(2)).toContainText('Empty');
  await slot(1).getByText('Use slot').click();
  await expect(page.locator('.title-screen')).toContainText('First walk');
  await enterGame(page, true);
  await expect(page.locator('.save-controls')).toContainText('Local save restored');
});
