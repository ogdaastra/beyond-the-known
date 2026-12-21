import { expect, test, type Page } from '@playwright/test';
import type { GameServices, Vec3 } from '../../src/contracts';

type Host = Window & { __BTK__?: GameServices };

async function enter(page: Page, address = '/?debug') {
  await page.goto(address);
  await page.waitForFunction(() => Boolean((window as Host).__BTK__));
  await page.locator('#game-canvas').click();
  await page.waitForFunction(() => !!document.pointerLockElement);
}

// Skip the walk between places, as in journey.spec. Items, recipes and saves only change
// through the controls that a player has.
const ground = (page: Page, x: number, z: number) =>
  page.evaluate(([x, z]) => (window as Host).__BTK__?.world.heightAt(x, z) ?? NaN, [x, z] as const);

async function site(page: Page, x: number, z: number) {
  await face(
    page,
    [x - 1.7, (await ground(page, x - 1.7, z)) + 0.1, z],
    [x, (await ground(page, x, z)) + 0.45, z],
  );
}

async function face(page: Page, stand: Vec3, target: Vec3) {
  await page.evaluate((position) => {
    (window as Host).__BTK__?.bus.emit('debug:teleport-requested', { position });
  }, stand);
  await page.waitForFunction(([x, , z]) => {
    const p = (window as Host).__BTK__?.render.camera.position;
    return !!p && Math.hypot(p.x - x, p.z - z) < 0.2;
  }, stand);
  await page.evaluate(async ([x, y, z]) => {
    for (let i = 0; i < 12; i++) await new Promise(requestAnimationFrame);
    const camera = (window as Host).__BTK__?.render.camera;
    if (!camera) throw new Error('No camera');
    const { position: p, rotation: r } = camera;
    document.dispatchEvent(
      new MouseEvent('mousemove', {
        movementX: Math.round((r.y - Math.atan2(p.x - x, p.z - z)) / 0.002),
        movementY: Math.round((r.x - Math.atan2(y - p.y, Math.hypot(x - p.x, z - p.z))) / 0.002),
      }),
    );
  }, target);
}

const prompt = (page: Page) => page.locator('.interaction-prompt');
const feed = (page: Page) => page.locator('.item-feed');
const menu = (page: Page) => page.locator('.kit-menu');

/** Stand beside an authored site and hold the key until the haul arrives. */
async function gather(page: Page, x: number, z: number, name: RegExp, haul: RegExp) {
  await site(page, x, z);
  await expect(prompt(page)).toContainText(name);
  await page.keyboard.down('e');
  await expect(feed(page)).toContainText(haul, { timeout: 15000 });
  await page.keyboard.up('e');
  await expect(prompt(page)).toBeHidden();
}

async function make(page: Page, name: string) {
  await menu(page).getByRole('button', { name, exact: false }).first().click();
  await menu(page).getByRole('button', { name: 'Make', exact: true }).click();
  await expect(menu(page).getByRole('status')).toContainText('made', { timeout: 15000 });
}

test('materials become a tool that opens new ground, and all of it is kept', async ({ page }) => {
  test.setTimeout(180000);
  await page.setViewportSize({ width: 640, height: 360 });
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await enter(page);

  // The hard crystal asks for something the player does not have yet.
  await site(page, 45.9, 73.1);
  await expect(prompt(page)).toContainText('needs a Survey pick');
  await expect(prompt(page)).toHaveAttribute('data-blocked', '');

  await gather(page, 19.4, 72.6, /Gather Horn plant/i, /Horn fibre/i);
  await gather(page, 7.2, 92.7, /Gather Iron slate/i, /Iron slate/i);
  await gather(page, 5.9, 93.9, /Gather Iron slate/i, /4 in pack|of/i);

  await face(page, [27.9, 8.3, 85.2], [29.7, 9.4, 85.2]);
  await expect(prompt(page)).toContainText('Fabricator');
  await page.keyboard.press('e');
  await expect(menu(page)).toBeVisible();
  await expect(page.locator('.pause-menu')).toBeHidden();
  await make(page, 'Horn cord');
  await make(page, 'Alloy plate');
  await make(page, 'Survey pick');
  await menu(page).getByRole('tab', { name: 'Pack' }).click();
  await menu(page).getByRole('button', { name: 'Survey pick' }).first().click();
  await menu(page).getByRole('button', { name: 'Fit', exact: true }).click();
  await page.keyboard.press('Escape');
  await expect(menu(page)).toBeHidden();
  await expect(page.locator('.pause-menu')).toBeHidden();
  if (!(await page.evaluate(() => !!document.pointerLockElement)))
    await page.locator('#game-canvas').click();
  await page.waitForFunction(() => !!document.pointerLockElement);

  // Same crystal, new answer.
  await gather(page, 45.9, 73.1, /Gather Clear spar/i, /Clear spar/i);

  await page.evaluate(() => {
    const saved = new Promise((resolve) =>
      (window as Host).__BTK__?.bus.on('save:completed', resolve),
    );
    (window as Host).__BTK__?.bus.emit('save:requested', { reason: 'manual' });
    return saved;
  });
  await enter(page);
  await page.keyboard.press('i');
  await expect(menu(page)).toBeVisible();
  await expect(menu(page).getByRole('button', { name: /Clear spar/ })).toBeVisible();
  await expect(menu(page).getByRole('button', { name: 'Survey pick' })).toHaveCount(1);
  await page.keyboard.press('i');
  await expect(menu(page)).toBeHidden();
  // The worked site is still resting after the reload.
  await site(page, 45.9, 73.1);
  await expect(prompt(page)).toBeHidden();
  expect(errors).toEqual([]);
});
