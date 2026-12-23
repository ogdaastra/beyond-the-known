import { expect, test } from './play';
import type { GameServices } from '../../src/contracts';

type DebugWindow = Window & { __BTK__?: GameServices };

// Reads the picture, so it needs one.
test.use({ picture: true });

test('the basin surface changes visible pixels from dry ground', async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 360 });
  await page.goto('/?debug');
  await page.waitForFunction(() => Boolean((window as DebugWindow).__BTK__));
  const count = await page.evaluate(
    () => (window as DebugWindow).__BTK__?.world.waterSurfaces?.length,
  );
  expect(count).toBeGreaterThan(0);
  await page.evaluate(() => {
    // Freeze before relocating so gravity cannot slide the player down the bank.
    const game = (window as DebugWindow).__BTK__;
    const y = game?.world.heightAt(-52, 42);
    if (!game || typeof y !== 'number') throw new Error('No shore');
    game.clock.setPaused(true);
    game.bus.emit('debug:teleport-requested', { position: [-52, y, 42] });
  });
  await page.waitForFunction(() => {
    const game = (window as DebugWindow).__BTK__;
    if (!game) return false;
    const { x, y, z } = game.render.camera.position;
    const ground = game.world.heightAt(x, z);
    return (
      Math.abs(x + 52) < 0.1 && ground !== null && ground > 0 && Math.abs(y - ground - 1.62) < 0.05
    );
  });
  const changed = await page.evaluate(async () => {
    const game = (window as DebugWindow).__BTK__;
    if (!game || !game.world.sampleWater([-52, -0.6, 24]).submerged)
      throw new Error('Expected water ahead');
    const { scene } = game.render;
    const water = scene.getObjectByName('water-surfaces');
    if (!water?.visible) throw new Error('Missing water in the basin scene');
    // Read the same paused view before compositing clears the drawing buffer.
    const original = scene.onAfterRender.bind(scene);
    const strips = scene.getObjectsByProperty('name', 'basin-strand');
    const aim = scene.onBeforeRender.bind(scene);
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
      water.visible = true;
      // Look down at the same bank. Only the foam strip changes across these two frames.
      scene.onBeforeRender = () => {
        game.render.camera.rotation.x = -0.7;
        game.render.camera.updateMatrixWorld();
      };
      const wash = await capture();
      for (const strip of strips) strip.visible = false;
      const bare = await capture();
      let foam = 0;
      for (let i = 0; i < bare.length; i += 4)
        if ((wash[i + 1] ?? 0) - (bare[i + 1] ?? 0) > 12) foam++;
      return { different, foam };
    } finally {
      water.visible = true;
      for (const strip of strips) strip.visible = true;
      scene.onBeforeRender = aim;
      scene.onAfterRender = original;
    }
  });
  expect(changed.different).toBeGreaterThan(500);
  expect(changed.foam).toBeGreaterThan(500);
});
