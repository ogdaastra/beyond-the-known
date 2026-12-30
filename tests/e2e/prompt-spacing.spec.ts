import { expect, test } from './play';
import type { EntityId, GameServices } from '../../src/contracts';

test('large captions leave the active prompt and scan area clear', async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 360 });
  await page.goto('/?debug');
  await expect(page.locator('.save-controls')).toContainText('Autosaves');
  // The rest of the game still loads after the save has been read.
  await page.waitForFunction(() => '__BTK__' in window);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByLabel('Text size').press('End');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await expect(page.locator('#ui-root')).toHaveCSS('--text-scale', '1.5');
  const focus = (active: boolean) =>
    page.evaluate((on) => {
      const game = (window as Window & { __BTK__?: GameServices }).__BTK__;
      if (!game) throw new Error('Missing game');
      game.clock.setPaused(true);
      game.bus.emit('interaction:focus-changed', {
        target: on ? ('test_target' as EntityId) : null,
        verb: on ? 'scan' : null,
      });
      if (on) {
        for (const text of [
          'A pulse sounds.',
          'Underwater · sounds soften.',
          'Catching breath · soft hum.',
        ]) {
          game.bus.emit('ui:notification', { kind: 'system', text });
        }
      }
      // Captions stay up for four wall seconds, so measure them before a slow frame uses that up.
      const box = (element: Element | null | undefined) => {
        if (!element) return null;
        const { x, y, width, height } = element.getBoundingClientRect();
        return { x, y, width, height };
      };
      return {
        box: box(document.querySelector('.hud-notifications')),
        last: box([...document.querySelectorAll('.hud-notification')].at(-1)),
      };
    }, active);
  const { box, last } = await focus(true);
  const prompt = page.locator('.interaction-prompt');
  await expect(prompt).toBeVisible();
  if (!box || !last) throw new Error('No captions');
  expect(box.y + box.height).toBeLessThan(0.42 * 360);
  expect(last.y).toBeGreaterThanOrEqual(0);
  expect(last.x).toBeGreaterThanOrEqual(0);
  expect(last.x + last.width).toBeLessThanOrEqual(640);
  await focus(false);
  await expect(prompt).toBeHidden();
});
