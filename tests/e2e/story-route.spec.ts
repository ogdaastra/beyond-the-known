import { expect, test, type Page } from '@playwright/test';
import type { GameServices, Vec3 } from '../../src/contracts';

type Host = Window & { __BTK__?: GameServices };

async function enter(page: Page) {
  await page.waitForFunction(() => Boolean((window as Host).__BTK__));
  await page.locator('#game-canvas').click();
  await page.waitForFunction(() => !!document.pointerLockElement);
}

// Skip travel between sites as in journey.spec. Never write journal or puzzle state.
async function approach(page: Page, position: Vec3) {
  await page.evaluate((position) => {
    const game = (window as Host).__BTK__;
    if (!game) throw new Error('No game');
    const [x, y, z] = position;
    game.bus.emit('debug:teleport-requested', {
      position: [x, Math.max(y, game.world.heightAt(x, z) ?? y), z],
    });
  }, position);
  await page.waitForFunction(([x, , z]) => {
    const p = (window as Host).__BTK__?.render.camera.position;
    if (!p) return false;
    return Math.hypot(p.x - x, p.z - z) < 0.15;
  }, position);
}

async function aim(page: Page, point: Vec3) {
  await page.evaluate(async ([x, y, z]) => {
    for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame);
    const camera = (window as Host).__BTK__?.render.camera;
    if (!camera) throw new Error('No camera');
    const { position: p, rotation: r } = camera;
    document.dispatchEvent(
      new MouseEvent('mousemove', {
        movementX: Math.round((r.y - Math.atan2(p.x - x, p.z - z)) / 0.002),
        movementY: Math.round((r.x - Math.atan2(y - p.y, Math.hypot(x - p.x, z - p.z))) / 0.002),
      }),
    );
  }, point);
}

test('field investigation advances through play and resumes at the next question', async ({
  page,
}) => {
  test.setTimeout(100000);
  await page.setViewportSize({ width: 640, height: 360 });
  await page.goto('/?debug');
  await enter(page);
  const goal = page.locator('.field-goal');
  await expect(goal).toHaveAttribute('data-goal', 'basin_silent_craft');
  await approach(page, [24, 8, 86.25]);
  await aim(page, [24, 8.9, 84]);
  await expect(page.locator('.interaction-prompt')).toContainText('scan');
  await page.keyboard.down('q');
  await expect(goal).toHaveAttribute('data-goal', 'basin_split_blade_arches', { timeout: 15000 });
  await page.keyboard.up('q');
  const reader = page.locator('.field-reader');
  await expect(reader).toHaveAttribute('data-kind', 'witness');
  await expect(reader.locator('p')).not.toBeEmpty();
  await expect(page.locator('.save-controls')).toContainText('Saved on this device');
  await page.reload();
  await expect(goal).toHaveAttribute('data-goal', 'basin_split_blade_arches', { timeout: 30000 });
  await expect(reader).toBeHidden();
  await enter(page);
  await aim(page, [24, 8.9, 84]);
  await page.keyboard.down('q');
  await expect(reader).toHaveAttribute('data-replay', 'true', { timeout: 15000 });
  await page.keyboard.up('q');
});
