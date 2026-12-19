import { expect, test } from '@playwright/test';
import type { GameServices } from '../../src/contracts';

test('holding equipment produces repeat pulses in the default basin', async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 360 });
  await page.goto('/');
  await expect(page.locator('.save-controls')).toContainText('Autosaves');
  const pulses = page.locator('.hud-notification').filter({ hasText: 'A pulse sounds.' });
  await expect(pulses).toHaveCount(0);
  await page.keyboard.down('f');
  // On slow renderers the first caption can expire before the next
  // simulation pulse. Require two distinct visible captions in order.
  try {
    await expect(pulses.first()).toBeVisible({ timeout: 10_000 });
    const first = await pulses.first().elementHandle();
    await expect
      .poll(
        () =>
          pulses.evaluateAll(
            (items, prior) => items.some((item) => item !== prior && item.checkVisibility()),
            first,
          ),
        { timeout: 15_000 },
      )
      .toBe(true);
    await first.dispose();
  } finally {
    await page.keyboard.up('f');
  }
  await expect(pulses).toHaveCount(0, { timeout: 10_000 });
});

test('receiver plays a local directional cue at default spawn', async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 360 });
  await page.goto('/?debug');
  await expect(page.locator('.save-controls')).toContainText('Autosaves');
  await page.keyboard.press('z');
  await page.evaluate(() => {
    const game = (window as Window & { __BTK__?: GameServices }).__BTK__;
    if (!game) throw new Error('Missing game');
    const play = game.audio.play.bind(game.audio);
    game.audio.play = (cue, options) => {
      const sound = play(cue, options);
      if (cue === 'range_pulse' && options?.position && sound) {
        const { x, y, z } = game.render.camera.position;
        const [a, b, c] = options.position;
        document.body.dataset['pulseDistance'] = String(Math.hypot(x - a, y - b, z - c));
      }
      return sound;
    };
  });
  await page.keyboard.down('f');
  await expect
    .poll(() => page.evaluate(() => Number(document.body.dataset['pulseDistance'])))
    .toBeCloseTo(1, 2);
  await page.keyboard.up('f');
});
