import { expect, test } from '@playwright/test';
import type { Mesh, MeshLambertMaterial, BufferGeometry } from 'three';
import type { GameServices } from '../../src/contracts';

type Host = Window & { __BTK__?: GameServices };

test('the worn approach is drawn from spawn and walkable both ways', async ({ page }) => {
  test.slow();
  await page.setViewportSize({ width: 480, height: 270 });
  await page.goto('/?debug');
  await page.waitForFunction(
    () => (window as Host).__BTK__?.render.scene.getObjectByName('basin_site_03') !== undefined,
  );
  await page.waitForFunction(() => {
    const path = (window as Host).__BTK__?.render.scene.getObjectByName('basin-trail') as
      Mesh<BufferGeometry, MeshLambertMaterial> | undefined;
    return path?.material.map?.name === 'coast-gravel' && path.geometry.hasAttribute('uv');
  });
  // Check submission at the unmodified starting view before turning to walk.
  await page.evaluate(async () => {
    const path = (window as Host).__BTK__?.render.scene.getObjectByName('basin-trail');
    if (!path) throw new Error('Missing approach');
    const after = path.onAfterRender.bind(path);
    await new Promise<void>((resolve) => {
      path.onAfterRender = () => {
        path.onAfterRender = after;
        resolve();
      };
    });
  });
  await page.setViewportSize({ width: 320, height: 180 });
  await page.evaluate(() => (window as Host).__BTK__?.render.setQuality('low'));
  await page.locator('#game-canvas').click();
  await page.waitForFunction(() => Boolean(document.pointerLockElement));
  await page.evaluate(async () => {
    // Let Chromium's lock warp settle, then turn towards the opening.
    for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame);
    const camera = (window as Host).__BTK__?.render.camera;
    if (!camera) throw new Error('Missing player camera');
    document.dispatchEvent(
      new MouseEvent('mousemove', {
        movementX: Math.round((camera.rotation.y - Math.atan(8 / 32)) / 0.002),
      }),
    );
  });
  await expect
    .poll(() => page.evaluate(() => (window as Host).__BTK__?.render.camera.rotation.y))
    .toBeCloseTo(0.244, 2);
  await page.keyboard.down('Shift');
  for (const key of ['w', 's'] as const) {
    await page.keyboard.down(key);
    try {
      await page.waitForFunction(
        (forward) => {
          const p = (window as Host).__BTK__?.render.camera.position;
          return p && (forward ? p.z < 48 : p.z > 79);
        },
        key === 'w',
        { timeout: 0 },
      );
    } finally {
      await page.keyboard.up(key);
    }
    const position = await page.evaluate(() => {
      const game = (window as Host).__BTK__;
      if (!game) throw new Error('Missing game');
      const { x, y, z } = game.render.camera.position;
      const floor = game.world.heightAt(x, z);
      return { x, eye: floor === null ? null : y - floor };
    });
    expect(Math.abs(position.x - (key === 'w' ? 8 : 16))).toBeLessThan(1);
    expect(position.eye).toBeCloseTo(1.62, 1);
  }
  await page.keyboard.up('Shift');
});
