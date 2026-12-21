import { expect, test } from '@playwright/test';
import type { GameServices } from '../../src/contracts';
import type { ThreeRenderService } from '../../src/rendering';

type Host = Window & { __BTK__?: GameServices };

test('site light catches the eye at walking and swimming range on low', async ({ page }) => {
  await page.setViewportSize({ width: 480, height: 270 });
  await page.goto('/?debug');
  await page.waitForFunction(() =>
    (window as Host).__BTK__?.render.scene.getObjectByName('coast-cloud'),
  );
  for (const wet of [false, true]) {
    if (wet) {
      await page.evaluate(() => {
        (window as Host).__BTK__?.bus.emit('debug:teleport-requested', {
          position: [0, -16.8, -204],
        });
      });
      await page.waitForFunction(() => {
        const game = (window as Host).__BTK__;
        return (
          game && game.render.camera.position.z < -202 && game.world.heightAt(0, -176) !== null
        );
      });
    }
    const pixels = await page.evaluate((underwater) => {
      const game = (window as Host).__BTK__;
      if (!game) throw new Error('Missing game');
      const render = game.render as ThreeRenderService;
      render.setQuality('low');
      const { camera, scene, renderer } = render;
      const batch = scene.getObjectByName('site-light');
      if (!batch) throw new Error('Missing light');
      if (underwater) {
        camera.position.set(0, -15.2, -204);
        camera.lookAt(0, -11, -176);
      }
      const gl = renderer.getContext();
      const read = () => {
        renderer.render(scene, camera);
        const data = new Uint8Array(140 * 80 * 4);
        gl.readPixels(
          Math.floor(gl.drawingBufferWidth / 2) - 70,
          Math.floor(gl.drawingBufferHeight / 2) - 40,
          140,
          80,
          gl.RGBA,
          gl.UNSIGNED_BYTE,
          data,
        );
        return data;
      };
      const lit = read();
      batch.visible = false;
      const dark = read();
      batch.visible = true;
      let count = 0;
      for (let i = underwater ? 1 : 0; i < lit.length; i += 4)
        if ((lit[i] ?? 0) - (dark[i] ?? 0) > 12) count++;
      return count;
    }, wet);
    console.info({ wet, pixels });
    expect(pixels).toBeGreaterThan(18);
  }
});
