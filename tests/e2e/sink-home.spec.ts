import { expect, test, type Page } from './play';
import type { Vec3 } from '../../src/contracts';
import { enter, face, menu, outfit, pass, prompt, save, type Host } from './field';

type Sinker = Host & { __BTK__?: { sinking?: { active: boolean; stage: string | null } } };

const origin: Vec3 = [-47, -13.2, -142];
const below: Vec3 = [-120.5, -82.199, -454.2];
const storage = [{ item: 'itm_copper_wire', count: 7 }];
const rooms = (depth: number) => {
  const piece = (id: number, module: string, more: object) => ({
    ...{ id, module, x: 0, y: 0, z: 0, turn: 0, host: null, bay: null, depth },
    ...more,
  });
  return [
    piece(1, 'hab_room', {}),
    piece(2, 'hab_airlock', { x: -4.5, turn: 2 }),
    piece(3, 'hab_window', { z: -4, turn: 1 }),
    piece(4, 'hab_plug', { host: 1, bay: 3 }),
    piece(5, 'hab_shelf', { host: 1, bay: 2 }),
  ];
};
/** A room that stands in the shallows, and has never been anywhere else. */
const above = { ...{ id: 1, origin, heading: 0, charge: 100, storage }, pieces: rooms(12) };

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
const stage = (page: Page) =>
  page.evaluate(() => (window as Sinker).__BTK__?.sinking?.stage ?? null);
/** Looks at the plug in its corner, and opens it. */
const plug = async (page: Page, [x, y, z]: Vec3) => {
  await face(page, [x + 0.8, y + 0.1, z + 0.8], [x + 2.4, y + 0.9, z + 2.4]);
  await expect(prompt(page)).toContainText('sink your home');
  await page.keyboard.press('e');
};

/** The game with one home in it, and everything that goes wrong in there. */
async function begin(page: Page, home: object, kit: object = {}): Promise<string[]> {
  await page.setViewportSize({ width: 640, height: 360 });
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await enter(page);
  await outfit(page, { habitats: [home], ...kit });
  return errors;
}
const go = async (page: Page, words: string) => {
  await menu(page).getByRole('button', { name: words }).click();
  await expect.poll(() => rides(page)).toBe(true);
};
const rests = (page: Page) => expect.poll(() => rides(page), { timeout: 60_000 }).toBe(false);

test('a home goes down with whoever is in it, and all that it holds', async ({ page }) => {
  const errors = await begin(page, above);
  await plug(page, origin);
  await menu(page)
    .getByRole('button', { name: /^Down to/ })
    .last()
    .click();
  // To look at a depth is not to go there.
  expect(await rides(page)).toBe(false);
  await go(page, 'Pull the plug');
  await rests(page);
  await expect(page.locator('.hud-notifications')).toContainText('metres down');
  const [down] = await homes(page);
  if (!down) throw new Error('The home is gone');
  expect(down.origin[1]).toBeLessThan(origin[1] - 8);
  expect(down.stood).toMatchObject({ origin });
  expect(down.storage).toEqual(storage);
  const [x, y, z] = await eye(page);
  expect(Math.hypot(x - down.origin[0], z - down.origin[2])).toBeLessThan(4);
  expect(y).toBeGreaterThan(down.origin[1]);
  // Everything there can be used again.
  await plug(page, down.origin);
  await expect(menu(page)).toContainText('Where you built it');
  expect(errors).toEqual([]);
});

test('a home that was sunk floats back up to where it was built', async ({ page }) => {
  const sunk = { ...above, origin: below, pieces: rooms(82.199) };
  const errors = await begin(
    page,
    { ...sunk, stood: { origin, heading: 0, yard: [] } },
    { worn: { body: 'itm_still_suit' } },
  );
  await plug(page, below);
  await menu(page)
    .getByRole('button', { name: /Where you built it/ })
    .click();
  await go(page, 'Float back up');
  await rests(page);
  const [back] = await homes(page);
  expect(back?.origin).toEqual(origin);
  expect(back?.stood).toBeUndefined();
  expect(back?.storage).toEqual(storage);
  expect(errors).toEqual([]);
});

test('a save that is loaded on the way down is whole', async ({ page }) => {
  const errors = await begin(page, above);
  await plug(page, origin);
  await menu(page)
    .getByRole('button', { name: /^Down to/ })
    .last()
    .click();
  await go(page, 'Pull the plug');
  await expect.poll(() => stage(page), { timeout: 60_000 }).toBe('falls');
  await save(page);
  await page.evaluate(async () => {
    const store = (window as Host).__BTK__?.persistence;
    const slot = 'main_slot_1' as Parameters<NonNullable<typeof store>['load']>[0];
    await store?.load(slot);
  });
  expect(await rides(page)).toBe(false);
  await pass(page, 1);
  const kept = await homes(page);
  expect(kept.length).toBe(1);
  const [home] = kept;
  if (!home) throw new Error('The home is gone');
  expect(home.storage).toEqual(storage);
  await plug(page, home.origin);
  await expect(menu(page)).toContainText('Your home now');
  expect(errors).toEqual([]);
});
