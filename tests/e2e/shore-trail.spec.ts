import { expect, test } from '@playwright/test';
import type { GameServices } from '../../src/contracts';
type Host = Window & { __BTK__?: GameServices };
test('draw the continuation on both tiles at the first bend', async ({ page }) => {
  test.slow();
  await page.setViewportSize({ width: 360, height: 203 });
  await page.goto('/?debug');
  await page.waitForFunction(
    () =>
      (window as Host).__BTK__?.render.scene.getObjectsByProperty('name', 'basin-trail').length ===
      2,
  );
  await page.evaluate(() => {
    const game = (window as Host).__BTK__;
    game?.render.setQuality('low');
    game?.bus.emit('debug:teleport-requested', { position: [4, 6, 46] });
  });
  await page.waitForFunction(() => ((window as Host).__BTK__?.render.camera.position.z ?? 80) < 47);
  await page.evaluate(async () => {
    const game = (window as Host).__BTK__;
    if (!game) throw new Error('No game');
    const strips = game.render.scene.getObjectsByProperty('name', 'basin-trail');
    if (strips.length !== 2) throw new Error('Missing trail');
    for (const mesh of strips) {
      const after = mesh.onAfterRender.bind(mesh);
      await new Promise<void>((resolve) => {
        mesh.onAfterRender = () => {
          mesh.onAfterRender = after;
          resolve();
        };
      });
    }
  });
  expect(
    await page.evaluate(() => (window as Host).__BTK__?.render.camera.position.y),
  ).toBeGreaterThan(5);
});
