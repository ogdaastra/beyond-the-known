import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { GameServices } from '../../src/contracts';
import { expect, test } from './play';

/** Somebody who whistles up for a moment, every four seconds. */
function whistler(): string {
  const rate = 48000;
  const frames = 4 * rate;
  const wav = Buffer.alloc(44 + frames * 2);
  wav.write('RIFF', 0);
  wav.writeUInt32LE(36 + frames * 2, 4);
  wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(rate, 24);
  wav.writeUInt32LE(rate * 2, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(frames * 2, 40);
  for (let i = 0; i < frames; i++) {
    const t = i / rate - 2;
    const on = t > 0 && t < 0.4 ? Math.min(1, t / 0.03, (0.4 - t) / 0.03) : 0;
    const tone = 0.3 * on * Math.sin(2 * Math.PI * (1300 * t + 400 * t * t));
    wav.writeInt16LE(Math.round(32767 * (tone + 0.001 * (Math.random() - 0.5))), 44 + i * 2);
  }
  const file = join(mkdtempSync(join(tmpdir(), 'btk-mic-')), 'whistle.wav');
  writeFileSync(file, wav);
  return file;
}

test.use({
  launchOptions: async ({ launchOptions }, use) => {
    await use({
      ...launchOptions,
      args: [
        ...(launchOptions.args ?? []),
        '--use-fake-ui-for-media-stream',
        '--use-fake-device-for-media-stream',
        `--use-file-for-fake-audio-capture=${whistler()}`,
      ],
    });
  },
  hurry: 1,
});

test('a microphone is only opened when somebody asks for it, and then the sea hears them', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const game = window as Window & { __asked__?: number; __cancels__?: unknown };
    game.__asked__ = 0;
    // Their voice has a context of its own, and nothing of it may be left once it is switched off.
    const Real = window.AudioContext;
    const all = ((window as Window & { __contexts__?: AudioContext[] }).__contexts__ =
      [] as AudioContext[]);
    window.AudioContext = class extends Real {
      constructor(options?: AudioContextOptions) {
        super(options);
        all.push(this);
      }
    };
    const { mediaDevices } = navigator;
    const open = mediaDevices.getUserMedia.bind(mediaDevices);
    mediaDevices.getUserMedia = (wants) => {
      game.__asked__ = (game.__asked__ ?? 0) + 1;
      game.__cancels__ = (wants?.audio as MediaTrackConstraints).echoCancellation;
      return open(wants);
    };
  });
  await page.goto('/?debug');
  await page.waitForFunction(() =>
    Boolean((window as Window & { __BTK__?: GameServices }).__BTK__),
  );
  await page.evaluate(() => {
    const game = window as Window & { __BTK__?: GameServices; __called__?: string[] };
    const called: string[] = (game.__called__ = []);
    game.__BTK__?.bus.on('player:called', ({ call }) => called.push(call));
  });
  const asked = () => page.evaluate(() => (window as Window & { __asked__?: number }).__asked__);
  const mark = page.locator('.mic-mark');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  const mic = page.getByLabel('The sea hears your microphone');
  await expect(mic).not.toBeChecked();
  await expect(page.getByLabel('Microphone sensitivity')).toBeHidden();
  expect(await asked()).toBe(0);

  await mic.check();
  const running = () =>
    page.evaluate(
      () =>
        (window as Window & { __contexts__?: AudioContext[] }).__contexts__?.filter(
          ({ state }) => state === 'running',
        ).length,
    );
  const echo = page.getByLabel('Hear your own voice in the world');
  await expect(echo).toBeVisible();
  await expect(echo).not.toBeChecked();
  await expect(page.getByLabel('Loudness of your echo')).toBeHidden();
  const before = (await running()) ?? 0;
  await echo.check();
  await expect(page.getByLabel('Loudness of your echo')).toBeVisible();
  await expect.poll(running).toBe(before + 1);
  await expect(page.locator('.mic-meter')).toContainText('Whistle', { timeout: 15_000 });
  expect(await asked()).toBe(1);
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await expect(mark).toBeVisible();
  const called = () =>
    page.evaluate(() => (window as Window & { __called__?: string[] }).__called__);
  await expect.poll(called, { timeout: 20_000 }).toContain('rising');

  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  // Echo cancelling can dull all that a computer plays, so only speakers get it.
  const cancels = () =>
    page.evaluate(() => (window as Window & { __cancels__?: unknown }).__cancels__);
  expect(await cancels()).toBe(false);
  const listening = page.getByLabel('Listening with');
  await listening.selectOption('speakers');
  await expect.poll(cancels).toBe(true);
  await expect(mic).toBeChecked();
  await listening.selectOption('inzone');
  await expect.poll(cancels).toBe(false);
  await expect.poll(running).toBe(before + 1);
  expect(await asked()).toBe(3);
  await expect(page.locator('.mic-meter')).toContainText('Whistle', { timeout: 15_000 });
  await mic.uncheck();
  await expect(echo).toBeHidden();
  await expect.poll(running).toBe(before);
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await expect(mark).toBeHidden();
});
