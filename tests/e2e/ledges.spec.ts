import type { BufferGeometry } from 'three';
import { expect, test } from '@playwright/test';
import { observeStroke } from './hand-motion';
import type { GameServices } from '../../src/contracts';

type Host = Window & {
  __BTK__?: GameServices;
  __BTK_STATUS__?: { ready: boolean };
};

test('climb both basin faces and walk onto the upper landing', async ({ page }) => {
  test.slow();
  await page.setViewportSize({ width: 480, height: 270 });
  await page.goto('/?debug');
  await page.waitForFunction(() => (window as Host).__BTK_STATUS__?.ready);
  await page.evaluate(() => {
    const game = (window as Host).__BTK__;
    if (!game) throw new Error('No game');
    // Check the exact starting position before the next physics step.
    // On a slow first draw several fixed steps can run between browser polls.
    game.clock.setPaused(true);
    game.bus.emit('debug:teleport-requested', { position: [26, 8, 71] });
  });
  try {
    await page.waitForFunction(() => {
      const position = (window as Host).__BTK__?.render.camera.position;
      return position?.x === 26 && position.z === 71;
    });
  } finally {
    await page.evaluate(() => (window as Host).__BTK__?.clock.setPaused(false));
  }
  const faces = await page.evaluate(() => {
    const scene = (window as Host).__BTK__?.render.scene;
    return ['climb_basin_lower', 'climb_basin_upper'].map((name) => {
      const ledge = scene?.getObjectByName(name);
      if (!ledge?.visible || !('geometry' in ledge)) return 0;
      const positions = (ledge.geometry as BufferGeometry).getAttribute('position');
      // The exposed wall recedes at the seams. The central grip remains flush.
      const depths = new Set<number>();
      for (let i = 0; i < positions.count; i++) {
        if (Math.abs(positions.getX(i)) > 0.7 && positions.getZ(i) > 1.5)
          depths.add(positions.getZ(i));
      }
      return depths.size;
    });
  });
  for (const count of faces) expect(count).toBeGreaterThan(10);
  await observeStroke(page, 'climbing');
  await page.keyboard.down('w');
  try {
    await page.waitForFunction(() => {
      const game = (window as Host).__BTK__;
      return game && game.render.camera.position.z < 70.49;
    });
    await page.keyboard.down('Space');
    await page.waitForFunction(() => {
      const game = (window as Host).__BTK__;
      return game && game.render.camera.position.z < 65;
    });
  } finally {
    await page.keyboard.up('Space');
    await page.keyboard.up('w');
  }
  await expect
    .poll(() => page.evaluate(() => (window as Host).__BTK__?.render.camera.position.y))
    .toBeCloseTo(11.75 + 1.62, 1);
  await expect(page.locator('body')).toHaveAttribute('data-stroke', 'seen');
});
