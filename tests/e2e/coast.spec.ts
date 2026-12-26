import type { Page } from '@playwright/test';
import { expect, test } from './play';
import type { GameServices, Vec3 } from '../../src/contracts';

type SoundWindow = Window & {
  __BTK__?: GameServices;
  /** Every long recording that was begun, by the name of its file. Each plays several times at once. */
  begun?: { name: string; gain: GainNode }[];
};

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 480, height: 270 });
  await page.addInitScript(() => {
    const begun: SoundWindow['begun'] = [];
    (window as SoundWindow).begun = begun;
    const names = new WeakMap<object, string>();
    const next = new WeakMap<AudioNode, unknown>();
    /** Runs `then` with whatever a method of the browser was given and gave back. */
    const after = (
      owner: object,
      method: string,
      then: (self: unknown, given: unknown, back: unknown) => void,
    ) => {
      const real: unknown = Reflect.get(owner, method);
      if (typeof real !== 'function') throw new Error(`Missing ${method}`);
      Object.defineProperty(owner, method, {
        value(this: unknown, ...args: unknown[]) {
          const back: unknown = Reflect.apply(real, this, args);
          then(this, args[0], back);
          return back;
        },
      });
    };
    // The name goes from the file to its bytes, to the sound in them, and to whatever plays it.
    after(Response.prototype, 'arrayBuffer', (self, _, back) => {
      const name = /\/([a-z-]+-\d)[^/]*\.ogg$/.exec((self as Response).url)?.[1];
      if (name) void (back as Promise<ArrayBuffer>).then((bytes) => names.set(bytes, name));
    });
    after(BaseAudioContext.prototype, 'decodeAudioData', (_, given, back) => {
      const name = names.get(given as ArrayBuffer);
      if (name) void (back as Promise<AudioBuffer>).then((buffer) => names.set(buffer, name));
    });
    for (const owner of [AudioBufferSourceNode, GainNode, ChannelMergerNode])
      after(owner.prototype, 'connect', (self, given) => next.set(self as AudioNode, given));
    after(AudioBufferSourceNode.prototype, 'start', (self) => {
      const source = self as AudioBufferSourceNode;
      const name = source.buffer && names.get(source.buffer);
      // From its own share, through the channels of all of them, to what they have in common.
      const share = next.get(source);
      const all = share instanceof GainNode && next.get(share);
      const gain = all instanceof ChannelMergerNode && next.get(all);
      if (source.loop && name && gain instanceof GainNode) begun.push({ name, gain });
    });
  });
});

/** How loud a recording is now, or 0 if it is not playing. */
const level = (page: Page, name: string) => () =>
  page.evaluate(
    (name) =>
      Math.max(
        0,
        ...((window as SoundWindow).begun ?? [])
          .filter((one) => one.name === name)
          .map(({ gain }) => gain.gain.value),
      ),
    name,
  );
const move = (page: Page, position: Vec3) =>
  page.evaluate((p) => {
    const game = (window as SoundWindow).__BTK__;
    game?.render.setQuality('low');
    game?.bus.emit('debug:teleport-requested', { position: p });
  }, position);
const slow = { timeout: 60000 };

test('the coast fades from wind to surf to deep water and back, and fetches only what is heard', async ({
  page,
}) => {
  const files: string[] = [];
  page.on('request', (r) => {
    if (r.url().endsWith('.ogg')) files.push(r.url());
  });
  await page.goto('/?debug');
  await page.waitForFunction(() => Boolean((window as SoundWindow).__BTK__));
  expect(files).toHaveLength(0);
  await page.keyboard.press('z');
  const [wind, surf, deep] = ['wind-light-1', 'surf-1', 'sea-deep-1'].map((name) =>
    level(page, name),
  );
  if (!wind || !surf || !deep) throw new Error('Nothing to listen to');
  await expect.poll(wind, slow).toBeGreaterThan(0.09);
  expect(await surf()).toBe(0);
  expect(await deep()).toBe(0);
  await move(page, [-52, 1.2, 42]);
  await expect.poll(surf, slow).toBeGreaterThan(0.012);
  await move(page, [-52, -2.8, 6]);
  await expect.poll(deep, slow).toBeGreaterThan(0.03);
  await move(page, [16, 8, 80]);
  await expect.poll(deep, slow).toBeLessThan(0.002);
  await expect.poll(wind).toBeGreaterThan(0.09);
  const fetched = (name: string) => files.filter((url) => url.includes(`/${name}`)).length;
  expect(fetched('sea-reef-1')).toBe(1);
  expect(fetched('sea-ice-1') + fetched('thunder-') + fetched('wind-dust-')).toBe(0);
});

test('missing surf leaves the wind and the deep water', async ({ page }) => {
  await page.route('**/surf-1*.ogg', (route) => route.fulfill({ status: 404 }));
  await page.goto('/?debug');
  await page.waitForFunction(() => Boolean((window as SoundWindow).__BTK__));
  await page.keyboard.press('z');
  await expect.poll(level(page, 'wind-light-1'), slow).toBeGreaterThan(0.05);
  await move(page, [-52, -2.8, 6]);
  await expect.poll(level(page, 'sea-deep-1'), slow).toBeGreaterThan(0.03);
  expect(await level(page, 'surf-1')()).toBe(0);
});

test('a return swim keeps the same recording loops across the region boundary', async ({
  page,
}) => {
  await page.goto('/?debug');
  await page.waitForFunction(() => !!(window as SoundWindow).__BTK__);
  await page.keyboard.press('z');
  await move(page, [-56, -5, -126]);
  await page.waitForFunction(
    () => (window as SoundWindow).__BTK__?.render.camera.position.x === -56,
  );
  const deep = () =>
    page.evaluate(
      () => (window as SoundWindow).begun?.filter(({ name }) => name === 'sea-deep-1').length,
    );
  // Along the coast, and under the sea of the region itself: two of them, and six copies of each.
  await expect.poll(deep, slow).toBe(12);
  for (const [key, region] of [
    ['w', 'submerged_ruins'],
    ['s', 'arrival_basin'],
  ] as const) {
    await page.keyboard.down(key);
    try {
      await page.waitForFunction(
        (region) => {
          const world = (window as SoundWindow).__BTK__?.world;
          const camera = (window as SoundWindow).__BTK__?.render.camera;
          return camera && world?.regionAt(camera.position.toArray()) === region;
        },
        region,
        { timeout: 60000 },
      );
    } finally {
      await page.keyboard.up(key);
    }
  }
  expect(await deep()).toBe(12);
});

test('the exposed path changes the wind and captions the return to the shore', async ({ page }) => {
  await page.goto('/?debug');
  await page.waitForFunction(() => !!(window as SoundWindow).__BTK__);
  await page.keyboard.press('z');
  const gale = level(page, 'wind-strong-1');
  await expect.poll(level(page, 'wind-light-1'), slow).toBeGreaterThan(0.05);
  expect(await gale()).toBeLessThan(0.05);
  await move(page, [30, 52, 338]);
  const hud = page.locator('.hud-notifications');
  await expect(hud).toContainText('Wind rises over the ridge.', slow);
  await expect.poll(gale, slow).toBeGreaterThan(0.1);
  await move(page, [-28, 1.2, 48]);
  await expect(hud).toContainText('Waves break nearby.', slow);
  await expect.poll(gale, slow).toBeLessThan(0.05);
});
