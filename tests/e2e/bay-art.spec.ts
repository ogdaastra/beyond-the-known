import { test, expect } from '@playwright/test';
import type { GameServices } from '../../src/contracts';
type Host = Window & { __BTK__?: GameServices };

test('the two folded spans draw at the upper landing and clear the swim lane', async ({ page }) => {
  test.slow();
  await page.setViewportSize({ width: 480, height: 270 });
  await page.goto('/?debug');
  await page.waitForFunction(() =>
    Boolean((window as Host).__BTK__?.render.scene.getObjectByName('shelf-ribs')),
  );
  await page.waitForFunction(() =>
    Boolean((window as Host).__BTK__?.render.scene.getObjectByName('bay-foot-0')),
  );
  await page.evaluate(() => {
    const game = (window as Host).__BTK__;
    game?.bus.emit('debug:teleport-requested', { position: [0, -9.2, -170] });
  });
  await page.waitForFunction(() => {
    const r = (window as Host).__BTK__?.render;
    return r && r.camera.position.z < -169 && r.scene.getObjectByName('bay-rib')?.visible;
  });
  const count = await page.evaluate(async () => {
    const game = (window as Host).__BTK__;
    if (!game) throw new Error('No game');
    const list = (name: string) => game.render.scene.getObjectsByProperty('name', name);
    const feet = list('bay-foot-0');
    const stones = new Set<number>();
    const meshes = [...list('bay-rib'), ...feet];
    const drawn = new Set<number>();
    const restore = meshes.map((mesh) => {
      const original = mesh.onAfterRender.bind(mesh);
      mesh.onAfterRender = (...args) => {
        original(...args);
        const surface = args[4] as { map?: { name: string } };
        if (mesh.name === 'bay-foot-0' && surface.map?.name === 'coast-rock') stones.add(mesh.id);
        if (surface.map?.name === 'coast-cliff') drawn.add(mesh.id);
      };
      return () => {
        mesh.onAfterRender = original;
      };
    });
    try {
      for (let i = 0; i < 5; i++) await new Promise(requestAnimationFrame);
      return {
        ribs: drawn.size,
        seen: stones.size,
        near: feet.length,
        far: list('bay-foot-1').length,
      };
    } finally {
      for (const off of restore) off();
    }
  });
  expect(count.ribs).toBeGreaterThanOrEqual(2);
  expect(count.seen).toBeGreaterThanOrEqual(2);
  expect(count.near).toBe(8);
  expect(count.far).toBe(8);
});
