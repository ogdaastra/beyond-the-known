import { expect, test } from '@playwright/test';
import type { DirectionalLight, Material } from 'three';
import type { GameServices } from '../../src/contracts';
import type { ThreeRenderService } from '../../src/rendering';

test('the warm basin key casts a contact edge on the trail shoulders even on low', async ({
  page,
}) => {
  await page.setViewportSize({ width: 480, height: 270 });
  await page.goto('/?debug');
  await page.waitForFunction(() =>
    (window as Window & { __BTK__?: GameServices }).__BTK__?.render.scene.getObjectByName(
      'coast-cloud',
    ),
  );
  const result = await page.evaluate(() => {
    const game = (window as Window & { __BTK__?: GameServices }).__BTK__;
    if (!game) throw new Error('Missing game');
    const service = game.render as ThreeRenderService;
    const { scene, renderer, camera } = service;
    const sun = scene.getObjectByProperty('isDirectionalLight', true) as DirectionalLight;
    service.setQuality('low');
    const gl = renderer.getContext();
    const read = () => {
      renderer.render(scene, camera);
      const w = gl.drawingBufferWidth,
        h = Math.floor(gl.drawingBufferHeight / 2);
      const pixels = new Uint8Array(4 * w * h);
      gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      return pixels;
    };
    const shaded = read();
    // The underlying vertex colours, key light and relief remain active.
    scene.traverseVisible((child) => {
      if (!('material' in child)) return;
      const m = child.material as Material;
      if (m.defines?.['BTK_STONE'] !== 0) return;
      const hook = m.onBeforeCompile.bind(m);
      m.onBeforeCompile = (shader, driver) => {
        hook(shader, driver);
        shader.uniforms['groundContact'] = { value: null };
      };
      m.needsUpdate = true;
    });
    const unshaded = read();
    let darker = 0;
    for (let i = 0; i < shaded.length; i += 4)
      if ((unshaded[i] ?? 0) - (shaded[i] ?? 0) > 10) darker++;
    return { darker, red: sun.color.r, blue: sun.color.b, shadows: renderer.shadowMap.enabled };
  });
  console.info(result);
  expect(result.red).toBeGreaterThan(result.blue);
  expect(result.shadows).toBe(false);
  expect(result.darker).toBeGreaterThan(70);
});
