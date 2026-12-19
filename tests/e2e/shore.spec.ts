import { expect, test } from '@playwright/test';
import type { GameServices } from '../../src/contracts';

type DebugWindow = Window & { __BTK__?: GameServices };

test('the basin surface changes visible pixels from dry ground', async ({ page }) => {
  test.slow();
  await page.setViewportSize({ width: 640, height: 360 });
  await page.goto('/?debug');
  await page.waitForFunction(() => Boolean((window as DebugWindow).__BTK__));
  const count = await page.evaluate(
    () => (window as DebugWindow).__BTK__?.world.waterSurfaces?.length,
  );
  test.fixme(count === undefined, 'Waiting for D-027 world footprints');
  expect(count).toBeGreaterThan(0);
  await page.evaluate(() => {
    // Freeze before relocating so gravity cannot slide the player down the bank.
    (window as DebugWindow).__BTK__?.clock.setPaused(true);
    (window as DebugWindow).__BTK__?.bus.emit('debug:teleport-requested', {
      position: [-58, 1.492, 70],
    });
  });
  await page.waitForFunction(() => {
    const game = (window as DebugWindow).__BTK__;
    if (!game) return false;
    const { x, y, z } = game.render.camera.position;
    const ground = game.world.heightAt(x, z);
    return (
      Math.abs(x + 58) < 0.1 && ground !== null && ground > 0 && Math.abs(y - ground - 1.62) < 0.05
    );
  });
  const changed = await page.evaluate(async () => {
    const game = (window as DebugWindow).__BTK__;
    if (!game || !game.world.sampleWater([-58, -1, 56]).submerged)
      throw new Error('Expected water ahead');
    const { scene } = game.render;
    const water = scene.getObjectByName('water-surfaces');
    if (!water?.visible) throw new Error('Missing water in the basin scene');
    // Read the same paused view before compositing clears the drawing buffer.
    const original = scene.onAfterRender.bind(scene);
    function capture() {
      return new Promise<Uint8Array>((resolve) => {
        scene.onAfterRender = (renderer) => {
          scene.onAfterRender = original;
          const gl = renderer.getContext();
          const width = gl.drawingBufferWidth;
          const height = gl.drawingBufferHeight;
          const pixels = new Uint8Array(width * height * 4);
          gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
          resolve(pixels);
        };
      });
    }
    try {
      const surface = await capture();
      water.visible = false;
      const bed = await capture();
      let different = 0;
      for (let i = 0; i < bed.length; i += 4) {
        if (Math.abs((surface[i + 2] ?? 0) - (bed[i + 2] ?? 0)) > 8) different++;
      }
      return different;
    } finally {
      water.visible = true;
      scene.onAfterRender = original;
    }
  });
  expect(changed).toBeGreaterThan(500);
});
