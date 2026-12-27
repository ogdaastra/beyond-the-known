import { expect, test } from './play';
import type { AudioCueId, GameServices } from '../../src/contracts';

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
