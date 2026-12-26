import { expect, test } from './play';
import type { GameServices } from '../../src/contracts';

test('basin wildlife uses the shared model and reacts to a nearby player', async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 360 });
  await page.goto('/?debug');
  await expect(page.locator('.save-controls')).toContainText('Autosaves');
  await page.evaluate(() => {
    const game = (window as Window & { __BTK__?: GameServices }).__BTK__;
    game?.bus.emit('debug:teleport-requested', { position: [106.4, 1.6, -51.4] });
  });
  // A window this small shows only the newest three lines, and others arrive at the same moment.
  await expect(
    page.locator('.hud-notification').filter({ hasText: 'A pulse sounds.' }).first(),
  ).toBeAttached();
  await expect
    .poll(() =>
      page.evaluate(() => {
        const game = (window as Window & { __BTK__?: GameServices }).__BTK__;
        const animal = game?.render.scene.getObjectByName('basin_wildlife_2');
        return (
          animal?.visible &&
          animal
            .getObjectsByProperty('name', 'wildlife-model')
            .map((o) => o.visible)
            .sort()
        );
      }),
    )
    .toEqual([false, true]);
});
