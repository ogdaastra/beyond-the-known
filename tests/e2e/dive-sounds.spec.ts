import { expect, test } from './play';
import type { GameServices } from '../../src/contracts';

type Host = Window & {
  __BTK__?: GameServices;
  clips?: number[];
  notices?: string[];
  decoded?: number;
};

test('the default swim plays bubbles, a splash and one recovery breath', async ({ page }) => {
  await page.setViewportSize({ width: 480, height: 270 });
  await page.addInitScript(() => {
    const host = window as Host;
    host.clips = [];
    host.decoded = 0;
    // The coast, the sea bed and the music of the place sound here too, from recordings of their
    // own. Count those of the dive, by how many hundredths of a second they last.
    const dive = [104, 161, 165];
    const recordings = new WeakSet<AudioBuffer>();
    window.AudioContext = class extends AudioContext {
      override async decodeAudioData(data: ArrayBuffer) {
        const buffer = await super.decodeAudioData(data);
        if (dive.includes(Math.round(buffer.duration * 100))) {
          host.decoded = (host.decoded ?? 0) + 1;
          recordings.add(buffer);
        }
        return buffer;
      }
      override createBufferSource() {
        const source = super.createBufferSource();
        const start = source.start.bind(source);
        source.start = (...args) => {
          if (source.buffer && recordings.has(source.buffer) && !source.loop)
            host.clips?.push(Math.round(source.buffer.duration * 100));
          start(...args);
        };
        return source;
      }
    };
  });
  await page.goto('/?debug');
  await page.waitForFunction(() => Boolean((window as Host).__BTK__));
  expect(await page.evaluate(() => (window as Host).decoded)).toBe(0);
  await page.keyboard.press('z');
  await page.waitForFunction(() => (window as Host).decoded === 3);
  await page.evaluate(() => {
    (window as Host).__BTK__?.bus.emit('debug:teleport-requested', { position: [-46, -1.4, -14] });
  });
  await page.waitForFunction(() => (window as Host).__BTK__?.render.camera.position.x === -46);
  await page.keyboard.down('c');
  try {
    await page.waitForFunction(
      () => ((window as Host).__BTK__?.render.camera.position.y ?? 0) < -1.2,
    );
  } finally {
    await page.keyboard.up('c');
  }
  const gauge = page.locator('.dive-reserve');
  await expect(gauge).toContainText(/\d+ m/);
  await expect(gauge.getByRole('meter')).toHaveAccessibleName('Air remaining');
  await expect(gauge.getByRole('meter')).not.toHaveAttribute('aria-valuenow', '100');
  const clips = () => page.evaluate(() => (window as Host).clips);
  await expect.poll(clips).toEqual([161]);
  // Each notice stays up for four wall seconds, so keep them all from here.
  await page.locator('.hud-notifications').evaluate((feed) => {
    const seen: string[] = [];
    (window as Host).notices = seen;
    new MutationObserver(() => seen.push(feed.textContent)).observe(feed, {
      childList: true,
      characterData: true,
      subtree: true,
    });
  });
  await page.keyboard.down('Space');
  try {
    await page.waitForFunction(
      () => ((window as Host).__BTK__?.render.camera.position.y ?? 0) > 0.1,
    );
  } finally {
    await page.keyboard.up('Space');
  }
  // The fixed tick and interpolated eye can cross on different frames.
  await expect.poll(async () => (await clips())?.sort()).toEqual([104, 161, 165]);
  await expect
    .poll(() => page.evaluate(() => (window as Host).notices?.join('\n')))
    .toContain('Catching breath · inhale.');
  await expect(gauge).toBeHidden({ timeout: 60000 });
});

test('a missing entry clip retains its captioned tone', async ({ page }) => {
  await page.setViewportSize({ width: 480, height: 270 });
  await page.route('**/dive-bubbles-*.ogg', (route) => route.fulfill({ status: 404 }));
  await page.goto('/?debug');
  await page.waitForFunction(() => Boolean((window as Host).__BTK__));
  const failed = page.waitForResponse(
    (r) => r.url().includes('/dive-bubbles-') && r.status() === 404,
  );
  await page.keyboard.press('z');
  await failed;
  await page.evaluate(() => {
    (window as Host).__BTK__?.bus.emit('debug:teleport-requested', { position: [-46, -3, -14] });
  });
  await expect(page.locator('.hud-notifications')).toContainText('Underwater · sounds soften.');
});
