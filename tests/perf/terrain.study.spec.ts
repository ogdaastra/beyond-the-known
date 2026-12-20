import { expect, test } from '@playwright/test';
import type { Mesh } from 'three';
import type { GameServices } from '../../src/contracts';
import type { ThreeRenderService } from '../../src/rendering';

type Host = Window & { __BTK__?: GameServices };

test.use({ viewport: { width: 640, height: 360 }, deviceScaleFactor: 1 });

test('terrain submission preserves every pixel in the default game', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/?debug');
  await page.waitForFunction(() => {
    const game = (window as Host).__BTK__;
    if (!game) return false;
    const render = game.render as ThreeRenderService;
    return (
      render.scene.getObjectsByProperty('name', 'basin-outcrops').length === 4 &&
      render.scene.getObjectByName('coast-cloud') &&
      render.view.scene.getObjectByName('held-scanner') &&
      [-16, 16].every((x) => [-16, 16].every((z) => game.world.heightAt(x, z) !== null))
    );
  });
  const image = process.env['TERRAIN_IMAGE'];
  if (image) {
    await page.keyboard.press('F3');
    await page.screenshot({ path: image, type: 'jpeg', quality: 90 });
  }
  for (const preset of ['low', 'medium', 'high'] as const) {
    const samples = await page.evaluate((quality) => {
      const service = (window as Host).__BTK__?.render as ThreeRenderService;
      service.setQuality(quality);
      const { scene, camera, renderer } = service;
      const gl = renderer.getContext();
      const ground = scene.children.filter(
        (child): child is Mesh =>
          'geometry' in child && (child as Mesh).geometry.attributes['position']?.count === 65 * 65,
      );
      if (ground.length !== 4) throw new Error('Expected all four full terrain tiles');
      const hooks = ground.map((tile) => {
        const before = Object.getOwnPropertyDescriptor(tile, 'onBeforeRender');
        const after = Object.getOwnPropertyDescriptor(tile, 'onAfterRender');
        if (!before || !after) throw new Error('Terrain optimization missing');
        return { tile, before, after };
      });
      const capture = () => {
        service.render();
        const w = gl.drawingBufferWidth,
          h = gl.drawingBufferHeight;
        const pixels = new Uint8Array(w * h * 4);
        gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
        if (gl.getError() !== gl.NO_ERROR) throw new Error('Readback failed');
        for (const tile of ground) {
          const { start, count } = tile.geometry.drawRange;
          if (start || count !== Infinity) throw new Error('Draw range leaked');
        }
        return { ...service.stats(), pixels };
      };
      const rotation = camera.quaternion.clone();
      const results = [];
      // Draw both variants synchronously so the weather, water and equipment
      // cannot animate between readbacks. Include grazing and downward views.
      for (const [yaw, pitch] of [
        [0, 0],
        [Math.PI / 2, -0.02],
        [Math.PI, -0.26],
        [-0.7, -1.4],
      ] as const) {
        camera.quaternion.copy(rotation);
        camera.rotateY(yaw);
        camera.rotateX(pitch);
        const clipped = capture();
        for (const tile of ground) {
          Reflect.deleteProperty(tile, 'onBeforeRender');
          Reflect.deleteProperty(tile, 'onAfterRender');
        }
        const full = capture();
        for (const { tile, before, after } of hooks) {
          Object.defineProperty(tile, 'onBeforeRender', before);
          Object.defineProperty(tile, 'onAfterRender', after);
        }
        results.push({
          identical: clipped.pixels.every((value, i) => value === full.pixels[i]),
          saved: full.triangles - clipped.triangles,
          extraDraws: clipped.drawCalls - full.drawCalls,
        });
      }
      camera.quaternion.copy(rotation);
      return results;
    }, preset);
    console.info(preset, samples);
    expect(samples[0]?.saved).toBeGreaterThan(0);
    for (const sample of samples) {
      expect(sample.identical).toBe(true);
      expect(sample.extraDraws).toBeLessThanOrEqual(0);
      expect(sample.saved).toBeGreaterThanOrEqual(0);
    }
  }
  expect(errors).toEqual([]);
});
