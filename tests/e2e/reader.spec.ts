import { test, expect } from '@playwright/test';
import type { GameServices, DiscoveryId } from '../../src/contracts';

test('a recorded moment pages and replays without interrupting mouse look', async ({ page }) => {
  test.slow();
  await page.setViewportSize({ width: 800, height: 500 });
  await page.goto('/?debug');
  await page.waitForFunction(() =>
    Boolean((window as Window & { __BTK__?: GameServices }).__BTK__),
  );
  await page.keyboard.press('F3');
  await page.locator('#game-canvas').click();
  await page.waitForFunction(() => !!document.pointerLockElement);
  await page.evaluate(() => {
    const game = (window as Window & { __BTK__?: GameServices }).__BTK__;
    const record = game?.content.bundle.discoveries.find(
      (d) => d.location?.position[0] === 24 && d.location.position[2] === 84,
    );
    if (!record || !game?.discovery.record(record.id as DiscoveryId)) throw new Error('No record');
  });
  const reader = page.locator('.story-reader');
  await expect(reader).toBeVisible();
  await expect(reader.locator('.story-caption')).not.toBeEmpty();
  const start = await reader.locator('p').textContent();
  await page.keyboard.press('r');
  await expect(reader.locator('p')).not.toHaveText(start ?? '');
  const count = await reader.locator('i').count();
  for (let i = 1; i < count; i++) await page.keyboard.press('r');
  await expect(reader).toBeHidden();
  await page.keyboard.press('r');
  await expect(reader.locator('strong')).toContainText('Replay');
  expect(await page.evaluate(() => !!document.pointerLockElement)).toBe(true);
  await page.keyboard.press('j');
  await expect(reader).toBeHidden();
});
