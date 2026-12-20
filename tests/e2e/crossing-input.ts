import type { Page } from '@playwright/test';
import { entityId, type GameServices } from '../../src/contracts';

// Use the same registered controls as the input journey. Keep the save,
// collision and mechanism listeners active for all crossing checks.
export async function openCrossing(page: Page) {
  const controls = [2, 3, 3].map((i) => entityId('basin_control_' + String(i)));
  await page.evaluate((targets) => {
    const g = (window as Window & { __BTK__?: GameServices }).__BTK__;
    if (!g) throw new Error('No game');
    for (const target of targets) g.bus.emit('interaction:performed', { target, verb: 'use' });
  }, controls);
  await page.waitForFunction(
    () =>
      (window as Window & { __BTK__?: GameServices }).__BTK__?.render.scene.getObjectByName(
        'divide-shutter',
      )?.visible === false,
  );
}
