import { expect, test } from '@playwright/test';
import type { GameServices } from '../../src/contracts';

test('the playable basin draws both gloves and switches the fitted tools', async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 360 });
  const file = page.waitForResponse(
    (r) => r.url().includes('/field-kit-') && r.url().endsWith('.glb'),
  );
  await page.goto('/');
  expect((await file).ok()).toBe(true);
  await page.goto('/?debug');
  const parts = () =>
    page.evaluate(async () => {
      const render = (window as Window & { __BTK__?: GameServices }).__BTK__?.render;
      const names = new Set<string>();
      const restore: (() => void)[] = [];
      // Count the submitted parts themselves. Other streamed models can finish
      // decoding between frames, so a change in scene totals is inconclusive.
      render?.scene.traverse((child) => {
        if (!['open-glove', 'grip', 'held-scanner', 'held-receiver'].includes(child.name)) return;
        const original = child.onAfterRender.bind(child);
        child.onAfterRender = (...args) => {
          original(...args);
          if (args[3].hasAttribute('position') && args[3].getAttribute('position').count)
            names.add(child.name);
        };
        restore.push(() => {
          child.onAfterRender = original;
        });
      });
      try {
        for (let frame = 0; frame < 2; frame++)
          await new Promise<number>((resolve) => requestAnimationFrame(resolve));
        return [...names].sort();
      } finally {
        for (const reset of restore) reset();
      }
    });
  await expect.poll(parts, { timeout: 15000 }).toEqual(['grip', 'held-scanner', 'open-glove']);
  await page.keyboard.down('f');
  await expect.poll(parts).toEqual(['grip', 'held-receiver', 'open-glove']);
  await page.keyboard.up('f');
  await expect.poll(parts).toEqual(['grip', 'held-scanner', 'open-glove']);
});
