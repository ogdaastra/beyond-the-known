import { openCrossing } from '../e2e/crossing-input';
import { expect, test } from '@playwright/test';
import type { GameServices } from '../../src/contracts';

type Host = Window & { __BTK__?: GameServices };

test('reach the next region from the spawn with the crossing open by walking and swimming', async ({
  page,
}) => {
  await page.setViewportSize({ width: 240, height: 135 });
  await page.goto('/?debug');
  await page.waitForFunction(() => !!(window as Host).__BTK__);
  await expect(page.locator('.save-controls')).toContainText('Autosaves');
  await page.evaluate(() => (window as Host).__BTK__?.render.setQuality('low'));
  await openCrossing(page);
  // Pass the windbreak on its south side, then follow the graded bank.
  await page.keyboard.down('a');
  await page.waitForFunction(() => ((window as Host).__BTK__?.render.camera.position.x ?? 16) < 0);
  await page.keyboard.up('a');
  await page.keyboard.down('w');
  await page.waitForFunction(() => ((window as Host).__BTK__?.render.camera.position.z ?? 80) < 74);
  await page.keyboard.up('w');
  await page.keyboard.down('Shift');
  await page.keyboard.down('a');
  try {
    await page.waitForFunction(
      () => ((window as Host).__BTK__?.render.camera.position.x ?? 0) < -58,
      null,
      { timeout: 120000 },
    );
  } finally {
    await page.keyboard.up('a');
    await page.keyboard.up('Shift');
  }
  await page.keyboard.down('w');
  try {
    await page.waitForFunction(
      () => ((window as Host).__BTK__?.render.camera.position.z ?? 100) < 60,
      null,
      { timeout: 90000 },
    );
    await page.keyboard.down('Space');
    try {
      await page.waitForFunction(
        () => ((window as Host).__BTK__?.render.camera.position.z ?? 0) < -124,
        null,
        { timeout: 0 },
      );
    } finally {
      await page.keyboard.up('Space');
    }
    await page.keyboard.down('c');
    try {
      await expect(page.locator('.hud-notifications')).toContainText('Low tones deepen.', {
        timeout: 30000,
      });
      const arrival = await page.evaluate(() => {
        const game = (window as Host).__BTK__;
        if (!game) throw new Error('Missing world');
        const p = game.render.camera.position.toArray();
        return { region: game.world.regionAt(p), wet: game.world.sampleWater(p).submerged };
      });
      expect(arrival).toEqual({ region: 'submerged_ruins', wet: true });
    } finally {
      await page.keyboard.up('c');
    }
  } finally {
    await page.keyboard.up('w');
  }
});
