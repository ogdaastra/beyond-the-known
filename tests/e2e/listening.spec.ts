import { expect, test } from './play';
import type { GameServices } from '../../src/contracts';

type Host = Window & { __BTK__?: GameServices };

test('a focused receiver hold records once in the default journal', async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 360 });
  await page.goto('/?debug');
  await page.waitForFunction(() => Boolean((window as Host).__BTK__));
  await expect(page.locator('.save-controls')).toContainText('Autosaves');
  const count = () =>
    page.evaluate(() => (window as Host).__BTK__?.discovery.recordedDiscoveries().length);
  // One step south of something that can be heard, facing it.
  const at = await page.evaluate(() => {
    const game = (window as Host).__BTK__;
    const site = game?.content.bundle.discoveries.find(({ id }) => id === 'basin_west_ridge_vent');
    const place = site?.location?.position;
    if (!game || !place) throw new Error('No site');
    const [x, y, z] = [place[0], place[1], place[2] + 2.2];
    game.bus.emit('debug:teleport-requested', { position: [x, y, z] });
    return z;
  });
  await page.waitForFunction(
    (z) => Math.abs(((window as Host).__BTK__?.render.camera.position.z ?? 0) - z) < 0.2,
    at,
  );
  await expect(page.locator('.interaction-prompt')).toHaveText('Hold Q · Scan');
  expect(await count()).toBe(0);
  await page.keyboard.down('f');
  await expect.poll(count, { timeout: 60000 }).toBe(1);
  await expect(page.locator('.save-controls')).toContainText('Saved on this device');
  await page.keyboard.up('f');
  // It is in the PDA now, so there is nothing left to scan here, and holding the key does nothing.
  await expect(page.locator('.interaction-prompt')).not.toContainText('Scan');
  await page.keyboard.down('q');
  await page.waitForTimeout(400);
  await expect(page.locator('.interaction-prompt')).not.toContainText('Scan');
  await page.keyboard.up('q');
  expect(await count()).toBe(1);
});
