import { expect, test } from '@playwright/test';
import type { EntityId, GameServices } from '../../src/contracts';
import type { ThreeRenderService } from '../../src/rendering';

type Host = Window & { __BTK__?: GameServices };

test('physical play stages the world view once and releases the projection for aiming', async ({
  page,
}) => {
  await page.setViewportSize({ width: 480, height: 270 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/?debug');
  await page.waitForFunction(() =>
    (window as Host).__BTK__?.render.scene.getObjectByName('shelf-control'),
  );
  await page.evaluate(() => {
    (window as Host).__BTK__?.bus.emit('debug:teleport-requested', {
      position: [-16.5, -26, -224],
    });
  });
  await page.waitForFunction(() => {
    const game = (window as Host).__BTK__;
    return game && game.render.camera.position.y < -22 && game.world.heightAt(-16, -224) !== null;
  });
  const result = await page.evaluate(() => {
    const game = (window as Host).__BTK__;
    if (!game) throw new Error('Missing game');
    const render = game.render as ThreeRenderService;
    const { camera, scene } = render;
    const angles = camera.quaternion.clone();
    const projection = camera.projectionMatrix.clone();
    const views: number[] = [];
    const before = scene.onBeforeRender.bind(scene);
    scene.onBeforeRender = () => {
      views.push(camera.zoom);
    };
    try {
      for (const child of scene.getObjectByName('shelf-control')?.children ?? []) {
        if (child.name && child.name !== 'shelf-panel')
          game.bus.emit('interaction:performed', { target: child.name as EntityId, verb: 'use' });
      }
      for (const dt of [0, 1.5, 1.5, 2]) {
        render.advanceWeather(dt);
        render.render();
        if (!projection.equals(camera.projectionMatrix) || !angles.equals(camera.quaternion))
          throw new Error('Camera changed outside the draw');
      }
      return { views, steady: render.diveLight.uniforms.stageLight.value.x };
    } finally {
      scene.onBeforeRender = before;
    }
  });
  expect(result.views).toEqual([1, 1.16, 1.16, 1]);
  expect(result.steady).toBe(1);
});
