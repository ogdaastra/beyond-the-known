import { test, expect } from '@playwright/test';
import type { GameServices } from '../../src/contracts';
type Host = Window & { __BTK__?: GameServices };

test('the default dive draws a rooted garden and suspended particles', async ({ page }) => {
  test.slow();
  await page.setViewportSize({ width: 540, height: 304 });
  await page.goto('/?debug');
  await page.waitForFunction(() => (window as Host).__BTK__?.world.heightAt(-68, -44) === -20);
  await page.evaluate(() =>
    (window as Host).__BTK__?.bus.emit('debug:teleport-requested', { position: [-70, -19.4, -41] }),
  );
  await expect
    .poll(
      () =>
        page.evaluate(async () => {
          const g = (window as Host).__BTK__;
          if (!g) return [];
          const names = new Set<string>();
          const reset: (() => void)[] = [];
          for (const name of ['shelf-funnels', 'shelf-drift']) {
            const child = g.render.scene.getObjectByName(name);
            if (!child) continue;
            const original = child.onAfterRender.bind(child);
            child.onAfterRender = (...args) => {
              original(...args);
              if (!('count' in child) || Number(child.count) > 0) names.add(name);
            };
            reset.push(() => {
              child.onAfterRender = original;
            });
          }
          try {
            for (let i = 0; i < 3; i++)
              await new Promise<number>((resolve) => requestAnimationFrame(resolve));
            return [...names].sort();
          } finally {
            for (const fn of reset) fn();
          }
        }),
      { timeout: 60000 },
    )
    .toEqual(['shelf-drift', 'shelf-funnels']);
});
