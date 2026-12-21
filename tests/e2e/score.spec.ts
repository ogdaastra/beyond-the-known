import { expect, test } from '@playwright/test';
import { enterGame } from '../enter-game';

type Meter = Window & { musicStarts?: number[] };

test('music starts on a gesture and the independent mix survives Continue', async ({ page }) => {
  test.slow();
  await page.setViewportSize({ width: 640, height: 360 });
  await page.addInitScript(() => {
    const starts: number[] = [];
    (window as Meter).musicStarts = starts;
    const start: unknown = Object.getOwnPropertyDescriptor(
      AudioBufferSourceNode.prototype,
      'start',
    )?.value;
    if (typeof start !== 'function') throw new Error('Missing buffer player');
    AudioBufferSourceNode.prototype.start = function (
      this: AudioBufferSourceNode,
      ...args: Parameters<AudioBufferSourceNode['start']>
    ) {
      const seconds = Math.round(this.buffer?.duration ?? 0);
      if (seconds === 26 || seconds === 30) starts.push(seconds);
      Reflect.apply(start, this, args);
    };
  });
  const files: string[] = [];
  page.on('request', (req) => {
    if (/story-.*\.ogg$/.test(req.url())) files.push(req.url());
  });
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'New game' })).toBeVisible({ timeout: 20000 });
  expect(files).toHaveLength(0);
  await enterGame(page);
  const count = () => page.evaluate(() => (window as Meter).musicStarts?.length ?? 0);
  await expect.poll(count, { timeout: 15000 }).toBeGreaterThan(0);
  expect(files).toHaveLength(2);
  await page.keyboard.press('Escape');
  const settings = page.getByRole('button', { name: 'Settings', exact: true });
  await settings.click();
  const preview = page.getByRole('button', { name: 'Preview music' });
  const before = await count();
  await preview.click();
  await expect.poll(count).toBe(before + 2);
  const music = page.getByLabel('Music volume');
  await music.press('Home');
  await expect(music).toHaveValue('0');
  await expect(page.getByLabel('Master volume')).toHaveValue('80');
  await preview.click();
  await expect(page.locator('.save-controls')).toContainText('Saved on this device');
  expect(await count()).toBe(before + 2);
  await page.reload();
  await enterGame(page, true);
  await page.keyboard.press('Escape');
  await settings.click();
  await expect(music).toHaveValue('0');
  expect(await count()).toBe(0);
});
