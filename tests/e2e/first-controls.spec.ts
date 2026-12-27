import { enterGame } from '../enter-game';
import type { Host } from './field';
import { expect, test } from './play';

test('a new game shows the controls once, on land and in the sea, and never again', async ({
  page,
}) => {
  await page.goto('/?debug&title');
  await enterGame(page);
  const card = page.getByRole('complementary', { name: 'Controls', exact: true });
  const line = (words: string) => card.locator('dl > div').filter({ hasText: words });
  await expect(line('Move')).toHaveText('W A S DMove');
  await expect(line('Hold to scan')).toHaveText('QHold to scan');
  await expect(line('Look around')).toHaveText('MouseLook around');
  // A line goes dim once it has been tried.
  await expect(line('Move')).not.toHaveAttribute('data-tried');
  await page.keyboard.down('w');
  await expect(line('Move')).toHaveAttribute('data-tried', '');
  await page.keyboard.up('w');
  await expect(line('Hold to scan')).not.toHaveAttribute('data-tried');

  // What is needed in the sea takes the place of the rest, also after a break.
  await page.evaluate(() => {
    (window as Host).__BTK__?.bus.emit('player:medium-changed', { medium: 'water', depth: 2 });
  });
  await expect(line('Dive')).toHaveText('ControlDive');
  await expect(card).toHaveCount(1);
  await expect(line('Move')).toHaveCount(0);
  for (const key of ['Control', 'Space', 't', 'l']) {
    await page.keyboard.down(key);
    await page.waitForTimeout(150);
    await page.keyboard.up(key);
  }
  await expect(card).toHaveCount(0);

  await page.evaluate(async () => {
    const game = (window as Host).__BTK__;
    if (!game) throw new Error('No game');
    const saved = new Promise<void>((done) => {
      game.bus.on('save:completed', () => {
        done();
      });
    });
    game.bus.emit('save:requested', { reason: 'manual' });
    await saved;
  });
  await page.reload();
  await enterGame(page, true);
  await page.waitForTimeout(1500);
  await expect(card).toHaveCount(0);
});
