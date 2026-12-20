import { expect, test } from '@playwright/test';
import type { ThreeRenderService } from '../../src/rendering';
import type { Mesh, ShaderMaterial, Texture } from 'three';

type Host = Window & {
  __BTK__?: { render: ThreeRenderService };
  __BTK_STATUS__?: { version: string };
};

test('default game draws a foreground pass independent of world projection and depth', async ({
  page,
}) => {
  await page.setViewportSize({ width: 640, height: 360 });
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.goto('/?debug');
  // Equipment, panorama and cloud mask have independent asynchronous leases.
  await page.waitForFunction(
    () => {
      const render = (window as Host).__BTK__?.render;
      if (!render) return false;
      const sky = render.scene.getObjectByName('day-sky') as
        Mesh<never, ShaderMaterial> | undefined;
      const tool = render.view.scene.getObjectByName('held-scanner') as Mesh | undefined;
      return Boolean(
        sky?.material.uniforms['hasPanorama']?.value &&
        render.scene.getObjectByName('coast-cloud')?.visible &&
        tool?.geometry.attributes['position']?.count,
      );
    },
    undefined,
    { timeout: 30_000 },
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
    const dome = scene.getObjectByName('coast-cloud') as Mesh<never, ShaderMaterial>;
    const fine = dome.material.uniforms['detail'];
    if (!fine?.value) throw new Error('Missing detailed cloud light');
    dome.visible = false;
    const clearSky = snapshot();
    dome.visible = true;
    let cloudPixels = 0;
    for (let i = normal.length / 2; i < normal.length; i += 4)
      if (Math.abs((normal[i] ?? 0) - (clearSky[i] ?? 0)) > 8) cloudPixels++;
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
      version: (window as Host).__BTK_STATUS__?.version,
      clouds: scene.getObjectsByProperty('name', 'coast-cloud').length,
      skies: scene.getObjectsByProperty('name', 'day-sky').length,
      scanners: view.scene.getObjectsByProperty('name', 'held-scanner').length,
      reference: !!view.scene.getObjectByName('view-scale-reference'),
      draws,
      worldDraws,
      foreground,
      cloudPixels,
      fineOnLow: Boolean(fine.value),
      clears,
      fov: view.camera.fov,
      near: view.camera.near,
      sky: !!texture && active,
      low: Boolean(uniforms['hasPanorama']?.value),
    };
  });
  console.info('Default view', result);
  expect(result).toMatchObject({ clouds: 1, skies: 1, scanners: 1, reference: false });
  expect(errors).toEqual([]);
  expect(result).toMatchObject({
    clears: 4,
    fineOnLow: false,
    fov: 58,
    near: 0.01,
    sky: true,
    low: false,
  });
  expect(result.draws).toBeGreaterThan(result.worldDraws);
  expect(result.worldDraws).toBeGreaterThan(1);
  expect(result.cloudPixels).toBeGreaterThan(500);
  expect(result.foreground).toBeGreaterThan(500);
});
