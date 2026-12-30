import { enter } from './field';
import { expect, test } from './play';
import type { GameServices } from '../../src/contracts';

test('basin wildlife stands on its rock and reacts to a nearby player', async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 360 });
  // Whoever is moved while the game still loads is put back at the start.
  await enter(page);
  await page.evaluate(() => {
    const game = (window as Window & { __BTK__?: GameServices }).__BTK__;
    game?.bus.emit('debug:teleport-requested', { position: [106.4, 1.6, -51.4] });
  });
  // A window this small shows only the newest three lines, and others arrive at the same moment.
  await expect(
    page.locator('.hud-notification').filter({ hasText: 'A shell rings on the rock.' }).first(),
  ).toBeAttached();
  await expect
    .poll(() =>
      page.evaluate(() => {
        const game = (window as Window & { __BTK__?: GameServices }).__BTK__;
        const herd = game?.render.scene.getObjectByName('land-ringer');
        return herd?.visible && 'count' in herd && herd.count;
      }),
    )
    .toBe(3);
});
