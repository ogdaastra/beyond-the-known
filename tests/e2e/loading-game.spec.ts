import { enterGame, loadingGame } from '../enter-game';
import { expect, test } from './play';
import type { Host } from './field';

test('a save loads behind a game that ends when they like, and quitting is back at once', async ({
  page,
}) => {
  await page.setViewportSize({ width: 640, height: 360 });
  await page.goto('/?debug&title');
  await enterGame(page);
  await page.keyboard.press('Escape');
  const quit = page.getByRole('button', { name: 'Save and quit' });
  const resume = page.getByRole('button', { name: 'Continue', exact: true });
  await quit.click();
  await expect(resume).toBeFocused();
  // Nothing of the game is left, and none of it has been loaded again.
  expect(await page.evaluate(() => (window as Host).__BTK__)).toBeUndefined();

  await resume.click();
  const game = loadingGame(page);
  await expect(game.getByText('Hold Space')).toBeVisible();
  await expect(game.getByText('Loading your save')).toBeVisible();
  const best = () => page.evaluate(() => Number(localStorage.getItem('beyond-the-known-leap')));
  const ready = game.getByRole('button', { name: 'Your save is ready' });
  await expect
    .poll(
      async () => {
        await page.keyboard.down('Space');
        await page.waitForTimeout(400);
        await page.keyboard.up('Space');
        await page.waitForTimeout(400);
        return best();
      },
      { timeout: 60000 },
    )
    .toBeGreaterThan(2);
  await expect(ready).toBeVisible({ timeout: 60000 });
  // It waits for them, and no time goes by in there meanwhile.
  const clock = () => page.evaluate(() => (window as Host).__BTK__?.clock.elapsed);
  const before = await clock();
  await page.waitForTimeout(1000);
  expect(await clock()).toBe(before);
  await expect(ready).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page.locator('.cover')).toHaveCount(0);
  await page.waitForFunction(() => document.pointerLockElement?.id === 'game-canvas');
  await expect(page.locator('#game-canvas')).toBeFocused();
  await expect.poll(clock).toBeGreaterThan(before ?? 0);
});
