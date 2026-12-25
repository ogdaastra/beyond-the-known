import { enterGame } from '../enter-game';
import { expect, test } from './play';
import type { GameServices, Vec3 } from '../../src/contracts';

type SoundWindow = Window & {
  __BTK__?: GameServices;
  /** The recordings that go round. The hum of a region is computed, at a rate of its own. */
  loops?: { source: AudioBufferSourceNode; gain: GainNode }[];
};

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 480, height: 270 });
  await page.addInitScript(() => {
    const loops: SoundWindow['loops'] = [];
    (window as SoundWindow).loops = loops;
    const connect: unknown = Object.getOwnPropertyDescriptor(AudioNode.prototype, 'connect')?.value;
    if (typeof connect !== 'function') throw new Error('Missing audio connection method');
    Object.defineProperty(AudioBufferSourceNode.prototype, 'connect', {
      value(this: AudioBufferSourceNode, ...args: unknown[]) {
        const [gain] = args;
        const recorded = this.buffer?.sampleRate === this.context.sampleRate;
        if (gain instanceof GainNode && this.loop && recorded) loops.push({ source: this, gain });
        const connected: unknown = Reflect.apply(connect, this, args);
        return connected;
      },
    });
  });
});

test('default coastal recordings fade from air to surf to deep water and back', async ({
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
  const levels = () =>
    page.evaluate(() => {
      const loops = (window as SoundWindow).loops ?? [];
      // The three clips have distinct durations. Observe their real Web Audio envelopes.
      return Object.fromEntries(
        loops.map(({ source, gain }) => [
          Math.round(source.buffer?.duration ?? 0),
          gain.gain.value,
        ]),
      );
    });
  const move = (position: Vec3) =>
    page.evaluate((p) => {
      (window as SoundWindow).__BTK__?.bus.emit('debug:teleport-requested', { position: p });
    }, position);
  await expect.poll(async () => (await levels())[14], { timeout: 60000 }).toBeGreaterThan(0.15);
  await expect.poll(levels).toMatchObject({ 13: 0, 19: 0 });
  await move([-52, 1.2, 42]);
  await expect.poll(async () => (await levels())[13], { timeout: 60000 }).toBeGreaterThan(0.03);
  await move([-52, -2.8, 6]);
  await expect.poll(async () => (await levels())[19], { timeout: 60000 }).toBeGreaterThan(0.1);
  await move([16, 8, 80]);
  await expect.poll(async () => (await levels())[19], { timeout: 60000 }).toBeLessThan(0.01);
  await expect.poll(async () => (await levels())[14]).toBeGreaterThan(0.15);
  expect(files.filter((url) => url.includes('/basin-'))).toHaveLength(3);
  expect(files.filter((url) => url.includes('/dive-'))).toHaveLength(3);
  expect(await page.evaluate(() => (window as SoundWindow).loops?.length)).toBe(3);
});

test('missing surf leaves both other loops running on the default page', async ({ page }) => {
  await page.route('**/basin-surf-*.ogg', (route) => route.fulfill({ status: 404 }));
  await page.goto('/');
  await enterGame(page);
  await expect(page.locator('.save-controls')).toContainText('Autosaves');
  await page.keyboard.press('z');
  await expect
    .poll(
      () =>
        page.evaluate(() =>
          (window as SoundWindow).loops
            ?.map(({ source }) => Math.round(source.buffer?.duration ?? 0))
            .sort(),
        ),
      { timeout: 60000 },
    )
    .toEqual([14, 19]);
});

test('a return swim keeps the same recording loops across the region boundary', async ({
  page,
}) => {
  await page.goto('/?debug');
  await page.waitForFunction(() => !!(window as SoundWindow).__BTK__);
  await page.keyboard.press('z');
  const layers = () => page.evaluate(() => (window as SoundWindow).loops?.length);
  await expect.poll(layers, { timeout: 60000 }).toBe(3);
  await page.evaluate(() => {
    const game = (window as SoundWindow).__BTK__;
    game?.render.setQuality('low');
    game?.bus.emit('debug:teleport-requested', { position: [-56, -5, -126] });
  });
  await page.waitForFunction(
    () => (window as SoundWindow).__BTK__?.render.camera.position.x === -56,
  );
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
  expect(await layers()).toBe(3);
});

test('the exposed path changes the wind and captions the return to the shore', async ({ page }) => {
  await page.goto('/?debug');
  await page.waitForFunction(() => !!(window as SoundWindow).__BTK__);
  await page.keyboard.press('z');
  const move = (position: Vec3) =>
    page.evaluate((p) => {
      const game = (window as SoundWindow).__BTK__;
      game?.render.setQuality('low');
      game?.bus.emit('debug:teleport-requested', { position: p });
    }, position);
  const wind = () =>
    page.evaluate(
      () =>
        (window as SoundWindow).loops?.find(
          ({ source }) => Math.round(source.buffer?.duration ?? 0) === 14,
        )?.source.playbackRate.value,
    );
  await expect.poll(wind, { timeout: 60000 }).toBeLessThan(1.05);
  await move([30, 52, 338]);
  const hud = page.locator('.hud-notifications');
  await expect(hud).toContainText('Wind rises over the ridge.', { timeout: 60000 });
  await expect.poll(wind, { timeout: 60000 }).toBeGreaterThan(1.15);
  await move([-52, 1.2, 42]);
  await expect(hud).toContainText('Waves break nearby.', { timeout: 60000 });
  await expect.poll(wind, { timeout: 60000 }).toBeLessThan(1.05);
});
