import { expect, test } from '@playwright/test';
import type { GameServices, EntityId } from '../../src/contracts';
import type { Mesh, MeshLambertMaterial } from 'three';

type Host = Window & { __BTK__?: GameServices };

test('the deep gallery lights and leaves a free swim down its centre', async ({ page }) => {
  test.slow();
  await page.setViewportSize({ width: 320, height: 180 });
  await page.goto('/?debug');
  await page.waitForFunction(() => Boolean((window as Host).__BTK__));
  await page.evaluate(() => {
    const game = (window as Host).__BTK__;
    game?.render.setQuality('low');
    game?.bus.emit('debug:teleport-requested', { position: [-20, -25.5, -224] });
  });
  await page.waitForFunction(
    () => ((window as Host).__BTK__?.render.camera.position.z ?? 0) < -220,
  );
  const result = await page.evaluate(() => {
    const game = (window as Host).__BTK__;
    if (!game) throw new Error('Missing game');
    const vein = game.render.scene.getObjectByName('lookout-inlays') as Mesh<
      never,
      MeshLambertMaterial
    >;
    const before = vein.material.emissive.g;
    for (const id of ['outer', 'inner']) {
      const control = game.render.scene.getObjectByName('ruins_sluice_valve_' + id);
      if (!control) throw new Error('Missing control');
      game.bus.emit('interaction:performed', { target: control.name as EntityId, verb: 'use' });
    }
    return {
      before,
      after: vein.material.emissive.g,
      clear: game.physics.raycast([-20, -24.4, -224], [-10, -25.6, 0], 26, ['static']) === null,
    };
  });
  expect(result.after).toBeGreaterThan(result.before);
  expect(result.clear).toBe(true);
});
