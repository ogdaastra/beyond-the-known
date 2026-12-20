import { test, expect } from '@playwright/test';
import type { GameServices } from '../../src/contracts';
import type { Mesh, BufferGeometry, MeshLambertMaterial } from 'three';
type Host = Window & { __BTK__?: GameServices };

test('the two folded spans draw at the upper landing and clear the swim lane', async ({ page }) => {
  test.slow();
  await page.setViewportSize({ width: 480, height: 270 });
  await page.goto('/?debug');
  await page.waitForFunction(() =>
    Boolean((window as Host).__BTK__?.render.scene.getObjectByName('shelf-ribs')),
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
    const meshes = game.render.scene.getObjectsByProperty('name', 'bay-rib');
    const drawn = new Set<number>();
    const restore = meshes.map((object) => {
      const mesh = object as Mesh<BufferGeometry, MeshLambertMaterial>;
      const original = mesh.onAfterRender.bind(mesh);
      mesh.onAfterRender = (...args) => {
        original(...args);
        if (mesh.material.map?.name === 'coast-cliff') drawn.add(mesh.id);
      };
      return () => {
        mesh.onAfterRender = original;
      };
    });
    try {
      for (let i = 0; i < 5; i++) await new Promise(requestAnimationFrame);
      return drawn.size;
    } finally {
      for (const off of restore) off();
    }
  });
  expect(count).toBe(2);
});
