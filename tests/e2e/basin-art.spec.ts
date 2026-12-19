import { test, expect } from '@playwright/test';
import type { GameServices } from '../../src/contracts';
type ArtWindow = Window & {
  __BTK__?: GameServices;
  __BTK_STATUS__?: { ready: boolean; contentSet: string };
};

test('default basin draws the shared kit and installs both coastal patches', async ({ page }) => {
  test.slow();
  await page.setViewportSize({ width: 480, height: 270 });
  const model = page.waitForResponse(
    (r) => r.url().includes('/basin-') && r.url().endsWith('.glb'),
  );
  await page.goto('/');
  expect((await model).ok()).toBe(true);
  await page.waitForFunction(() => (window as ArtWindow).__BTK_STATUS__?.ready);
  expect(await page.evaluate(() => (window as ArtWindow).__BTK_STATUS__?.contentSet)).toBe('main');
  // Same boot with service inspection enabled. Count visible levels only.
  await page.goto('/?debug');
  // The debug surface is ready while neighbouring tiles can still be streaming.
  await expect
    .configure({ timeout: 20000 })
    .poll(() =>
      page.evaluate(() => {
        let sites = 0,
          batches = 0,
          tinted = 0;
        (window as ArtWindow).__BTK__?.render.scene.traverseVisible((child) => {
          if (child.name.startsWith('basin_site_')) sites++;
          if (!child.name.startsWith('coastal-')) return;
          batches++;
          if ('instanceColor' in child && child.instanceColor) {
            const colours = child.instanceColor as { count: number; array: Float32Array };
            if (
              'count' in child &&
              colours.count === child.count &&
              colours.array.every((v) => v > 0)
            )
              tinted++;
          }
        });
        return [sites, batches, tinted];
      }),
    )
    .toEqual([13, 4, 4]);
});

test('the default coast decodes the sky, ground, ledge and plant textures', async ({ page }) => {
  await page.setViewportSize({ width: 480, height: 270 });
  const cloud = page.waitForResponse(
    (r) => r.url().includes('/coast-cloud-') && r.url().endsWith('.ktx2'),
  );
  await page.goto('/');
  expect((await cloud).ok()).toBe(true);
  await page.goto('/?debug');
  await expect
    .poll(
      () =>
        page.evaluate(() => {
          const names = new Set<string>();
          let textured = 0,
            ledges = 0;
          (window as ArtWindow).__BTK__?.render.scene.traverseVisible((child) => {
            if (child.name === 'coast-cloud') names.add(child.name);
            const mesh: { material?: { map?: { name: string } | null } } & { name: string } = child;
            const name = mesh.material?.map?.name;
            const face: {
              name: string;
              geometry?: { attributes: { position?: { count: number } } };
            } = child;
            if (
              child.name.startsWith('climb_') &&
              name === 'coast-rock' &&
              (face.geometry?.attributes.position?.count ?? 0) > 24
            )
              ledges++;
            if (name?.startsWith('coast-')) names.add(name);
            if (child.name.startsWith('basin_site_') && name === 'coast-rock') textured++;
          });
          return { textures: [...names].sort(), textured, ledges };
        }),
      { timeout: 15000 },
    )
    .toEqual({
      textures: ['coast-cloud', 'coast-grain', 'coast-rock', 'coast-vane'],
      textured: 13,
      ledges: 2,
    });
});
