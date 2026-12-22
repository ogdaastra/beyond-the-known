import { expect, test } from '@playwright/test';
import type { GameServices } from '../../src/contracts';
type Host = Window & { __BTK__?: GameServices };

test('default journal keeps separate land and underwater field scans after reload', async ({
  page,
}) => {
  test.slow();
  await page.setViewportSize({ width: 640, height: 360 });
  await page.goto('/?debug');
  await page.waitForFunction(() => Boolean((window as Host).__BTK__));
  await expect(page.locator('.save-controls')).toContainText('Autosaves');
  const go = async (x: number, y: number, z: number) => {
    await page.evaluate(
      ([x, y, z]: [number, number, number]) =>
        (window as Host).__BTK__?.bus.emit('debug:teleport-requested', { position: [x, y, z] }),
      [x, y, z] as [number, number, number],
    );
    await page.waitForFunction((x) => (window as Host).__BTK__?.render.camera.position.x === x, x);
  };
  const count = () =>
    page.evaluate(() => (window as Host).__BTK__?.discovery.recordedDiscoveries().length);
  const arc = () =>
    page.evaluate(() => {
      const root = (window as Host).__BTK__?.render.scene.getObjectByName('scan-feedback');
      const fill = root?.getObjectByName('scan-progress') as
        { geometry: { drawRange: { count: number } } } | undefined;
      return root?.visible ? fill?.geometry.drawRange.count : 0;
    });
  const scan = async (n: number) => {
    await expect(page.locator('.interaction-prompt')).toHaveText('Hold Q · scan');
    await expect.poll(arc).toBe(0);
    await page.keyboard.down('q');
    await expect.poll(arc).toBeGreaterThan(0);
    // Scanning follows simulation time, which can lag wall time on software WebGL.
    // The notice stays up for four wall seconds, so look for it while the scan finishes.
    await Promise.all([
      expect.poll(count, { timeout: 60000 }).toBe(n),
      expect(page.locator('.hud-notifications')).toContainText('New journal entry', {
        timeout: 60000,
      }),
    ]);
    await expect.poll(arc).toBe(64 * 6);
    const bubbles = page.locator('.dive-confirmation circle');
    await expect(bubbles).toHaveCount(6);
    if (n === 2) await expect(bubbles.first()).toBeVisible();
    else await expect(bubbles.first()).toBeHidden();
    await page.keyboard.up('q');
    await expect.poll(arc).toBe(0);
  };
  await go(24, 9, 87);
  await scan(1);
  await expect(page.locator('.save-controls')).toContainText('Saved on this device');
  await go(-18, -1.4, -6);
  await page.locator('#game-canvas').click();
  await page.waitForFunction(() => document.pointerLockElement !== null);
  await page.keyboard.down('c');
  const submerged = () => {
    const g = (window as Host).__BTK__;
    if (!g) return false;
    const { x, y, z } = g.render.camera.position;
    return g.world.sampleWater([x, y, z]).submerged;
  };
  // Sample each animation frame in the browser. A busy software renderer may
  // need more than the default five wall seconds to advance the dive.
  await page.waitForFunction(submerged, undefined, { timeout: 60000 });
  await page.evaluate(() => {
    const game = (window as Host).__BTK__;
    if (!game) throw new Error('No player');
    const { rotation } = game.render.camera;
    document.dispatchEvent(
      new MouseEvent('mousemove', {
        movementX: Math.round((rotation.y + Math.PI / 4) / 0.002),
        movementY: Math.round((rotation.x + 0.16) / 0.002),
      }),
    );
  });
  await page.evaluate(() => {
    const g = (window as Host).__BTK__;
    if (!g) throw new Error('No game');
    g.bus.on('audio:cue', ({ cue }) => {
      if (cue === 'water_current') document.body.dataset['softCue'] = 'yes';
    });
    const off = g.bus.on('save:completed', () => {
      off();
      document.body.dataset['saved'] = 'yes';
    });
  });
  await scan(2);
  expect(await page.evaluate(submerged)).toBe(true);
  await page.keyboard.up('c');
  await expect(page.locator('body')).toHaveAttribute('data-soft-cue', 'yes');
  await page.waitForFunction(() => document.body.dataset['saved'] === 'yes');
  await page.reload();
  await page.waitForFunction(() => Boolean((window as Host).__BTK__));
  await expect(page.locator('.save-controls')).toContainText('Local save restored');
  await expect.poll(count).toBe(2);
});
