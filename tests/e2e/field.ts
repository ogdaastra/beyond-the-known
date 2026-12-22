import { expect, type Page } from '@playwright/test';
import type { GameServices, Vec3 } from '../../src/contracts';

export type Host = Window & { __BTK__?: GameServices };

export async function enter(page: Page, address = '/?debug') {
  await page.goto(address);
  await page.waitForFunction(() => Boolean((window as Host).__BTK__));
  await page.locator('#game-canvas').click();
  await page.waitForFunction(() => !!document.pointerLockElement);
}

/** What an animal does is the same on every setting, and Low draws several times faster here. */
export const drawLess = (page: Page) =>
  page.evaluate(() => (window as Host).__BTK__?.render.setQuality('low'));

// Skip the walk between places, as in journey.spec. Items, recipes and saves only change
// through the controls that a player has.
export const ground = (page: Page, x: number, z: number) =>
  page.evaluate(([x, z]) => (window as Host).__BTK__?.world.heightAt(x, z) ?? NaN, [x, z] as const);

export async function site(page: Page, x: number, z: number) {
  await face(
    page,
    [x - 1.7, (await ground(page, x - 1.7, z)) + 0.1, z],
    [x, (await ground(page, x, z)) + 0.45, z],
  );
}

export async function face(page: Page, stand: Vec3, target: Vec3) {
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

export const prompt = (page: Page) => page.locator('.interaction-prompt');
export const feed = (page: Page) => page.locator('.item-feed');
export const menu = (page: Page) => page.locator('.kit-menu');

/** Let the game run for a while by its own clock, which a slow machine moves more slowly. */
export const pass = async (page: Page, seconds: number) => {
  const until = await page.evaluate(
    (seconds) => ((window as Host).__BTK__?.clock.elapsed ?? 0) + seconds,
    seconds,
  );
  await page.waitForFunction(
    (until) => ((window as Host).__BTK__?.clock.elapsed ?? 0) >= until,
    until,
  );
};

/** Stand beside an authored site and hold the key until the haul arrives. */
export async function gather(page: Page, x: number, z: number, name: RegExp, haul: RegExp) {
  await site(page, x, z);
  await expect(prompt(page)).toContainText(name);
  await page.keyboard.down('e');
  await expect(feed(page)).toContainText(haul, { timeout: 60000 });
  await page.keyboard.up('e');
  await expect(prompt(page)).toBeHidden();
}

export async function make(page: Page, name: string) {
  await menu(page).getByRole('button', { name, exact: false }).first().click();
  await menu(page).getByRole('button', { name: 'Make', exact: true }).click();
  await expect(menu(page).getByRole('status')).toContainText('made', { timeout: 60000 });
}

/** Save as the pause menu does, and wait until it is written. */
export const save = (page: Page) =>
  page.evaluate(() => {
    const saved = new Promise<void>((resolve) =>
      (window as Host).__BTK__?.bus.on('save:completed', () => {
        resolve();
      }),
    );
    (window as Host).__BTK__?.bus.emit('save:requested', { reason: 'manual' });
    return saved;
  });

/**
 * Start from a kit that takes a long walk to put together, at an hour that takes a long wait.
 * Nothing below touches either again.
 */
export async function outfit(
  page: Page,
  kit: Record<string, unknown>,
  seconds?: number,
  body: Record<string, unknown> = {},
) {
  await save(page);
  const edit = { kit, seconds, body };
  await page.evaluate(async ({ kit, seconds, body }) => {
    const store = (window as Host).__BTK__?.persistence;
    const slot = 'main_slot_1' as Parameters<NonNullable<typeof store>['load']>[0];
    if (!store) throw new Error('No store');
    const envelope = JSON.parse(await store.exportSlot(slot)) as {
      sections: { expedition: { data: object }; survival: { data: object }; world?: object };
    };
    Object.assign(envelope.sections.expedition.data, kit);
    Object.assign(envelope.sections.survival.data, body);
    if (seconds !== undefined) envelope.sections.world = { version: 1, data: { seconds } };
    await store.importSave(JSON.stringify(envelope));
    await store.load(slot);
  }, edit);
}

/**
 * Every notice drawn on the HUD so far. One stays up for four seconds, which a slow machine can
 * spend on the few frames between a move and the check that follows it.
 */
export const watchNotices = (page: Page) =>
  page.evaluate(() => {
    const stack = document.querySelector('.hud-notifications');
    if (!stack) throw new Error('No notices');
    const shown = new Set<string>();
    new MutationObserver(() => {
      for (const { textContent } of stack.children) if (textContent) shown.add(textContent);
      document.body.dataset['notices'] = [...shown].join('\n');
    }).observe(stack, { childList: true, subtree: true, characterData: true });
  });
export const noticed = (page: Page, text: string, timeout = 20000) =>
  expect(page.locator('body')).toHaveAttribute('data-notices', new RegExp(text), { timeout });
