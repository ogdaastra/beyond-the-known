import { expect, test } from '@playwright/test';
import type { GameServices } from '../../src/contracts';
import type { ThreeRenderService } from '../../src/rendering';
import type { Mesh, BufferGeometry, ShaderMaterial } from 'three';
type Host = Window & { __BTK__?: GameServices };

for (const [name, x, y, z] of [
  ['shelf-west', -32, -12, -178],
  ['shelf-east', 24, -19, -198],
] as const) {
  test(`both ends of ${name} receive light through the default water pass`, async ({ page }) => {
    await page.setViewportSize({ width: 400, height: 224 });
    await page.goto('/?debug');
    await page.waitForFunction(() => Boolean((window as Host).__BTK__));
    await page.evaluate(
      ({ x, y, z }) =>
        (window as Host).__BTK__?.bus.emit('debug:teleport-requested', {
          position: [x, y + 0.5, z - 4],
        }),
      { x, y, z },
    );
    await page.waitForFunction(
      ({ name, x, y }) => {
        const game = (window as Host).__BTK__;
        // Teleport places the camera before the first immersed render.
        const sky = game?.render.scene.getObjectByName('day-sky') as
          Mesh<BufferGeometry, ShaderMaterial> | undefined;
        const bounds = sky?.material.uniforms['passageBounds']?.value as { x: number } | undefined;
        return (
          game?.render.camera.position.x === x &&
          bounds?.x === x &&
          Math.abs(game.render.camera.position.y - y - 2.12) < 0.3 &&
          Math.abs(
            Number(sky?.material.uniforms['seaEyeDepth']?.value) + game.render.camera.position.y,
          ) < 0.5 &&
          game.render.scene.getObjectByName(name)?.visible
        );
      },
      { name, x, y },
    );
    const samples = await page.evaluate(
      ({ x, y, z }) => {
        const game = (window as Host).__BTK__;
        if (!game) throw new Error('No game');
        const service = game.render as ThreeRenderService;
        const { scene, camera, renderer } = service;
        const sky = scene.getObjectByName('day-sky') as Mesh<BufferGeometry, ShaderMaterial>;
        const strength = sky.material.uniforms['passageStrength'];
        if (!strength || strength.value !== 1) throw new Error('Missing optical bounds');
        const gl = renderer.getContext();
        const read = () => {
          renderer.render(scene, camera);
          const pixels = new Uint8Array(64 * 64 * 4);
          gl.readPixels(
            gl.drawingBufferWidth / 2 - 32,
            gl.drawingBufferHeight / 2 - 32,
            64,
            64,
            gl.RGBA,
            gl.UNSIGNED_BYTE,
            pixels,
          );
          let green = 0;
          for (let i = 1; i < pixels.length; i += 4) green += pixels[i] ?? 0;
          return green / 4096;
        };
        const results = [];
        const rotation = camera.quaternion.clone();
        for (const preset of ['low', 'medium'] as const) {
          service.setQuality(preset);
          for (const sign of [-1, 1]) {
            camera.lookAt(x, y + 2.1, z - 4 + sign * 10);
            strength.value = 0;
            const plain = read();
            strength.value = 1;
            const lit = read();
            results.push({ preset, sign, gain: lit - plain });
          }
        }
        camera.quaternion.copy(rotation);
        return results;
      },
      { x, y, z },
    );
    console.info(name, samples);
    for (const result of samples) expect(result.gain).toBeGreaterThan(5);
  });
}
