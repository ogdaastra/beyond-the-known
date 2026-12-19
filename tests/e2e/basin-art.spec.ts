import { test, expect } from '@playwright/test';
import type { GameServices } from '../../src/contracts';
type ArtWindow = Window & {
  __BTK__?: GameServices;
  __BTK_STATUS__?: { ready: boolean; contentSet: string };
};

test('default basin draws the shared kit and installs both coastal patches', async ({ page }) => {
  const model = page.waitForResponse(
    (r) => r.url().includes('/basin-') && r.url().endsWith('.glb'),
  );
  await page.goto('/');
  expect((await model).ok()).toBe(true);
  await page.waitForFunction(() => (window as ArtWindow).__BTK_STATUS__?.ready);
  expect(await page.evaluate(() => (window as ArtWindow).__BTK_STATUS__?.contentSet)).toBe('main');
  // Same boot with service inspection enabled. Count visible levels only.
  await page.goto('/?debug');
  await expect
    .poll(() =>
      page.evaluate(() => {
        let sites = 0,
          batches = 0;
        (window as ArtWindow).__BTK__?.render.scene.traverseVisible((child) => {
          if (child.name.startsWith('basin_site_')) sites++;
          if (child.name.startsWith('coastal-')) batches++;
        });
        return [sites, batches];
      }),
    )
    .toEqual([13, 4]);
});
