import { enterGame } from '../enter-game';
import { expect, test } from './play';

test('new game stages an opening without captions, replay returns to pause, continue skips it', async ({
  page,
}) => {
  await page.setViewportSize({ width: 640, height: 360 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await page.getByRole('button', { name: 'New game' }).click();
  const opening = page.getByRole('dialog', { name: 'Opening' });
  const step = opening.getByRole('button', { name: 'Next' });
  await expect(step).toBeFocused({ timeout: 60000 });
  await step.press('Enter');
  await expect(opening.locator('section p')).not.toBeEmpty();
  await expect(opening.locator('section > div > div')).toBeEmpty();
  await opening.getByText('Previous').click();
  await expect(step).toBeFocused();
  await step.click();
  await step.click();
  await step.click();
  await opening.getByRole('button', { name: 'Explore' }).click();
  // The mouse looks about at once, without a click on the view that nobody would know of.
  await page.waitForFunction(() => !!document.pointerLockElement);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Keybinds', exact: true }).click();
  const replay = page.getByRole('button', { name: 'Replay opening' });
  await replay.click();
  await page.keyboard.press('Escape');
  await expect(replay).toBeFocused();
  await page.reload();
  await enterGame(page, true);
  await page.waitForFunction(() => !!document.pointerLockElement, null, { timeout: 60000 });
  await expect(opening).toHaveCount(0);
});
