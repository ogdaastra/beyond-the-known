import { enableOverlay, enterGame } from '../enter-game';
import { expect, test } from '@playwright/test';
import type { AudioCueId, GameServices } from '../../src/contracts';

test('holding equipment produces repeat pulses in the default basin', async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 360 });
  await page.goto('/');
  await enterGame(page);
  await expect(page.locator('.save-controls')).toContainText('Autosaves');
  await enableOverlay(page, 'Captions and notices during play');
  await expect(page.locator('.save-controls')).toContainText('Saved on this device');
  const pulses = page.locator('.hud-notification').filter({ hasText: 'A pulse sounds.' });
  await expect(pulses).toHaveCount(0);
  await page.keyboard.down('f');
  // On slow renderers the first caption can expire before the next
  // simulation pulse. Accept a fresh row or an updated count.
  try {
    await expect(pulses.first()).toBeVisible({ timeout: 45000 });
    const first = await pulses.first().elementHandle();
    await expect
      .poll(
        () =>
          pulses.evaluateAll(
            (items, prior) =>
              items.some(
                (item) =>
                  item.checkVisibility() && (item !== prior || item.textContent.includes('×')),
              ),
            first,
          ),
        { timeout: 60000 },
      )
      .toBe(true);
    await first.dispose();
  } finally {
    await page.keyboard.up('f');
  }
  await expect(pulses).toHaveCount(0, { timeout: 45000 });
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

test('a burst keeps one counted caption, other notices and every cue', async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 360 });
  await page.goto('/?debug');
  await page.waitForFunction(() =>
    Boolean((window as Window & { __BTK__?: GameServices }).__BTK__),
  );
  const received = await page.evaluate(() => {
    const game = (window as Window & { __BTK__?: GameServices }).__BTK__;
    if (!game) throw new Error('Missing game');
    let arrivals = 0;
    const off = game.bus.on('ui:notification', ({ text }) => {
      if (text === 'A pulse sounds.') arrivals++;
    });
    const pulse = () => {
      game.bus.emit('audio:cue', { cue: 'range_pulse' as AudioCueId, position: null });
    };
    pulse();
    game.bus.emit('ui:notification', { kind: 'system', text: 'Other notice' });
    pulse();
    pulse();
    off();
    // Read at once: a notice stays up for four wall seconds, which one slow frame can use up.
    // Sounds near the start can add captions of their own.
    const rows = [...document.querySelectorAll('.hud-notification')]
      .map((row) => row.textContent)
      .filter((text) => text.startsWith('A pulse') || text === 'Other notice');
    return { arrivals, rows };
  });
  expect(received).toEqual({ arrivals: 3, rows: ['A pulse sounds. × 3', 'Other notice'] });
});
