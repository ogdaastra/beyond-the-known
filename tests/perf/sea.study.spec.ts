import { expect, test } from '@playwright/test';
import type { GameServices } from '../../src/contracts';
import type { ThreeRenderService } from '../../src/rendering';

type Host = Window & { __BTK__?: GameServices };

test('default water lights the bed, animates on medium and holds still on low', async ({
  page,
}) => {
  await page.setViewportSize({ width: 480, height: 270 });
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/?debug');
  await page.waitForFunction(
    () => typeof (window as Host).__BTK__?.world.heightAt(6, -20) === 'number',
  );
  const result = await page.evaluate(() => {
    const game = (window as Host).__BTK__;
    if (!game) throw new Error('Missing game');
    const service = game.render as ThreeRenderService;
    const { camera, scene, renderer } = service;
    const surface = scene.getObjectByName('water-surfaces');
    if (!surface?.children.length) throw new Error('Missing water');
    // Look straight down from below the surface. Only the receiver of
    // the light can change here. Keep everything else on the same game tick.
    game.bus.emit('player:medium-changed', { medium: 'water', depth: 1 });
    camera.position.set(6, -1, -20);
    const bed = game.world.heightAt(camera.position.x, camera.position.z);
    if (bed === null || bed >= camera.position.y) throw new Error('Expected water over the bed');
    camera.rotation.set(-Math.PI / 2, 0, 0);
    // Particles drift even with reduced motion. Sample only the light on the bed.
    const particles = scene.getObjectsByProperty('name', 'sea-drift');
    const gl = renderer.getContext();
    const pixels = () => {
      for (const cloud of particles) cloud.visible = false;
      service.render();
      const data = new Uint8Array(100 * 100 * 4);
      gl.readPixels(
        Math.floor(gl.drawingBufferWidth / 2) - 50,
        Math.floor(gl.drawingBufferHeight / 2) - 50,
        100,
        100,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        data,
      );
      return data;
    };
    const changes = () => {
      const before = pixels();
      service.advanceWeather(1);
      const after = pixels();
      return after.filter((value, i) => Math.abs(value - (before[i] ?? 0)) > 2).length;
    };
    service.setQuality('medium');
    const moving = changes();
    service.setWeather({ reducedMotion: true });
    const still = changes();
    service.setWeather({});
    service.setQuality('low');
    return { moving, still, low: changes() };
  });
  expect(errors).toEqual([]);
  expect(result.moving).toBeGreaterThan(100);
  expect(result.still).toBe(0);
  expect(result.low).toBe(0);
});
