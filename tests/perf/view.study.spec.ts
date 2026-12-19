import { expect, test } from '@playwright/test';
import type { ThreeRenderService } from '../../src/rendering';
import type { Mesh, ShaderMaterial, Texture } from 'three';

type Host = Window & { __BTK__?: { render: ThreeRenderService } };

test('default game draws a foreground pass independent of world projection and depth', async ({
  page,
}) => {
  await page.setViewportSize({ width: 640, height: 360 });
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.goto('/?debug');
  // Fitted equipment can arrive on an asynchronous GLB lease after boot.
  await page.waitForFunction(
    () => {
      const view = (window as Host).__BTK__?.render.view;
      let ready = false;
      view?.scene.traverseVisible((part) => {
        const node: { name: string; geometry?: { attributes: { position?: { count: number } } } } =
          part;
        if (node.geometry?.attributes.position?.count) ready = true;
      });
      return ready;
    },
    undefined,
    { timeout: 30000 },
  );
  const result = await page.evaluate(() => {
    const render = (window as Host).__BTK__?.render;
    if (!render) throw new Error('Game unavailable');
    const { camera, scene, renderer, view } = render;
    const sky = scene.getObjectByName('day-sky') as Mesh<never, ShaderMaterial>;
    const uniforms = sky.material.uniforms;
    const texture = uniforms['panorama']?.value as Texture | null;
    const active = Boolean(uniforms['hasPanorama']?.value);
    const gl = renderer.getContext();
    let clears = 0;
    const clear = renderer.clearDepth.bind(renderer);
    renderer.clearDepth = () => {
      clears++;
      clear();
    };
    const snapshot = () => {
      render.render();
      const data = new Uint8Array(640 * 360 * 4);
      gl.readPixels(0, 0, 640, 360, gl.RGBA, gl.UNSIGNED_BYTE, data);
      return data;
    };
    const normal = snapshot();
    const draws = render.stats().drawCalls;
    view.scene.visible = false;
    const background = snapshot();
    const worldDraws = render.stats().drawCalls;
    view.scene.visible = true;
    camera.fov = 35;
    camera.updateProjectionMatrix();
    const zoom = snapshot();
    let foreground = 0;
    for (let i = 0; i < normal.length; i += 4) {
      const channel = normal[i] ?? 0;
      if (Math.abs(channel - (background[i] ?? 0)) > 8 && channel === zoom[i]) foreground++;
    }
    renderer.clearDepth = clear;
    render.setQuality('low');
    return {
      draws,
      worldDraws,
      foreground,
      clears,
      fov: view.camera.fov,
      near: view.camera.near,
      sky: !!texture && active,
      low: Boolean(uniforms['hasPanorama']?.value),
    };
  });
  expect(errors).toEqual([]);
  expect(result).toMatchObject({ clears: 3, fov: 58, near: 0.01, sky: true, low: false });
  expect(result.draws).toBeGreaterThan(result.worldDraws);
  expect(result.worldDraws).toBeGreaterThan(1);
  expect(result.foreground).toBeGreaterThan(500);
});
