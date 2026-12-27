import { expect, test } from './play';
import type { GameServices } from '../../src/contracts';

type Host = Window & {
  __BTK__?: GameServices;
  /** What has been played, by the name of its recording. */
  clips?: string[];
  notices?: string[];
  decoded?: string[];
  holding?: boolean;
};

test('the default swim plays a plunge, a held breath, a splash and one recovery breath', async ({
  page,
}) => {
  await page.setViewportSize({ width: 480, height: 270 });
  await page.addInitScript(() => {
    const host = window as Host;
    host.clips = [];
    host.decoded = [];
    // Things on the sea bed near here sound now and then too. Keep the names, to tell them apart.
    const files = new WeakMap<ArrayBuffer, string>();
    const names = new WeakMap<AudioBuffer, string>();
    const fetch = window.fetch.bind(window);
    window.fetch = async (...args) => {
      const response = await fetch(...args);
      const name = /([a-z-]+)-\d+[^/]*\.ogg$/.exec(response.url)?.[1];
      if (name) {
        const data = await response.arrayBuffer();
        files.set(data, name);
        response.arrayBuffer = () => Promise.resolve(data);
      }
      return response;
    };
    // Whatever decodes them, which need not be what plays them.
    const { prototype } = BaseAudioContext;
    const decode: (this: BaseAudioContext, data: ArrayBuffer) => Promise<AudioBuffer> = Reflect.get(
      prototype,
      'decodeAudioData',
    );
    prototype.decodeAudioData = async function (data: ArrayBuffer) {
      const name = files.get(data) ?? '';
      const buffer = await decode.call(this, data);
      names.set(buffer, name);
      host.decoded?.push(name);
      return buffer;
    };
    window.AudioContext = class extends AudioContext {
      override createBufferSource() {
        const source = super.createBufferSource();
        const start = source.start.bind(source);
        source.start = (...args) => {
          const name = source.buffer && names.get(source.buffer);
          if (name) host.clips?.push(name);
          start(...args);
        };
        return source;
      }
    };
  });
  await page.goto('/?debug');
  await page.waitForFunction(() => Boolean((window as Host).__BTK__));
  expect(await page.evaluate(() => (window as Host).decoded)).toEqual([]);
  await page.keyboard.press('z');
  await page.waitForFunction(() => {
    const count = (name: string) => (window as Host).decoded?.filter((it) => it === name).length;
    return count('plunge') === 3 && count('surface') === 3 && count('gasp') === 2;
  });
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
  const clips = () =>
    page.evaluate(() =>
      (window as Host).clips?.filter((name) => /^(plunge|surface|gasp)$/.test(name)).sort(),
    );
  await expect.poll(clips).toEqual(['plunge']);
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
  await expect.poll(clips).toEqual(['gasp', 'plunge', 'surface']);
  await expect
    .poll(() => page.evaluate(() => (window as Host).notices?.join('\n')))
    .toContain('Catching breath · inhale.');
  await expect(gauge).toBeHidden({ timeout: 60000 });
  // While they hold their breath nothing leaves the mask. Letting go of it brings the bubbles back.
  await page.evaluate(() => {
    const host = window as Host;
    host.__BTK__?.bus.on('player:breath-held', ({ held }) => {
      if (held && host.clips) host.clips.length = 0;
      host.holding = held;
    });
  });
  await page.waitForFunction(() => {
    const count = (name: string) => (window as Host).decoded?.filter((it) => it === name).length;
    return count('heart') === 8 && count('hold-out') === 3;
  });
  await page.evaluate(() => {
    (window as Host).__BTK__?.bus.emit('debug:teleport-requested', { position: [-46, -3, -14] });
  });
  await expect(gauge).toBeVisible();
  await page.keyboard.down('x');
  await page.waitForFunction(() => {
    const { holding, clips } = window as Host;
    return holding === true && (clips?.filter((name) => name === 'heart').length ?? 0) > 1;
  });
  const silent = await page.evaluate(() => (window as Host).clips ?? []);
  expect(silent.filter((name) => /^(bubbles|draw)/.test(name))).toEqual([]);
  await page.keyboard.up('x');
  await page.waitForFunction(() =>
    ['hold-out', 'bubbles'].every((name) => (window as Host).clips?.includes(name)),
  );
  // A whistle takes that mouth, too, and is heard through the mask if they have it on.
  await page.waitForFunction(() =>
    (window as Host).decoded?.some((name) => name.startsWith('whistle-falling')),
  );
  await page.keyboard.down('t');
  await page.waitForFunction(() =>
    (window as Host).clips?.some((name) => name.startsWith('whistle-falling')),
  );
  await page.keyboard.up('t');
});

test('a splash that cannot be had is silent, and still has its words', async ({ page }) => {
  await page.setViewportSize({ width: 480, height: 270 });
  await page.route('**/plunge-*.ogg', (route) => route.fulfill({ status: 404 }));
  await page.goto('/?debug');
  await page.waitForFunction(() => Boolean((window as Host).__BTK__));
  const failed = page.waitForResponse((r) => r.url().includes('/plunge-') && r.status() === 404);
  await page.keyboard.press('z');
  await failed;
  await page.evaluate(() => {
    (window as Host).__BTK__?.bus.emit('debug:teleport-requested', { position: [-46, -3, -14] });
  });
  await expect(page.locator('.hud-notifications')).toContainText('Underwater · bubbles.');
});
