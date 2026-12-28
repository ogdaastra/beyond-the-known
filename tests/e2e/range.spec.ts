import { enterGame } from '../enter-game';
import { expect, test } from './play';
import type { GameServices } from '../../src/contracts';

test('walk to a solid, focus, listen and restore the checkpoint', async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 360 });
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
  await expect.poll(read, { timeout: 90000 }).toEqual({
    z: expect.closeTo(12, 3),
    records: [],
  });
  const prompt = page.locator('.interaction-prompt');
  await expect(prompt).toBeHidden();
  const start = await page.evaluate(
    () => (window as Window & { __BTK__?: GameServices }).__BTK__?.clock.elapsed ?? 0,
  );
  await page.keyboard.down('w');
  try {
    // The fixed-step loop caps catch-up on slow frames. Bound the walk in game seconds.
    await page.waitForFunction(
      (started) => {
        const game = (window as Window & { __BTK__?: GameServices }).__BTK__;
        if (game && game.clock.elapsed - started > 10) throw new Error('Walk stalled');
        return game && game.render.camera.position.z < 3;
      },
      start,
      { timeout: 0 },
    );
    await expect(prompt).toHaveText('E · Listen');
    await expect(prompt).toBeVisible();
  } finally {
    await page.keyboard.up('w');
  }
  // They take a moment to come to a stop, and lean a little towards what they reach for.
  const settle = async () => {
    let z = 12;
    await expect
      .poll(async () => {
        const before = z;
        z = (await read())?.z ?? 12;
        return Math.abs(z - before);
      })
      .toBeLessThan(0.0001);
    return z;
  };
  const z = await settle();
  expect(z).toBeLessThan(3.5);
  expect(z).toBeGreaterThan(0.4);
  await page.keyboard.press('e');
  await expect(page.locator('.save-controls')).toContainText('Saved on this device');
  const saved = await settle();
  await page.reload();
  await expect(page.locator('.save-controls')).toContainText('Local save restored');
  await expect.poll(async () => (await read())?.records).toEqual(['mock_signal_a']);
  expect((await read())?.z).toBeCloseTo(saved, 3);
  await expect(prompt).toBeVisible();

  // The same solid still supports the secondary action after a checkpoint reload.
  await page.keyboard.down('q');
  try {
    await expect
      .poll(async () => (await read())?.records, { timeout: 60000 })
      .toEqual(['mock_signal_a', 'mock_symbol_a']);
  } finally {
    await page.keyboard.up('q');
  }
  await expect(page.locator('.save-controls')).toContainText('Saved on this device');
  await page.reload();
  await expect
    .poll(async () => (await read())?.records)
    .toEqual(['mock_signal_a', 'mock_symbol_a']);
  await expect(prompt).toHaveText('E · Listen');
});

test('orbit is explicitly debug-only', async ({ page }) => {
  await page.goto('/?debug&orbit');
  // Circling at its own height, with nobody at the controls. The debug readout lists only the six
  // slowest systems, and this is hardly ever one of them.
  const camera = () =>
    page.evaluate(() => {
      const { x, y } = (window as Window & { __BTK__?: GameServices }).__BTK__?.render.camera
        .position ?? { x: 0, y: 0 };
      return { x, y };
    });
  await expect.poll(async () => (await camera()).y, { timeout: 30_000 }).toBe(9);
  const { x } = await camera();
  await expect.poll(async () => (await camera()).x).not.toBe(x);
  await expect(page.locator('.interaction-prompt')).toHaveCount(0);
  await page.goto('/?orbit');
  await enterGame(page);
  await expect(page.locator('.interaction-prompt')).toHaveCount(1);
});
