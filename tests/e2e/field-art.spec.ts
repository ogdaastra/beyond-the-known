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
    page.evaluate(() => {
      const names: string[] = [];
      const render = (window as Window & { __BTK__?: GameServices }).__BTK__?.render;
      render?.scene.traverseVisible((child) => {
        const part: { name: string; geometry?: { attributes: { position?: { count: number } } } } =
          child;
        if (
          ['open-glove', 'grip', 'held-scanner', 'held-receiver'].includes(part.name) &&
          part.geometry?.attributes.position?.count
        )
          names.push(part.name);
      });
      return names.sort();
    });
  await expect.poll(parts, { timeout: 15000 }).toEqual(['grip', 'held-scanner', 'open-glove']);
  await page.keyboard.down('f');
  await expect.poll(parts).toEqual(['grip', 'held-receiver', 'open-glove']);
  await page.keyboard.up('f');
  await expect.poll(parts).toEqual(['grip', 'held-scanner', 'open-glove']);
});
