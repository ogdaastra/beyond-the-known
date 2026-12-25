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
    // Tools, homes and things on the sea bed are recorded too. Count the dive's own.
    const files = new WeakSet<ArrayBuffer>();
    const recordings = new WeakSet<AudioBuffer>();
    const fetch = window.fetch.bind(window);
    window.fetch = async (...args) => {
      const response = await fetch(...args);
      if (/\/dive-[^/]*\.ogg$/.test(response.url)) {
        const data = await response.arrayBuffer();
        files.add(data);
        response.arrayBuffer = () => Promise.resolve(data);
      }
      return response;
    };
    window.AudioContext = class extends AudioContext {
      override async decodeAudioData(data: ArrayBuffer) {
        const own = files.has(data);
        const buffer = await super.decodeAudioData(data);
        if (own) {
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
