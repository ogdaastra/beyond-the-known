import { expect, test } from '@playwright/test';
import type { GameServices } from '../../src/contracts';

type Host = Window & { __BTK__?: GameServices };

test('second-region seabed shelf plates and clusters dress the route and cull at spawn', async ({
  page,
}) => {
  test.slow();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.setViewportSize({ width: 640, height: 360 });
  await page.goto('/?debug');
  await page.waitForFunction(() =>
    Boolean((window as Host).__BTK__?.render.scene.getObjectByName('ruins-shelf-plates')),
  );

  // Hidden at spawn in Arrival Basin so the starting region pays zero draw calls.
  const atSpawn = await page.evaluate(() => {
    const scene = (window as Host).__BTK__?.render.scene;
    const plates = scene?.getObjectByName('ruins-shelf-plates');
    const clusters = scene?.getObjectByName('ruins-seabed-clusters');
    return {
      platesVisible: plates?.visible ?? null,
      clustersVisible: clusters?.visible ?? null,
    };
  });
  expect(atSpawn).toEqual({ platesVisible: false, clustersVisible: false });

  // Visible and populated along the second-region descent.
  await page.evaluate(() => {
    (window as Host).__BTK__?.bus.emit('debug:teleport-requested', { position: [0, -13.5, -190] });
  });
  await page.waitForFunction(
    () => ((window as Host).__BTK__?.render.camera.position.z ?? 0) < -185,
  );
  await expect
    .poll(() =>
      page.evaluate(() => {
        const scene = (window as Host).__BTK__?.render.scene;
        const plates = scene?.getObjectByName('ruins-shelf-plates') as
          { visible: boolean; count?: number } | undefined;
        const clusters = scene?.getObjectByName('ruins-seabed-clusters') as
          { visible: boolean; count?: number } | undefined;
        return Boolean(
          plates?.visible &&
          clusters?.visible &&
          (plates.count ?? 0) >= 12 &&
          (clusters.count ?? 0) >= 36,
        );
      }),
    )
    .toBe(true);

  expect(errors).toEqual([]);
});
