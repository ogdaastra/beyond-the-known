import { expect, test } from '@playwright/test';

test('new game stages an opening without captions, replay returns to pause, continue skips it', async ({
  page,
}) => {
  test.slow();
  await page.setViewportSize({ width: 640, height: 360 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await page.getByRole('button', { name: 'New game' }).click();
  const opening = page.getByRole('dialog', { name: 'Opening' });
  const step = opening.getByRole('button', { name: 'Next' });
  await expect(step).toBeFocused();
  await step.press('Enter');
  await expect(opening.locator('section p')).not.toBeEmpty();
  await expect(opening.locator('section > div > div')).toBeEmpty();
  await opening.getByText('Previous').click();
  await expect(step).toBeFocused();
  await step.click();
  await step.click();
  await step.click();
  await opening.getByRole('button', { name: 'Explore' }).click();
  await page.keyboard.press('Escape');
  const replay = page.getByRole('button', { name: 'Replay opening' });
  await replay.click();
  await page.keyboard.press('Escape');
  await expect(replay).toBeFocused();
  await page.reload();
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.locator('.pause-open')).toBeVisible({ timeout: 60000 });
  await expect(opening).toHaveCount(0);
});
