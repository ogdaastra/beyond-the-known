import { execFileSync } from 'node:child_process';
import { expect, test } from '@playwright/test';
import { enterGame } from '../enter-game';

type LiveWindow = Window & {
  __BTK_STATUS__?: {
    ready: boolean;
    version: string;
    error: string | null;
    contentSet: string | null;
    frames: number;
  };
};

test('the site serves the checked-out revision, and a new game in it starts and draws', async ({
  page,
}, info) => {
  test.setTimeout(300_000);
  const revision = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
  const status = () => page.evaluate(() => (window as LiveWindow).__BTK_STATUS__);
  await page.setViewportSize({ width: 800, height: 450 });
  // A host can still serve the previous index briefly after an upload. Only retry
  // while waiting for the right bundle. Do not retry a failure in that build.
  const servesRevision = async () => {
    const version = (await status())?.version ?? '';
    const deployed = version.split('+')[1] ?? '';
    expect(deployed).toMatch(/^[a-f0-9]{7,40}$/);
    expect(revision.startsWith(deployed), `${page.url()} still serves ${version}`).toBe(true);
  };
  await expect(async () => {
    await page.goto('/', { waitUntil: 'domcontentloaded', timeout: 15_000 });
    await servesRevision();
  }).toPass({ timeout: 75_000, intervals: [2000, 5000, 10000] });
  // The title is a page of its own. The game is only downloaded and started for whoever plays, and
  // says there why it cannot. The runner draws in software, and a slow one takes its time.
  const fault = page.locator('.cover-fault p, #boot-error:not([hidden])');
  const broken = fault.waitFor({ timeout: 200_000 }).then(async () => {
    throw new Error((await fault.textContent()) ?? 'The game did not start');
  });
  await Promise.race([enterGame(page), broken]);
  const entered = (await status())?.frames ?? 0;
  await page.waitForFunction(
    (entered) => {
      const state = (window as LiveWindow).__BTK_STATUS__;
      return !!state && (state.error !== null || state.frames > entered + 15);
    },
    entered,
    { timeout: 90_000 },
  );
  const state = await status();
  expect(state).toMatchObject({ ready: true, contentSet: 'main', error: null });
  // The game is a file of its own, and says by itself which build it is from.
  await servesRevision();
  await expect(page.locator('#game-canvas')).toBeVisible();
  await expect(page.locator('#boot-error')).toBeHidden();
  console.log('Verified default build', state?.version);
  await page.screenshot({ path: info.outputPath('focus.jpg'), quality: 85 });
});
