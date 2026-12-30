import { expect, test } from './play';
import type { GameServices } from '../../src/contracts';

type DebugWindow = Window & { __BTK__?: GameServices };

test('walk across the basin seam and restore on streamed ground', async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 360 });
  const read = () =>
    page.evaluate(() => {
      const game = (window as DebugWindow).__BTK__;
      if (!game) return null;
      const { x, y, z } = game.render.camera.position;
      const ground = game.world.heightAt(x, z);
      return { x, z, eye: ground === null ? null : y - ground, spawn: game.world.spawnPoint() };
    });
  await page.goto('/?debug');
  await expect.poll(read, { timeout: 90000 }).toMatchObject({
    spawn: [16, expect.closeTo(8, 1), 80],
    x: expect.closeTo(16, 2),
    z: expect.closeTo(80, 2),
  });
  await page.keyboard.down('a');
  try {
    await page.waitForFunction(
      () => {
        const game = (window as DebugWindow).__BTK__;
        return game && game.render.camera.position.x < -2;
      },
      undefined,
      { timeout: 0 },
    );
  } finally {
    await page.keyboard.up('a');
  }
  // Flush both interpolation samples after key-up before freezing the camera.
  await page.evaluate(async () => {
    const game = (window as DebugWindow).__BTK__;
    if (!game) throw new Error('Missing player');
    const released = game.clock.elapsed;
    while (game.clock.elapsed - released < 0.1)
      await new Promise<void>((resolve) =>
        requestAnimationFrame(() => {
          resolve();
        }),
      );
  });
  await page.keyboard.press('Escape');
  const saved = await read();
  expect(saved?.x).toBeLessThan(-2);
  expect(saved?.eye).toBeCloseTo(1.62, 1);
  await page.getByRole('button', { name: 'Saves', exact: true }).click();
  await page.getByText('Save now').click();
  await expect(page.locator('.save-controls')).toContainText('Saved on this device');
  // Verify that the destination tile is requested again on a cold restore.
  let fetched = false;
  await page.route('**/land_w1_s0.bin', async (route) => {
    fetched = true;
    await route.continue();
  });
  await page.reload();
  await expect(page.locator('.save-controls')).toContainText('Local save restored', {
    timeout: 90000,
  });
  expect(fetched).toBe(true);
  // The rest of the game still loads after the save has been read.
  await expect.poll(read, { timeout: 90000 }).toMatchObject({
    x: expect.closeTo(saved?.x ?? 16, 1),
    z: expect.closeTo(saved?.z ?? 80, 1),
    eye: expect.closeTo(1.62, 1),
  });

  // Teleport back to the start through the same ground preparation used on restore.
  await page.evaluate(() => {
    const game = (window as DebugWindow).__BTK__;
    if (!game) throw new Error('Missing player');
    game.bus.emit('debug:teleport-requested', { position: game.world.spawnPoint() });
  });
  await expect.poll(read).toMatchObject({
    x: expect.closeTo(16, 2),
    z: expect.closeTo(80, 2),
    eye: expect.closeTo(1.62, 1),
  });

  await page.goto('/?debug&range');
  await expect.poll(read).toMatchObject({ z: expect.closeTo(12, 3) });
  await expect(page.locator('.save-controls')).toContainText('Autosaves');
});
