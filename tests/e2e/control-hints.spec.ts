import { expect, test } from '@playwright/test';

test('the default control hints follow settings, bindings and keyboard dismissal', async ({
  page,
}) => {
  test.slow();
  await page.setViewportSize({ width: 640, height: 360 });
  await page.goto('/');
  const hints = page.getByRole('complementary', { name: 'Control hints' });
  const dismiss = page.getByRole('button', { name: 'Dismiss control hints' });
  const save = page.locator('.save-controls');
  await expect(save).toContainText('Autosaves', { timeout: 20_000 });
  await expect(hints.getByRole('listitem')).toHaveText([
    'W A S D Move',
    'Q Hold to scan',
    'F Hold to listen',
    'Ctrl / C Dive',
    'Space Rise',
  ]);
  await dismiss.press('Enter');
  await expect(hints).toBeHidden();
  await expect(save).toContainText('Saved on this device');
  await page.reload();
  await expect(save).toContainText('Local save restored', { timeout: 20_000 });
  await expect(hints).toBeHidden();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  const option = page.getByRole('checkbox', { name: 'Control hints' });
  await expect(option).not.toBeChecked();
  await option.check();
  await page.getByLabel('Text size').press('End');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Key bindings', exact: true }).click();
  await page.getByRole('button', { name: 'Scan: KeyQ' }).click();
  await page.keyboard.press('KeyT');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await expect(hints).toContainText('T Hold to scan');
  await expect(dismiss).toBeInViewport();
  const bounds = await hints.boundingBox();
  const corner = await save.boundingBox();
  if (!bounds || !corner) throw new Error('Missing controls');
  expect(bounds.x + bounds.width).toBeLessThan(corner.x);
  expect(bounds.y + bounds.height).toBeLessThan(180);
  await page.locator('#game-canvas').click();
  await page.waitForFunction(() => !!document.pointerLockElement);
  await expect(hints).toBeHidden();
});
