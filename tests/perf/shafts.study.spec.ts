import { expect, test } from '@playwright/test';
import type { BufferGeometry, Mesh, ShaderMaterial } from 'three';
import type { GameServices } from '../../src/contracts';
import type { ThreeRenderService } from '../../src/rendering';

test('open water and the shelf share light on low and high with a stable still pose', async ({
  page,
}) => {
  await page.setViewportSize({ width: 400, height: 224 });
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.goto('/?debug');
  await page.waitForFunction(
    () => (window as Window & { __BTK__?: GameServices }).__BTK__?.world.heightAt(-68, -44) === -20,
  );
  await page.evaluate(() =>
    (window as Window & { __BTK__?: GameServices }).__BTK__?.bus.emit('debug:teleport-requested', {
      position: [-70, -19.4, -41],
    }),
  );
  await page.waitForFunction(
    () =>
      ((window as Window & { __BTK__?: GameServices }).__BTK__?.render.camera.position.y ?? 0) <
      -17,
  );
  const samples = await page.evaluate(() => {
    const game = (window as Window & { __BTK__?: GameServices }).__BTK__;
    if (!game) throw new Error('No game');
    const service = game.render as ThreeRenderService;
    const { renderer, camera, scene } = service;
    const sky = scene.getObjectByName('day-sky') as Mesh<BufferGeometry, ShaderMaterial>;
    const depth = sky.material.uniforms['seaEyeDepth'];
    if (!depth) throw new Error('Missing water column');
    game.clock.setPaused(true);
    const gl = renderer.getContext();
    const read = () => {
      renderer.render(scene, camera);
      const pixels = new Uint8Array(120 * 120 * 4);
      gl.readPixels(
        gl.drawingBufferWidth / 2 - 60,
        gl.drawingBufferHeight / 2 - 60,
        120,
        120,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        pixels,
      );
      return pixels;
    };
    const results = [];
    for (const quality of ['low', 'high'] as const) {
      service.setQuality(quality);
      const metres = Number(depth.value);
      const lit = read();
      depth.value = 0;
      const plain = read();
      depth.value = metres;
      const changed = (a: Uint8Array, b: Uint8Array) =>
        a.filter((v, i) => i % 4 === 1 && Math.abs(v - (b[i] ?? 0)) > 3).length;
      service.advanceWeather(1);
      const moving = read();
      service.setWeather({ reducedMotion: true });
      const still = read();
      service.advanceWeather(1);
      results.push({
        metres,
        light: changed(lit, plain),
        motion: changed(lit, moving),
        still: changed(still, read()),
      });
      service.setWeather({ reducedMotion: false });
    }
    return results;
  });
  console.info(samples);
  expect(errors).toEqual([]);
  for (const result of samples) {
    expect(result.metres).toBeGreaterThan(16);
    expect(result.light).toBeGreaterThan(2000);
    expect(result.still).toBe(0);
  }
  expect(samples[0]?.motion).toBe(0);
  expect(samples[1]?.motion).toBeGreaterThan(120);
});
