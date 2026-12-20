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
  test.setTimeout(300000);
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
  await expect(page.locator('.survey-gear')).toContainText('Dive lamp');
  await enter(page);
  await aim(page, [24, 8.9, 84]);
  await page.keyboard.down('q');
  await expect(reader).toHaveAttribute('data-replay', 'true', { timeout: 15000 });
  await page.keyboard.up('q');
  async function observe(id: string) {
    const site = await page.evaluate((id) => {
      const entry = (window as Host).__BTK__?.content.bundle.discoveries.find((d) => d.id === id);
      if (!entry?.location) throw new Error('Missing field site');
      return { point: entry.location.position, trigger: entry.trigger };
    }, id);
    const [x, y, z] = site.point;
    await approach(page, [
      x,
      y + (y < -4 ? 1.25 : 0),
      z + (site.trigger === 'proximity' ? 0 : 2.25),
    ]);
    const key = site.trigger === 'listen' ? 'f' : site.trigger === 'scan' ? 'q' : 'e';
    if (site.trigger !== 'proximity') {
      await aim(page, [x, y + 0.9, z]);
      await expect(page.locator('.interaction-prompt')).toContainText(site.trigger, {
        timeout: 12000,
      });
      await page.keyboard.down(key);
    }
    try {
      await page.waitForFunction(
        (id) =>
          (window as Host).__BTK__?.discovery.recordedDiscoveries().some((r) => r.discovery === id),
        id,
        { timeout: 15000 },
      );
    } finally {
      if (site.trigger !== 'proximity') await page.keyboard.up(key);
    }
    await expect(reader).toHaveAttribute(
      'data-kind',
      key === 'f' ? 'listen' : site.trigger === 'read' ? 'read' : 'witness',
    );
  }
  for (const id of [
    'basin_split_blade_arches',
    'basin_dry_channels',
    'basin_subterranean_hum',
    'basin_radial_tide_pools',
    'basin_chime_shell_echo',
    'basin_uncorroded_alloy',
    'basin_coastal_glyphs',
  ])
    await observe(id);
  await expect(goal).toHaveAttribute('data-goal', 'compare_shore');
  await expect(page.locator('.survey-gear')).toContainText('Air reserve');
  await page.keyboard.down('f');
  await expect(page.locator('.field-bearing')).toBeVisible();
  await page.keyboard.up('f');
});
