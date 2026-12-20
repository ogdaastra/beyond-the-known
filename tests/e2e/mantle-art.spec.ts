import { test, expect } from '@playwright/test';
import type { BufferGeometry } from 'three';
import type { GameServices } from '../../src/contracts';
type Host = Window & { __BTK__?: GameServices };

test('the moving shells and bands draw on the northern swim', async ({ page }) => {
  test.slow();
  await page.setViewportSize({ width: 480, height: 270 });
  await page.goto('/?debug');
  await page.waitForFunction(() =>
    Boolean((window as Host).__BTK__?.render.scene.getObjectByName('mantle-close')),
  );
  // The indexed procedural fallback is available immediately. Both
  // non-indexed detail levels must arrive before we measure the live draw.
  const levels = () =>
    page.evaluate(() => {
      const scene = (window as Host).__BTK__?.render.scene;
      return ['mantle-close', 'mantle-far'].map((name) => {
        const group = scene?.getObjectByName(name)?.parent;
        if (!group || group.children.length !== 2) return 0;
        let triangles = 0;
        for (const child of group.children) {
          const geo = (child as typeof child & { geometry: BufferGeometry }).geometry;
          if (geo.index) return 0;
          triangles += geo.getAttribute('position').count / 3;
        }
        return triangles;
      });
    });
  await expect
    .poll(async () => (await levels()).every((n) => n > 0), { timeout: 15000 })
    .toBe(true);
  const [near = 0, far = 0] = await levels();
  expect(near).toBeLessThanOrEqual(1500);
  expect(far).toBeLessThanOrEqual(400);
  expect(near).toBeGreaterThan(far);
  await page.evaluate(() => {
    (window as Host).__BTK__?.bus.emit('debug:teleport-requested', { position: [0, -18.25, -202] });
  });
  await page.waitForFunction(() => {
    const render = (window as Host).__BTK__?.render;
    return (
      render &&
      render.camera.position.z < -201 &&
      render.scene.getObjectByName('mantle-close')?.parent?.parent?.parent?.visible
    );
  });
  const result = await page.evaluate(async () => {
    const game = (window as Host).__BTK__;
    if (!game) throw new Error('Game unavailable');
    const { scene } = game.render;
    const shell = scene.getObjectByName('mantle-close');
    if (!shell) throw new Error('Missing shell');
    const band = shell.parent?.getObjectByName('mantle-band');
    if (!band) throw new Error('Missing band');
    const centre = game.render.camera.position.clone();
    const start = shell.getWorldPosition(centre).clone();
    const seen = new Set<number>();
    const release = [shell, band].map((m) => {
      const original = m.onAfterRender.bind(m);
      m.onAfterRender = (...args) => {
        original(...args);
        seen.add(m.id);
      };
      return () => {
        m.onAfterRender = original;
      };
    });
    try {
      for (let i = 0; i < 8; i++) await new Promise(requestAnimationFrame);
      return { draws: seen.size, distance: shell.getWorldPosition(centre).distanceTo(start) };
    } finally {
      for (const off of release) off();
    }
  });
  expect(result.draws).toBe(2);
  expect(result.distance).toBeGreaterThan(0.001);
});
