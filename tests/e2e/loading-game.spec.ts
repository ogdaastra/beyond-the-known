import { loadingGame } from '../enter-game';
import { expect, test } from './play';
import type { Host } from './field';

test.use({ leaps: true });

test('there is a game to play while another loads, and quitting is back at once', async ({
  page,
}) => {
  await page.setViewportSize({ width: 640, height: 360 });
  await page.goto('/?debug&title');
  await page.getByRole('button', { name: 'New game', exact: true }).click();
  const game = loadingGame(page);
  await expect(game.getByText('Hold Space')).toBeVisible();
  await expect(game.getByText('Loading a new game')).toBeVisible();
  const best = () => page.evaluate(() => Number(localStorage.getItem('beyond-the-known-leap')));
  await expect
    .poll(
      async () => {
        await page.keyboard.up('Space');
        await page.waitForTimeout(400);
        await page.keyboard.down('Space');
        await page.waitForTimeout(400);
        return best();
      },
      { timeout: 60000 },
    )
    .toBeGreaterThan(2);
  // Whoever is playing is left to it, and no time goes by in there meanwhile.
  await expect(game.getByRole('button', { name: 'Your game is ready' })).toBeVisible({
    timeout: 60000,
  });
  const clock = () => page.evaluate(() => (window as Host).__BTK__?.clock.elapsed);
  const before = await clock();
  await page.waitForTimeout(1000);
  expect(await clock()).toBe(before);
  await page.keyboard.up('Space');
  await page.keyboard.press('Enter');
  await expect(page.locator('.cover')).toHaveCount(0);
  await page.getByRole('button', { name: 'Skip opening' }).click();
  await page.waitForFunction(() => !!document.pointerLockElement);
  await expect.poll(clock).toBeGreaterThan(before ?? 0);

  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Save and quit' }).click();
  await expect(page.getByRole('button', { name: 'Continue', exact: true })).toBeFocused();
  // Nothing of the game is left, and none of it has been loaded again.
  expect(await page.evaluate(() => (window as Host).__BTK__)).toBeUndefined();
});
