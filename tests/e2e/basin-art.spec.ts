import type { Mesh, BufferGeometry, ShaderMaterial, DataTexture } from 'three';
import { test, expect } from './play';
import type { GameServices } from '../../src/contracts';
type ArtWindow = Window & {
  __BTK__?: GameServices;
  __BTK_STATUS__?: { ready: boolean; contentSet: string };
};

test('default basin draws the shared kit and installs all six plant groups', async ({ page }) => {
  await page.setViewportSize({ width: 480, height: 270 });
  const model = page.waitForResponse(
    (r) => r.url().includes('/basin-') && r.url().endsWith('.glb'),
  );
  await page.goto('/');
  expect((await model).ok()).toBe(true);
  await page.waitForFunction(() => (window as ArtWindow).__BTK_STATUS__?.ready);
  expect(await page.evaluate(() => (window as ArtWindow).__BTK_STATUS__?.contentSet)).toBe('main');
  // Same boot with service inspection enabled. Count visible levels only.
  await page.goto('/?debug');
  // The debug surface is ready while neighbouring tiles can still be streaming.
  await expect
    .configure({ timeout: 60000 })
    .poll(() =>
      page.evaluate(() => {
        let sites = 0,
          crafts = 0,
          batches = 0,
          tinted = 0;
        (window as ArtWindow).__BTK__?.render.scene.traverseVisible((child) => {
          if (child.name.startsWith('basin_site_')) sites++;
          // The explorer's craft stands where the first marker stone did.
          if (child.name === 'survey-craft-hull') crafts++;
          if (!child.name.startsWith('coastal-')) return;
          batches++;
          if ('instanceColor' in child && child.instanceColor) {
            const colours = child.instanceColor as { count: number; array: Float32Array };
            if (
              'count' in child &&
              colours.count === child.count &&
              colours.array.every((v) => v > 0)
            )
              tinted++;
          }
        });
        return [sites, crafts, batches, tinted];
      }),
    )
    .toEqual([12, 1, 6, 6]);
});

test('the default coast decodes the ground, ledge and plant textures', async ({ page }) => {
  await page.setViewportSize({ width: 480, height: 270 });
  const grain = page.waitForResponse(
    (r) => r.url().includes('/coast-grain-') && r.url().endsWith('.ktx2'),
  );
  await page.goto('/');
  expect((await grain).ok()).toBe(true);
  await page.goto('/?debug');
  await expect
    .poll(
      () =>
        page.evaluate(() => {
          const names = new Set<string>();
          let textured = 0,
            ledges = 0,
            spires = 0;
          (window as ArtWindow).__BTK__?.render.scene.traverseVisible((child) => {
            const mesh: { material?: { map?: { name: string } | null } } & { name: string } = child;
            const name = mesh.material?.map?.name;
            const face: {
              name: string;
              geometry?: { attributes: { position?: { count: number } } };
            } = child;
            if (
              child.name.startsWith('climb_') &&
              name === 'coast-cliff' &&
              (face.geometry?.attributes.position?.count ?? 0) > 24
            )
              ledges++;
            if (child.name.startsWith('basin-horizon-') && name === 'coast-cliff') spires++;
            if (name?.startsWith('coast-')) names.add(name);
            if (child.name.startsWith('basin_site_') && name === 'coast-rock') textured++;
          });
          return { textures: [...names].sort(), textured, ledges, spires };
        }),
      { timeout: 60000 },
    )
    .toEqual({
      textures: ['coast-cliff', 'coast-grain', 'coast-gravel', 'coast-rock', 'coast-vane'],
      // Every marker stone. The survey craft has its own painted hull.
      textured: 12,
      ledges: 2,
      spires: 2,
    });
});

test.describe('with the picture', () => {
  test.use({ picture: true });

  test('the default sky draws its HDR fill and keeps the low gradient available', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 640, height: 360 });
    const skyRequest = page.waitForResponse((r) => /\/basin-sky-.*\.ktx2$/.test(r.url()));
    await page.goto('/?debug');
    expect((await skyRequest).ok()).toBe(true);
    await page.waitForFunction(() => Boolean((window as ArtWindow).__BTK__));
    const result = await page.evaluate(async () => {
      const game = (window as ArtWindow).__BTK__;
      if (!game) throw new Error('Missing game');
      const { scene } = game.render;
      const sky = scene.getObjectByName('day-sky') as
        Mesh<BufferGeometry, ShaderMaterial> | undefined;
      if (!sky) throw new Error('Missing day sky');
      const { panorama, hasPanorama } = sky.material.uniforms;
      if (!panorama || !hasPanorama) throw new Error('Missing uniforms');
      for (let i = 0; i < 90 && !panorama.value; i++) await new Promise(requestAnimationFrame);
      const texture = panorama.value as DataTexture | null;
      if (!texture) throw new Error('Sky did not decode');
      game.clock.setPaused(true);
      const active = Boolean(hasPanorama.value);
      const draw = (enabled: boolean) =>
        new Promise<Uint8Array>((resolve) => {
          const original = scene.onAfterRender.bind(scene);
          hasPanorama.value = enabled;
          scene.onAfterRender = (renderer) => {
            scene.onAfterRender = original;
            const gl = renderer.getContext();
            const w = gl.drawingBufferWidth,
              h = Math.floor(gl.drawingBufferHeight / 4);
            const data = new Uint8Array(w * h * 4);
            gl.readPixels(0, gl.drawingBufferHeight - h, w, h, gl.RGBA, gl.UNSIGNED_BYTE, data);
            resolve(data);
          };
        });
      const on = await draw(active);
      const off = await draw(false);
      let changed = 0;
      for (let i = 0; i < on.length; i += 4)
        if (Math.abs((on[i] ?? 0) - (off[i] ?? 0)) > 4) changed++;
      game.render.setQuality('low');
      const low = Boolean(hasPanorama.value);
      game.render.setQuality('medium');
      return {
        active,
        low,
        restored: Boolean(hasPanorama.value),
        width: texture.image.width,
        changed,
      };
    });
    expect(result).toMatchObject({ active: true, low: false, restored: true, width: 128 });
    expect(result.changed).toBeGreaterThan(1000);
  });
});

test('the ridge fork draws above the first walk on the default camera', async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 360 });
  await page.goto('/?debug');
  await page.waitForFunction(() =>
    Boolean((window as ArtWindow).__BTK__?.render.scene.getObjectByName('basin_site_07')),
  );
  const projection = await page.evaluate(async () => {
    const game = (window as ArtWindow).__BTK__;
    if (!game) throw new Error('No game');
    const { scene, camera } = game.render;
    const mesh = scene.getObjectByName('basin_site_07') as Mesh;
    const after = mesh.onAfterRender.bind(mesh);
    await new Promise<void>((resolve) => {
      mesh.onAfterRender = (...args) => {
        after(...args);
        mesh.onAfterRender = after;
        resolve();
      };
    });
    const pos = mesh.geometry.getAttribute('position');
    const point = camera.position.clone();
    let crest = -1,
      foot = 1;
    for (let i = 0; i < pos.count; i++) {
      point.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld).project(camera);
      if (Math.abs(point.x) > 1) continue;
      crest = Math.max(crest, point.y);
      foot = Math.min(foot, point.y);
    }
    return (crest - foot) * 180;
  });
  expect(projection).toBeGreaterThan(18);
});

test('the default basin draws tinted upland plants, blue stone shadows and moving clouds', async ({
  page,
}) => {
  await page.setViewportSize({ width: 480, height: 270 });
  await page.goto('/?debug');
  await page.waitForFunction(() => {
    const scene = (window as ArtWindow).__BTK__?.render.scene;
    return Boolean(scene?.getObjectByName('day-sky') && scene.getObjectByName('basin_site_02'));
  });
  const result = await page.evaluate(async () => {
    const scene = (window as ArtWindow).__BTK__?.render.scene;
    if (!scene) throw new Error('No scene');
    const sky = scene.getObjectByName('day-sky') as Mesh<BufferGeometry, ShaderMaterial>;
    const stone = scene.getObjectByName('basin_site_02') as {
      material?: { emissive: { g: number } };
    };
    const plants = scene.getObjectByName('basin-art-0,0');
    let highest = 0;
    plants?.traverseVisible((c) => {
      const mesh = c as { instanceColor?: { getY(i: number): number; count: number } };
      const pigment = mesh.instanceColor;
      if (pigment)
        for (let i = 0; i < pigment.count; i++) highest = Math.max(highest, pigment.getY(i));
    });
    const clouds = sky.material.uniforms as {
      cover?: { value: { x: number; z: number; w: number } };
      cloudLit?: { value: { r: number; g: number; b: number } };
      cloudShade?: { value: { r: number; g: number; b: number } };
    };
    const original = sky.onAfterRender.bind(sky);
    const drawn = () =>
      new Promise<number[]>((resolve) => {
        sky.onAfterRender = (...args) => {
          original(...args);
          sky.onAfterRender = original;
          const cover = clouds.cover?.value;
          resolve(cover ? [cover.x, cover.z, cover.w] : []);
        };
      });
    const before = await drawn();
    for (let i = 0; i < 5; i++) await drawn();
    const after = await drawn();
    const sum = (c?: { r: number; g: number; b: number }) => (c ? c.r + c.g + c.b : NaN);
    return {
      highest,
      bounce: stone.material?.emissive.g,
      cover: before[0],
      moved: Math.hypot((after[1] ?? 0) - (before[1] ?? 0), (after[2] ?? 0) - (before[2] ?? 0)),
      lit: sum(clouds.cloudLit?.value),
      shade: sum(clouds.cloudShade?.value),
    };
  });
  expect(result.highest).toBeGreaterThan(2);
  expect(result.bounce).toBeGreaterThan(0.01);
  // Enough to see, drifting, and brighter on the side of the sun.
  expect(result.cover).toBeGreaterThan(0.3);
  expect(result.moved).toBeGreaterThan(0);
  expect(result.lit).toBeGreaterThan(result.shade);
});
