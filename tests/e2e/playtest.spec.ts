import { expect, test } from '@playwright/test';

test('play-test page works by keyboard without starting the game', async ({ page }) => {
  await page.goto('/playtest.html');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Play-test checklist');
  await expect(page.locator('canvas, script')).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Open game' })).toHaveAttribute('href', '/');
  await expect(page.getByRole('link', { name: 'Open test range' })).toHaveAttribute(
    'href',
    '/?debug&range',
  );
  await expect(page.getByRole('link', { name: 'Open material review' })).toHaveAttribute(
    'href',
    '/?lookdev',
  );
  const steps = page.getByRole('checkbox');
  for (const action of [
    /hold W and Space/i,
    /hold C to dive/i,
    /hold F and turn/i,
    /Interact and return.*press E.*Reload/i,
    /Shift\+F3/,
  ]) {
    await expect(page.getByRole('checkbox', { name: action })).toHaveCount(1);
  }
  await expect(steps).toHaveCount(11);
  for (const step of await steps.all()) {
    await expect(step).toHaveAccessibleName(/.+/);
    await step.press('Space');
    await expect(step).toBeChecked();
  }
  await page.getByRole('button', { name: 'Clear ticks' }).press('Enter');
  await expect(page.locator(':checked')).toHaveCount(0);
  await page.setViewportSize({ width: 360, height: 720 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
});

test('the facilitator sheet works offline without launching the game', async ({ page }) => {
  await page.goto('/blind-test.html');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Blind session');
  await expect(page.locator('script, canvas, form')).toHaveCount(0);
  const checks = page.getByRole('checkbox');
  await expect(checks).toHaveCount(5);
  for (const check of await checks.all()) {
    await expect(check).toHaveAccessibleName(/.+/);
    await check.press('Space');
    await expect(check).toBeChecked();
  }
});
