import { expect, test, type Page } from './play';
import type { Vec3 } from '../../src/contracts';
import { enter, face, menu, outfit, pass, prompt, save, type Host } from './field';

type Sinker = Host & { __BTK__?: { sinking?: { active: boolean } } };

const origin: Vec3 = [-47, -13.2, -142];
const at = (x: number, y: number, z: number): Vec3 => [origin[0] + x, origin[1] + y, origin[2] + z];
const piece = (id: number, module: string, more: object) => ({
  ...{ id, module, x: 0, y: 0, z: 0, turn: 0, host: null, bay: null, depth: 12 },
  ...more,
});

interface Kept {
  readonly sections: {
    readonly expedition: {
      readonly data: { readonly habitats: { origin: Vec3; stood?: object; storage: unknown[] }[] };
    };
  };
}
const homes = async (page: Page) => {
  await save(page);
  const kept = await page.evaluate(async () => {
    const store = (window as Host).__BTK__?.persistence;
    const slot = 'main_slot_1' as Parameters<NonNullable<typeof store>['load']>[0];
    return store ? await store.exportSlot(slot) : '';
  });
  return (JSON.parse(kept) as Kept).sections.expedition.data.habitats;
};
const eye = (page: Page) =>
  page.evaluate(() => (window as Host).__BTK__?.render.camera.position.toArray() as Vec3);
const rides = (page: Page) => page.evaluate(() => !!(window as Sinker).__BTK__?.sinking?.active);
/** Looks down at the plug in the middle of the room. */
const plug = async (page: Page, [x, y, z]: Vec3) => {
  await face(page, [x + 0.7, y + 0.1, z - 0.4], [x - 0.9, y + 0.1, z + 0.9]);
  await expect(prompt(page)).toContainText('sink your home');
  await page.keyboard.press('e');
};

test('a home goes down with whoever is in it, and back up again', async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 360 });
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await enter(page);
  await outfit(page, {
    habitats: [
      {
        ...{ id: 1, origin, heading: 0, charge: 100 },
        storage: [{ item: 'itm_copper_wire', count: 7 }],
        pieces: [
          piece(1, 'hab_room', {}),
          piece(2, 'hab_airlock', { x: -4.5, turn: 2 }),
          piece(3, 'hab_window', { z: -4, turn: 1 }),
          piece(4, 'hab_plug', { host: 1, x: -0.9, z: 0.9 }),
        ],
      },
    ],
  });
  const [before] = await homes(page);
  await plug(page, origin);
  const page1 = menu(page);
  await page1
    .getByRole('button', { name: /^Down to/ })
    .last()
    .click();
  expect(await rides(page)).toBe(false);
  await page1.getByRole('button', { name: 'Pull the plug' }).click();
  await expect.poll(() => rides(page)).toBe(true);

  // Nothing at home can be used on the way.
  await expect.poll(() => rides(page), { timeout: 60_000 }).toBe(false);
  await expect(page.locator('.hud-notifications')).toContainText('metres down', {
    timeout: 20_000,
  });
  const [down] = await homes(page);
  if (!down || !before) throw new Error('The home is gone');
  expect(down.origin[1]).toBeLessThan(origin[1] - 8);
  expect(down.stood).toBeDefined();
  expect(down.storage).toEqual(before.storage);
  const seen = await eye(page);
  expect(Math.hypot(seen[0] - down.origin[0], seen[2] - down.origin[2])).toBeLessThan(4);
  expect(seen[1]).toBeGreaterThan(down.origin[1]);
  await pass(page, 1);

  await plug(page, down.origin);
  await menu(page)
    .getByRole('button', { name: /Where you built it/ })
    .click();
  await menu(page).getByRole('button', { name: 'Float back up' }).click();
  await expect.poll(() => rides(page)).toBe(true);
  await expect.poll(() => rides(page), { timeout: 60_000 }).toBe(false);
  const [back] = await homes(page);
  expect(back?.origin).toEqual(before.origin);
  expect(back?.stood).toBeUndefined();
  expect(back?.storage).toEqual(before.storage);
  expect(at(0, 0, 0)).toEqual(origin);
  expect(errors).toEqual([]);
});
