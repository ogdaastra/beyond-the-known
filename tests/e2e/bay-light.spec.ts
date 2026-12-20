import { test, expect } from '@playwright/test';
import type { EntityId, GameServices, SaveSlotId } from '../../src/contracts';
type Host = Window & { __BTK__?: GameServices };

test('the lower inlay takes up steady light in reduced motion', async ({ page }) => {
  test.slow();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 480, height: 270 });
  await page.goto('/?debug');
  await page.waitForFunction(() =>
    Boolean((window as Host).__BTK__?.render.scene.getObjectByName('bay-trim')),
  );
  await page.evaluate(() => {
    (window as Host).__BTK__?.bus.emit('debug:teleport-requested', { position: [0, -20.8, -216] });
  });
  await page.waitForFunction(
    () => ((window as Host).__BTK__?.render.camera.position.z ?? 0) < -215,
  );
  const result = await page.evaluate(async () => {
    const game = (window as Host).__BTK__;
    if (!game) throw new Error('Game unavailable');
    const scene = game.render.scene;
    const trims = scene.getObjectsByProperty('name', 'bay-trim');
    const surface = trims[0] as { material?: { color: { r: number } } };
    const stage = scene.getObjectsByProperty('name', 'gallery-inlay');
    const seam = stage[0] as typeof surface | undefined;
    if (!seam?.material || seam.material.color !== surface.material?.color)
      throw new Error('The gallery did not take up the bay transition');
    const sample = () => seam.material?.color.r ?? 0;
    const slot = 'main_slot_2' as SaveSlotId;
    await game.persistence.save(slot, 'manual');
    const before = sample();
    const handles = scene.getObjectByName('shelf-control')?.children ?? [];
    for (const child of handles) {
      if (!child.name || child.name === 'shelf-panel') continue;
      game.bus.emit('interaction:performed', { target: child.name as EntityId, verb: 'use' });
    }
    const after = sample();
    const seen = new Set<number>();
    const release = [...trims, ...stage].map((mesh) => {
      const orig = mesh.onAfterRender.bind(mesh);
      mesh.onAfterRender = (...args) => {
        orig(...args);
        seen.add(mesh.id);
      };
      return () => {
        mesh.onAfterRender = orig;
      };
    });
    try {
      for (let i = 0; i < 6; i++) await new Promise(requestAnimationFrame);
      const settled = sample();
      if (!(await game.persistence.load(slot))) throw new Error('Missing restore');
      return {
        before,
        after,
        settled,
        restored: sample(),
        seen: trims.some((mesh) => seen.has(mesh.id)),
        gallery: stage.some((mesh) => seen.has(mesh.id)),
      };
    } finally {
      for (const off of release) off();
    }
  });
  expect(result.seen).toBe(true);
  expect(result.gallery).toBe(true);
  expect(result.after).toBeGreaterThan(result.before * 3);
  expect(result.settled).toBe(result.after);
  expect(result.restored).toBe(result.before);
});
