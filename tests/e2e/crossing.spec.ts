import type { InstancedMesh } from 'three';
import { openCrossing } from './crossing-input';
import { expect, test } from '@playwright/test';
import type { GameServices } from '../../src/contracts';
type Host = Window & { __BTK__?: GameServices };
test('the last pair of exposed crests brackets a swim into the next region', async ({ page }) => {
  test.setTimeout(120000);
  await page.setViewportSize({ width: 320, height: 180 });
  await page.goto('/?debug');
  await page.waitForFunction(() => Boolean((window as Host).__BTK__));
  await page.evaluate(() => {
    const game = (window as Host).__BTK__;
    game?.render.setQuality('low');
    game?.bus.emit('debug:teleport-requested', { position: [-60, -1.4, -104] });
  });
  await page.waitForFunction(() => (window as Host).__BTK__?.render.camera.position.x === -60);
  const banks = await page.evaluate(() => {
    const game = (window as Host).__BTK__;
    if (!game) throw new Error('No game');
    return [game.world.heightAt(-70, -108), game.world.heightAt(-52, -112)];
  });
  for (const h of banks) expect(h).toBeGreaterThan(2);
  const sealed = await page.evaluate(() => {
    const g = (window as Host).__BTK__;
    if (!g) throw new Error('No game');
    return [
      [-60, 0],
      [-60, -15],
      [-36, -2],
      [-46, 2],
      [10, 8],
    ].map(([x = 0, y = 0]) => g.physics.raycast([x, y, -124], [0, 0, -1], 5, ['static'])?.userData);
  });
  expect(sealed).toEqual(['divide', 'divide', 'divide', 'divide', 'divide']);
  await openCrossing(page);
  const clear = await page.evaluate(() => {
    const game = (window as Host).__BTK__;
    if (!game) throw new Error('Missing game');
    // A5's walking deck follows this line above the water.
    return [-47, -46, -45].every(
      (x) => !game.physics.raycast([x, 2, -60], [0, 0, -1], 108, ['static']),
    );
  });
  expect(clear).toBe(true);
  await page.keyboard.down('w');
  try {
    await page.waitForFunction(
      () => ((window as Host).__BTK__?.render.camera.position.z ?? 0) < -130,
    );
  } finally {
    await page.keyboard.up('w');
  }
  const arrival = await page.evaluate(() => {
    const game = (window as Host).__BTK__;
    if (!game) throw new Error('No game');
    const { x, y, z } = game.render.camera.position;
    return {
      region: game.world.regionAt([x, y, z]),
      wet: game.world.sampleWater([x, y - 1, z]).submerged,
    };
  });
  expect(arrival).toEqual({ region: 'submerged_ruins', wet: true });
});

test('the split and tapered rock faces draw on opposite sides of the swim', async ({ page }) => {
  test.slow();
  await page.setViewportSize({ width: 480, height: 270 });
  await page.goto('/?debug');
  await page.waitForFunction(() =>
    Boolean((window as Host).__BTK__?.render.scene.getObjectByName('east-blade-rock-1')),
  );
  await page.evaluate(() => {
    const game = (window as Host).__BTK__;
    game?.render.setQuality('low');
    game?.bus.emit('debug:teleport-requested', { position: [-60, 0.25, -132] });
  });
  await page.waitForFunction(
    () => ((window as Host).__BTK__?.render.camera.position.z ?? 0) < -131,
  );
  const result = await page.evaluate(async () => {
    const game = (window as Host).__BTK__;
    if (!game) throw new Error('Missing game');
    const seen = new Set<string>();
    const restore: (() => void)[] = [];
    const { scene, camera } = game.render;
    const point = camera.position.clone(),
      matrix = camera.matrix.clone();
    let west = -Infinity,
      east = Infinity;
    for (const name of ['west-crown', 'east-blade']) {
      for (const level of [0, 1]) {
        const obj = scene.getObjectByName(name + '-rock-' + String(level));
        if (!obj) throw new Error('Missing profile');
        const batch = obj as typeof obj & Pick<InstancedMesh, 'geometry' | 'getMatrixAt' | 'count'>;
        batch.updateWorldMatrix(true, false);
        const pos = batch.geometry.getAttribute('position');
        for (let i = 0; i < batch.count; i++) {
          batch.getMatrixAt(i, matrix);
          matrix.premultiply(batch.matrixWorld);
          for (let j = 0; j < pos.count; j++) {
            point.fromBufferAttribute(pos, j).applyMatrix4(matrix);
            if (name === 'west-crown') west = Math.max(west, point.x);
            else east = Math.min(east, point.x);
          }
        }
        const original = obj.onAfterRender.bind(obj);
        obj.onAfterRender = (...args) => {
          original(...args);
          seen.add(name);
        };
        restore.push(() => {
          obj.onAfterRender = original;
        });
      }
    }
    try {
      for (let i = 0; i < 5; i++) await new Promise(requestAnimationFrame);
      return { drawn: seen.size, west, east };
    } finally {
      for (const off of restore) off();
    }
  });
  expect(result.drawn).toBe(2);
  expect(result.west).toBeLessThan(-65);
  expect(result.east).toBeGreaterThan(-53);
});

test('the first landing joins the controls to the walk and lights lead to the far end', async ({
  page,
}) => {
  test.slow();
  await page.setViewportSize({ width: 320, height: 180 });
  await page.goto('/?debug');
  await page.waitForFunction(() => !!(window as Host).__BTK__);
  await page.evaluate(() => (window as Host).__BTK__?.render.setQuality('low'));
  await openCrossing(page);
  const result = await page.evaluate(async () => {
    const g = (window as Host).__BTK__;
    if (!g) throw new Error('No world');
    const mesh = g.render.scene.getObjectByName('crossing-lights') as InstancedMesh;
    const early = mesh.count;
    const landings = [
      [-29.5, -60],
      [-46, -60],
      [-46, -168],
      [-1, -168],
    ].map(
      ([x = 0, z = 0]) => g.physics.raycast([x, 2.5, z], [0, -1, 0], 1.3, ['static'])?.point[1],
    );
    const start = g.clock.elapsed;
    while (g.clock.elapsed - start < 4.1) await new Promise(requestAnimationFrame);
    return { early, late: mesh.count, capacity: mesh.instanceMatrix.count, landings };
  });
  expect(result.early).toBeLessThan(result.late);
  expect(result.late).toBeLessThanOrEqual(result.capacity);
  for (const y of result.landings) expect(y).toBeCloseTo(1.36, 2);
});
