import { expect, test } from '@playwright/test';
import { observeStroke } from './hand-motion';
import type { GameServices } from '../../src/contracts';

type Host = Window & { __BTK__?: GameServices };

test('dive, hover in open water and swim back up in the default basin', async ({ page }) => {
  test.slow();
  await page.setViewportSize({ width: 480, height: 270 });
  await page.goto('/?debug');
  await page.waitForFunction(() => !!(window as Host).__BTK__);
  await page.evaluate(() =>
    (window as Host).__BTK__?.bus.emit('debug:teleport-requested', { position: [-48, -1.4, -32] }),
  );
  await page.waitForFunction(() => (window as Host).__BTK__?.render.camera.position.x === -48);
  await observeStroke(page, 'diving');
  await page.keyboard.down('c');
  await page.waitForFunction(
    () => ((window as Host).__BTK__?.render.camera.position.y ?? 0) < -1.5,
  );
  await page.keyboard.up('c');
  const drift = await page.evaluate(async () => {
    const game = (window as Host).__BTK__;
    if (!game) throw new Error('Missing game');
    const {
      clock,
      render: { camera },
      world,
    } = game;
    const start = clock.elapsed;
    const frame = () => new Promise<number>((resolve) => requestAnimationFrame(resolve));
    while (clock.elapsed - start < 0.15) await frame();
    const { x, y, z } = camera.position;
    const floor = world.heightAt(x, z);
    if (floor === null || y - floor < 2) throw new Error('Expected open water below player');
    let max = 0;
    while (clock.elapsed - start < 2) {
      await frame();
      max = Math.max(max, Math.abs(camera.position.y - y));
    }
    return max;
  });
  expect(drift).toBeLessThan(0.01);
  await page.keyboard.down('Space');
  await page.waitForFunction(() => ((window as Host).__BTK__?.render.camera.position.y ?? 0) > 0.1);
  await page.keyboard.up('Space');
  await expect(page.locator('body')).toHaveAttribute('data-stroke', 'seen');
});
