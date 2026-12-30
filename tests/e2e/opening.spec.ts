import { enterGame } from '../enter-game';
import type { GameServices } from '../../src/contracts';
import { expect, test } from './play';

type Host = Window & { __BTK__?: GameServices };

test('a new game wakes up in the craft, can be skipped, and is not seen twice', async ({
  page,
}) => {
  await page.setViewportSize({ width: 640, height: 360 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/?debug&title');
  await page.getByRole('button', { name: 'New game' }).click();
  const skip = page.locator('.first-skip');
  const pause = page.locator('.pause-menu');
  await expect(skip).toBeVisible({ timeout: 60000 });
  // The mouse looks about at once, without a click on the view that nobody would know of.
  await page.waitForFunction(() => !!document.pointerLockElement);
  const at = () =>
    page.evaluate(() => (window as Host).__BTK__?.render.camera.position.toArray() ?? [0, 0, 0]);
  expect((await at())[0]).toBeGreaterThan(25);
  await expect(page.locator('.first-controls')).toHaveCount(0);
  // Enter does it as well, and is how every other test gets past this.
  await page.keyboard.press('Escape');
  await pause.getByRole('button', { name: 'Skip opening' }).click();
  await expect(pause).toBeHidden();
  await expect(skip).toHaveCount(0);
  // Out on the landing, and now there is something to read.
  await expect.poll(async () => (await at())[0]).toBeLessThan(18);
  await expect(page.locator('.first-controls')).toBeVisible();

  await page.keyboard.press('Escape');
  await expect(pause.getByRole('button', { name: 'Unstuck' })).toBeVisible();
  await expect(pause.getByRole('button', { name: 'Skip opening' })).toBeHidden();
  await page.getByRole('button', { name: 'Keybinds', exact: true }).click();
  const recorder = page.getByRole('button', { name: 'Flight recorder' });
  await recorder.click();
  const pages = page.getByRole('dialog', { name: 'Flight recorder' });
  const step = pages.getByRole('button', { name: 'Next' });
  await expect(step).toBeFocused();
  await step.press('Enter');
  await expect(pages.locator('section p')).not.toBeEmpty();
  await expect(pages.locator('section > div > div')).toBeEmpty();
  await pages.getByText('Previous').click();
  await step.click();
  await step.click();
  await step.click();
  await pages.getByRole('button', { name: 'Done' }).click();
  await expect(recorder).toBeFocused();
  await page.reload();
  await enterGame(page, true);
  await page.waitForFunction(() => !!document.pointerLockElement, null, { timeout: 60000 });
  await expect(skip).toHaveCount(0);
  expect((await at())[0]).toBeLessThan(18);
});
