import { test, expect } from '@playwright/test';
import type { GameServices } from '../../src/contracts';

test('default vegetation follows the game clock and respects reduced motion', async ({ page }) => {
  test.slow();
  await page.setViewportSize({ width: 480, height: 270 });
  for (const preference of ['no-preference', 'reduce'] as const) {
    await page.emulateMedia({ reducedMotion: preference });
    await page.goto('/?debug');
    // Both patches stream separately after the debug services become available.
    await page.waitForFunction(() => {
      let batches = 0;
      (window as Window & { __BTK__?: GameServices }).__BTK__?.render.scene.traverseVisible(
        (child) => {
          if (child.name.startsWith('coastal-')) batches++;
        },
      );
      return batches >= 4;
    });
    const observed = await page.evaluate(async () => {
      const game = (window as Window & { __BTK__?: GameServices }).__BTK__;
      if (!game) throw new Error('No game');
      const batches: { array: Float32Array; version: number }[] = [];
      game.render.scene.traverseVisible((child) => {
        if (child.name.startsWith('coastal-') && 'instanceMatrix' in child)
          batches.push(child.instanceMatrix as { array: Float32Array; version: number });
      });
      const tilt = () => batches.map((b) => b.array[4]);
      const next = () => new Promise<number>((resolve) => requestAnimationFrame(resolve));
      await next();
      const before = tilt();
      for (let i = 0; i < 5; i++) await next();
      const after = tilt();
      game.clock.setPaused(true);
      try {
        await next();
        const uploads = batches.map((b) => b.version);
        for (let i = 0; i < 3; i++) await next();
        return {
          count: batches.length,
          moved: after.some((v, i) => v !== before[i]),
          paused: batches.every((b, i) => b.version === uploads[i]),
        };
      } finally {
        game.clock.setPaused(false);
      }
    });
    expect(observed.count).toBeGreaterThan(0);
    expect(observed.paused).toBe(true);
    expect(observed.moved).toBe(preference === 'no-preference');
  }
});
