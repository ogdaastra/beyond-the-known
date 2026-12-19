import { expect, test } from '@playwright/test';

test('copy a snapshot with renderer details and no page URL', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-write', 'clipboard-read']);
  await page.goto('/?debug&private=omit');
  await expect(page.locator('.hud-debug')).toContainText('fps');
  await page.getByRole('button', { name: 'Copy performance report' }).click();
  await expect(page.locator('.hud-debug')).toContainText('Copied');
  const text = await page.evaluate(() => navigator.clipboard.readText());
  expect(text).toMatch(/fps \d+ +frame .* ms +p95 .* ms\ncpu .* ms +draws \d+ +tris \d+/);
  expect(text).toMatch(/Drawing buffer \d+ × \d+\nGPU .+\nBrowser .+/);
  expect(text).not.toContain('private=omit');
});

test('blocked clipboard offers a stable selectable snapshot', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', { value: undefined });
  });
  await page.goto('/?debug');
  await expect(page.locator('.hud-debug')).toContainText('fps');
  await page.keyboard.press('Shift+F3');
  const text = page.getByRole('textbox', { name: 'Performance report' });
  await expect(text).toHaveValue(/GPU .*\nBrowser/);
  const captured = await text.inputValue();
  await expect
    .poll(() => page.locator('.hud-debug > div').innerText())
    .not.toBe(captured.split('\nDrawing buffer')[0]);
  await expect(text).toHaveValue(captured);
  await page.keyboard.press('F3');
  await expect(page.locator('.hud-debug')).toBeHidden();
});
