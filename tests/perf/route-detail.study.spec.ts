import { expect, test } from '@playwright/test';
import type { Mesh } from 'three';
import type { GameServices } from '../../src/contracts';
import type { ThreeRenderService } from '../../src/rendering';

type Host = Window & { __BTK__?: GameServices };
test('low draws just the visible patch members and keeps the original landmark mesh', async ({
  page,
}) => {
  await page.setViewportSize({ width: 480, height: 270 });
  await page.goto('/?debug');
  await page.waitForFunction(() => {
    const scene = (window as Host).__BTK__?.render.scene;
    return (
      scene?.getObjectByName('coast-cloud') &&
      scene.getObjectByName('basin_site_07') &&
      scene.getObjectsByProperty('name', 'basin-outcrops').length === 6
    );
  });
  const result = await page.evaluate(() => {
    const game = (window as Host).__BTK__;
    if (!game) throw new Error('Missing game');
    const service = game.render as ThreeRenderService;
    const { camera, scene, renderer } = service;
    service.setQuality('low');
    service.view.scene.visible = false;
    const landmark = scene.getObjectByName('basin_site_07') as Mesh;
    const gl = renderer.getContext();
    const read = () => {
      const pixels = new Uint8Array(gl.drawingBufferWidth * gl.drawingBufferHeight * 4);
      gl.readPixels(
        0,
        0,
        gl.drawingBufferWidth,
        gl.drawingBufferHeight,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        pixels,
      );
      return pixels;
    };
    service.render();
    const compact = read();
    const clipped = service.stats().triangles;
    const far = landmark.geometry;
    // Direct three draw uses the complete batches for the same pose.
    renderer.render(scene, camera);
    const full = read();
    const triangles = service.stats().triangles;
    let changed = 0;
    for (let i = 0; i < compact.length; i++)
      if (Math.abs((compact[i] ?? 0) - (full[i] ?? 0)) > 2) changed++;
    camera.position.copy(landmark.position);
    camera.position.z += 45;
    service.render();
    return {
      triangles,
      clipped,
      changed,
      swapped: landmark.geometry !== far && scene.getObjectByName(landmark.name) === landmark,
    };
  });
  console.info(result);
  expect(result.swapped).toBe(true);
  expect(result.clipped).toBeLessThan(result.triangles - 1000);
  expect(result.changed).toBe(0);
});
