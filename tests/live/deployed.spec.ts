import { execFileSync } from 'node:child_process';
import { expect, test } from '@playwright/test';

type LiveWindow = Window & {
  __BTK_STATUS__?: {
    ready: boolean;
    version: string;
    error: string | null;
    contentSet: string | null;
    frames: number;
  };
};

test('the site serves the checked-out revision and renders the default focus area', async ({
  page,
}, info) => {
  test.setTimeout(300_000);
  const revision = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
  const status = () => page.evaluate(() => (window as LiveWindow).__BTK_STATUS__);
  await page.setViewportSize({ width: 800, height: 450 });
  // A host can still serve the previous index briefly after an upload. Only retry
  // while waiting for the right bundle. Do not retry a failure in that build.
  await expect(async () => {
    await page.goto('/', { waitUntil: 'domcontentloaded', timeout: 15_000 });
    const version = (await status())?.version ?? '';
    const deployed = version.split('+')[1] ?? '';
    expect(deployed).toMatch(/^[a-f0-9]{7,40}$/);
    expect(revision.startsWith(deployed), `${page.url()} still serves ${version}`).toBe(true);
  }).toPass({ timeout: 75_000, intervals: [2000, 5000, 10000] });
  // The runner draws in software. A slow one has needed more than thirty seconds for this.
  await page.waitForFunction(
    () => {
      const state = (window as LiveWindow).__BTK_STATUS__;
      return state && (state.error !== null || (state.ready && state.frames > 15));
    },
    undefined,
    { timeout: 150_000 },
  );
  const state = await status();
  expect(state).toMatchObject({ ready: true, contentSet: 'main', error: null });
  await expect(page.locator('#game-canvas')).toBeVisible();
  await expect(page.locator('#boot-error')).toBeHidden();
  console.log('Verified default build', state?.version);
  await page.screenshot({ path: info.outputPath('focus.jpg'), quality: 85 });
});
