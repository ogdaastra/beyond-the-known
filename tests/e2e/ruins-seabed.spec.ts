import { expect, test } from '@playwright/test';
import type { GameServices } from '../../src/contracts';

type Host = Window & { __BTK__?: GameServices };

test('second-region seabed shelf plates and clusters are there before anybody sets out for them', async ({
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

  const standing = () =>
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
    });
  // Swimming in must not make them appear.
  await expect.poll(standing).toBe(true);

  await page.evaluate(() => {
    (window as Host).__BTK__?.bus.emit('debug:teleport-requested', { position: [0, -13.5, -190] });
  });
  await page.waitForFunction(
    () => ((window as Host).__BTK__?.render.camera.position.z ?? 0) < -185,
  );
  expect(await standing()).toBe(true);

  expect(errors).toEqual([]);
});
