import { expect, test } from '@playwright/test';
import type { Mesh, BufferGeometry, ShaderMaterial } from 'three';
import type { GameServices } from '../../src/contracts';
import type { ThreeRenderService } from '../../src/rendering';
type Host = Window & { __BTK__?: GameServices };

test('the carried beam reveals nearby ground in the default deep swim and fades before open water', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.setViewportSize({ width: 480, height: 270 });
  await page.goto('/?debug');
  await page.waitForFunction(() => Boolean((window as Host).__BTK__));
  await page.evaluate(() =>
    (window as Host).__BTK__?.bus.emit('debug:teleport-requested', { position: [0, -22, -224] }),
  );
  await page.waitForFunction(() => {
    const game = (window as Host).__BTK__;
    const sky = game?.render.scene.getObjectByName('day-sky') as
      Mesh<BufferGeometry, ShaderMaterial> | undefined;
    return (
      game &&
      Number(sky?.material.uniforms['seaEyeDepth']?.value) > 18 &&
      game.render.camera.position.y < -18 &&
      (game.render as ThreeRenderService).diveLight.uniforms.deepZone.value === 1 &&
      game.world.heightAt(0, -224) !== null
    );
  });
  const samples = await page.evaluate(() => {
    const game = (window as Host).__BTK__;
    if (!game) throw new Error('No game');
    const service = game.render as ThreeRenderService;
    const { renderer, scene, camera, diveLight } = service;
    const { deepZone } = diveLight.uniforms;
    const active = deepZone.value;
    const gl = renderer.getContext();
    const read = () => {
      renderer.render(scene, camera);
      const pixels = new Uint8Array(40 * 40 * 4);
      gl.readPixels(
        gl.drawingBufferWidth / 2 - 20,
        gl.drawingBufferHeight / 2 - 20,
        40,
        40,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        pixels,
      );
      let green = 0;
      for (let i = 1; i < pixels.length; i += 4) green += pixels[i] ?? 0;
      return green / 1600;
    };
    const results = [];
    for (const preset of ['low', 'medium'] as const) {
      service.setQuality(preset);
      camera.rotation.set(-Math.PI / 2, 0, 0);
      deepZone.value = 0;
      const nearPlain = read();
      deepZone.value = active;
      const nearLit = read();
      // A horizontal ray hits the far bank within the beam. Look over it
      // and verify a clear 16 metres before comparing the distant return.
      const pitch = 0.62;
      camera.rotation.set(pitch, 0, 0);
      const { x, y, z } = camera.position;
      if (
        game.physics.raycast([x, y, z], [0, Math.sin(pitch), -Math.cos(pitch)], 16, [
          'static',
          'terrain',
        ])
      )
        throw new Error('Occluded far sample');
      deepZone.value = 0;
      const farPlain = read();
      deepZone.value = active;
      const farLit = read();
      results.push({ preset, active, near: nearLit - nearPlain, far: farLit - farPlain });
    }
    return results;
  });
  console.info(samples);
  expect(errors).toEqual([]);
  for (const s of samples) {
    expect(s.active).toBe(1);
    expect(s.near).toBeGreaterThan(12);
    expect(Math.abs(s.far)).toBeLessThan(s.near * 0.2);
  }
});
