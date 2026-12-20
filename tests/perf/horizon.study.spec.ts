import { writeFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import type { GameServices } from '../../src/contracts';
import type { ThreeRenderService } from '../../src/rendering';

type Host = Window & { __BTK__?: GameServices };

test('offshore water reaches the sky colour before clipping from shore and rim', async ({
  page,
}) => {
  await page.setViewportSize({ width: 640, height: 360 });
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.goto('/?debug');
  await page.waitForFunction(() => {
    const game = (window as Host).__BTK__;
    return (
      game &&
      game.world.heightAt(-58, 70) !== null &&
      game.world.heightAt(16, -80) !== null &&
      game.render.scene.getObjectByName('coast-cloud')?.visible &&
      game.render.scene.getObjectsByProperty('name', 'basin-outcrops').length === 4
    );
  });
  const samples = await page.evaluate(() => {
    const game = (window as Host).__BTK__;
    if (!game) throw new Error('Missing game');
    const { world } = game;
    const service = game.render as ThreeRenderService;
    const { renderer, camera, scene } = service;
    const gl = renderer.getContext();
    const water = scene.getObjectByName('water-surfaces');
    const sky = scene.getObjectByName('day-sky');
    if (!water || !sky) throw new Error('Missing atmosphere');
    const results = [];
    for (const [x, z] of [
      [-58, 70],
      [16, -80],
    ] as const) {
      const floor = world.heightAt(x, z);
      if (floor === null || floor <= 0) throw new Error('Missing dry viewpoint');
      const eye = floor + 1.62;
      camera.position.set(x, eye, z);
      // First prove water contributes to the unmodified scene at the real viewpoint.
      camera.fov = 70;
      service.setQuality('medium');
      camera.updateProjectionMatrix();
      camera.lookAt(-60, 0, -40);
      const capture = () => {
        service.render();
        const w = gl.drawingBufferWidth,
          h = gl.drawingBufferHeight;
        const pixels = new Uint8Array(w * h * 4);
        gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
        return pixels;
      };
      const full = capture();
      const image = renderer.domElement.toDataURL('image/jpeg', 0.88);
      water.visible = false;
      const without = capture();
      let changed = 0;
      for (let i = 0; i < full.length; i += 4)
        if (Math.abs((full[i] ?? 0) - (without[i] ?? 0)) > 5) changed++;
      water.visible = true;

      // Isolate the actual planes and sky so even a ridge directly behind
      // the beach cannot mask a seam. Look along the sun azimuth, where
      // the halo is brightest. The bottom row intersects the sea at ~32 m.
      const viewVisible = service.view.scene.visible;
      const hidden = scene.children.filter((o) => o.visible && o !== sky && o !== water);
      for (const child of hidden) child.visible = false;
      service.view.scene.visible = false;
      camera.lookAt(x + 0.48, eye, z - 1);
      camera.fov = (2 * Math.atan(eye / 32) * 180) / Math.PI;
      camera.updateProjectionMatrix();
      const bands = [];
      for (const preset of ['low', 'medium', 'high'] as const) {
        service.setQuality(preset);
        const height = gl.drawingBufferHeight;
        const strip = () => {
          service.render();
          const pixels = new Uint8Array(4 * height);
          gl.readPixels(
            Math.floor(gl.drawingBufferWidth / 2),
            0,
            1,
            height,
            gl.RGBA,
            gl.UNSIGNED_BYTE,
            pixels,
          );
          return pixels;
        };
        const sea = strip();
        water.visible = false;
        const air = strip();
        water.visible = true;
        let contrast = 0,
          seam = 0,
          farRows = 0;
        for (let row = 0; row < height / 2; row++) {
          const distance = 32 / (1 - (2 * row + 1) / height);
          const difference = Math.max(
            ...[0, 1, 2].map((c) => Math.abs((sea[4 * row + c] ?? 0) - (air[4 * row + c] ?? 0))),
          );
          if (distance < 60) contrast = Math.max(contrast, difference);
          if (distance >= 270 && distance < camera.far - 20) {
            seam = Math.max(seam, difference);
            farRows++;
          }
        }
        bands.push({ preset, contrast, seam, farRows });
      }
      for (const child of hidden) child.visible = true;
      service.view.scene.visible = viewVisible;
      results.push({ image, changed, bands });
    }
    return results;
  });
  expect(errors).toEqual([]);
  for (const [i, { image, changed, bands }] of samples.entries()) {
    const path = process.env['HORIZON_IMAGE'];
    if (path)
      await writeFile(
        path + (i === 0 ? '-shore.jpg' : '-rim.jpg'),
        Buffer.from(image.split(',')[1] ?? '', 'base64'),
      );
    console.info(i === 0 ? 'Shore' : 'Rim', changed, bands);
    expect(changed).toBeGreaterThan(100);
    for (const band of bands) {
      expect(band.farRows).toBeGreaterThan(4);
      expect(band.contrast).toBeGreaterThan(5);
      expect(band.seam).toBeLessThanOrEqual(1);
    }
  }
});
