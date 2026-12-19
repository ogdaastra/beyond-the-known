import { expect, test } from '@playwright/test';
import type { GameServices, Vec3 } from '../../src/contracts';

type SoundWindow = Window & {
  __BTK__?: GameServices;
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
        if (gain instanceof GainNode && this.loop) loops.push({ source: this, gain });
        const connected: unknown = Reflect.apply(connect, this, args);
        return connected;
      },
    });
  });
});

test('default coastal recordings fade from air to surf to deep water and back', async ({
  page,
}) => {
  test.slow();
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
  await expect.poll(async () => (await levels())[14], { timeout: 15000 }).toBeGreaterThan(0.15);
  await expect.poll(levels).toMatchObject({ 13: 0, 19: 0 });
  await move([-58, 1.492, 70]);
  await expect.poll(async () => (await levels())[13], { timeout: 15000 }).toBeGreaterThan(0.03);
  await move([-58, -2.8, 56]);
  await expect.poll(async () => (await levels())[19], { timeout: 15000 }).toBeGreaterThan(0.1);
  await move([16, 8, 80]);
  await expect.poll(async () => (await levels())[19], { timeout: 15000 }).toBeLessThan(0.01);
  await expect.poll(async () => (await levels())[14]).toBeGreaterThan(0.15);
  expect(files.filter((url) => url.includes('/basin-'))).toHaveLength(3);
  expect(files.filter((url) => url.includes('/dive-'))).toHaveLength(3);
  expect(await page.evaluate(() => (window as SoundWindow).loops?.length)).toBe(3);
});

test('missing surf leaves both other loops running on the default page', async ({ page }) => {
  await page.route('**/basin-surf-*.ogg', (route) => route.fulfill({ status: 404 }));
  await page.goto('/');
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
      { timeout: 15000 },
    )
    .toEqual([14, 19]);
});
