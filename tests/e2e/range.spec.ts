import { expect, test } from '@playwright/test';
import { FirstPersonController } from '../../src/player/first-person-controller';
import type { GameServices } from '../../src/contracts';

test('walk to a solid, focus, listen and restore the checkpoint', async ({ page }) => {
  await page.goto('/?debug&content=mock');
  const read = () =>
    page.evaluate(() => {
      const game = (window as Window & { __BTK__?: GameServices }).__BTK__;
      return (
        game && {
          z: game.render.camera.position.z,
          records: game.discovery.recordedDiscoveries().map((r) => r.discovery),
        }
      );
    });
  await expect.poll(read).toEqual({ z: 12, records: [] });
  const prompt = page.locator('.interaction-prompt');
  await expect(prompt).toBeHidden();
  await page.keyboard.down('w');
  await expect(prompt).toHaveText('E · listen', { timeout: 15000 });
  await page.keyboard.up('w');
  const z = (await read())?.z;
  expect(z).toBeLessThan(3.5);
  expect(z).toBeGreaterThan(0.4);
  await page.keyboard.press('e');
  await expect(page.locator('.save-controls')).toContainText('Saved on this device');
  const saved = await read();
  await page.reload();
  await expect(page.locator('.save-controls')).toContainText('Local save restored');
  await expect.poll(async () => (await read())?.records).toEqual(['mock_signal_a']);
  // Once A5's controller ships, a missing registration must fail this test.
  if ('saveProvider' in FirstPersonController.prototype) {
    expect((await read())?.z).toBeCloseTo(saved?.z ?? 12, 3);
    await expect(prompt).toBeVisible();
  }
});

test('orbit is explicitly debug-only', async ({ page }) => {
  await page.goto('/?debug&orbit');
  await expect(page.locator('.hud-debug')).toContainText('debug-orbit-camera');
  await expect(page.locator('.interaction-prompt')).toHaveCount(0);
  await page.goto('/?orbit');
  await expect(page.locator('.interaction-prompt')).toHaveCount(1);
});
