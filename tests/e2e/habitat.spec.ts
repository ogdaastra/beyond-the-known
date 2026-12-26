import { expect, test, type Page } from './play';
import type { GameServices, Vec3 } from '../../src/contracts';
import {
  enter,
  face,
  make,
  menu,
  outfit,
  pass,
  prompt,
  save,
  thing,
  openBuilding,
  type Host,
} from './field';

const builder = (page: Page) => page.locator('.build-prompt');
const notices = (page: Page) => page.locator('.hud-notifications');
const gauge = (page: Page) => page.locator('.survey-gear');
const items = (counts: Record<string, number>) =>
  Object.entries(counts).map(([item, count]) => ({ item, count }));

/** Where the first habitat stands, and how it is turned. Reading it changes nothing. */
async function home(page: Page) {
  await save(page);
  return page.evaluate(async () => {
    const store = (window as Host).__BTK__?.persistence;
    const slot = 'main_slot_1' as Parameters<NonNullable<GameServices['persistence']>['load']>[0];
    if (!store) throw new Error('No store');
    const envelope = JSON.parse(await store.exportSlot(slot)) as {
      sections: {
        expedition: {
          data: {
            pack: ({ item: string; count: number } | null)[];
            habitats: { origin: Vec3; heading: number; charge: number; pieces: object[] }[];
          };
        };
      };
    };
    const { pack, habitats } = envelope.sections.expedition.data;
    const [first] = habitats;
    if (!first) throw new Error('No habitat');
    return {
      ...first,
      plates: pack.reduce(
        (sum, slot) => sum + (slot?.item === 'itm_alloy_plate' ? slot.count : 0),
        0,
      ),
    };
  });
}

/** Leave whatever is being placed. The habitat builder stays in the hand. */
async function leave(page: Page) {
  await page.keyboard.press('n');
  await expect(builder(page).filter({ hasText: 'N back', visible: true })).toHaveCount(0);
  await expect(menu(page)).toBeHidden();
}

async function choose(page: Page, module: string) {
  await openBuilding(page);
  await (await thing(page, module)).click();
  await menu(page).getByRole('button', { name: 'Place', exact: true }).click();
  await expect(menu(page)).toBeHidden();
  await expect(builder(page)).toContainText(new RegExp(module, 'i'));
  await page.waitForFunction(() => !!document.pointerLockElement);
}

test(
  'a first shelter goes up on land, holds what is in it, and is still there next time',
  { tag: '@long' },
  async ({ page }) => {
    await page.setViewportSize({ width: 640, height: 360 });
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await enter(page);
    await outfit(page, {
      worn: { back: 'itm_cargo_frame' },
      pack: items({
        itm_alloy_plate: 10,
        itm_fused_glass: 5,
        itm_seal_paste: 5,
        itm_copper_wire: 6,
        itm_rust_clay: 2,
        itm_amber_resin: 3,
        itm_horn_fibre: 6,
        itm_horn_cord: 1,
      }),
      handled: ['itm_horn_cord', 'itm_horn_fibre', 'itm_alloy_plate'],
    });

    // Without the tool there is nothing to build with, and it is said where one comes from.
    await page.keyboard.press('n');
    await expect(notices(page)).toContainText('needs a habitat builder');
    await expect(menu(page)).toBeHidden();
    await face(page, [27.9, 8.3, 85.2], [29.7, 9.4, 85.2]);
    await expect(prompt(page)).toContainText('Fabricator');
    await page.keyboard.press('e');
    await make(page, 'Habitat builder');
    await expect(menu(page).getByRole('status')).toContainText('Press N');
    await page.keyboard.press('Escape');

    // It comes out into the hand, and shows its list only when it is used. What they look at to
    // use comes before that.
    await page.keyboard.press('n');
    await expect(prompt(page)).toContainText('Fabricator');
    await expect(builder(page)).toBeHidden();
    await expect(menu(page)).toBeHidden();
    await face(page, [16, 8.1, 80], [24, 9, 80]);
    await expect(builder(page)).toContainText('E · Choose what to build');
    await expect(menu(page)).toBeHidden();
    await page.keyboard.press('e');
    await expect(menu(page)).toContainText('Rooms');
    await page.keyboard.press('Escape');
    await expect(menu(page)).toBeHidden();

    // Something is always said about a place that will not do.
    await face(page, [16, 8.1, 80], [24, 8, 80]);
    await choose(page, 'Round room');
    await expect(builder(page)).toHaveAttribute('data-blocked', '');
    await face(page, [14.8, 8.1, 84], [14.8, 8, 92.6]);
    await expect(builder(page)).toContainText('E · Build round room');
    await page.keyboard.press('e');
    await expect(builder(page)).toBeHidden();
    await expect(notices(page)).toContainText('Join an airlock', { timeout: 60000 });
    const { origin } = await home(page);

    await face(page, [14.8, 8.1, 84], [origin[0], origin[1] + 1.2, origin[2] - 3]);
    await choose(page, 'Airlock');
    await expect(builder(page)).toContainText('E · Build airlock');
    await page.keyboard.press('e');
    await expect(builder(page)).toBeHidden();
    await expect(notices(page)).toContainText('make more', { timeout: 60000 });
    const before = await home(page);
    expect(before.pieces).toHaveLength(2);
    // Three plates, two plates and one for the tool.
    expect(before.plates).toBe(4);

    // Where the room went depends a little on how far the player had landed when it was placed.
    await face(page, [9, 8.1, origin[2] - 8.9], [10.5, 8, origin[2] - 4.6]);
    await choose(page, 'Solar array');
    await expect(builder(page)).toContainText('E · Build solar array');
    await page.keyboard.press('e');
    await expect.poll(async () => (await home(page)).pieces.length, { timeout: 60000 }).toBe(3);
    await leave(page);

    // The doors open by themselves for somebody on foot.
    await face(
      page,
      [origin[0], origin[1] + 0.1, origin[2] - 7.5],
      [origin[0], origin[1] + 1.62, origin[2]],
    );
    await page.keyboard.down('w');
    // It is said once, on the way in, and clears while a slow machine is still walking.
    await Promise.all([
      expect(notices(page)).toContainText('Dry, warm air', { timeout: 180000 }),
      page.waitForFunction(
        (z) => ((window as Host).__BTK__?.render.camera.position.z ?? 0) > z - 0.4,
        origin[2],
        { timeout: 180000 },
      ),
    ]);
    await page.keyboard.up('w');

    await face(
      page,
      [origin[0], origin[1] + 0.06, origin[2]],
      [origin[0] + 1.8, origin[1] + 0.4, origin[2] + 1.8],
    );
    await choose(page, 'Bunk');
    await expect(builder(page)).toContainText('E · Build bunk');
    await page.keyboard.press('e');
    await expect(prompt(page)).toContainText('Rest a while', { timeout: 60000 });

    // What is holding the player up is never taken away.
    await face(
      page,
      [origin[0], origin[1] + 0.06, origin[2]],
      [origin[0] - 1.8, origin[1] + 0.4, origin[2] + 1.8],
    );
    await openBuilding(page);
    await menu(page).getByRole('button', { name: 'Take apart…' }).click();
    await face(
      page,
      [origin[0], origin[1] + 0.06, origin[2]],
      [origin[0] + 1.8, origin[1] + 0.4, origin[2] + 1.8],
    );
    await expect(builder(page)).toContainText('Hold E · Take apart bunk');
    await face(
      page,
      [origin[0], origin[1] + 0.06, origin[2]],
      [origin[0], origin[1] + 0.1, origin[2] + 1.4],
    );
    await page.keyboard.down('e');
    await expect(builder(page)).toContainText('Take out what is inside first.');
    await page.keyboard.up('e');
    await leave(page);

    await save(page);
    await enter(page);
    const after = await home(page);
    expect(after.pieces).toHaveLength(4);
    expect(after.origin).toEqual(origin);
    await expect(menu(page)).toBeHidden();
    await face(
      page,
      [origin[0], origin[1] + 0.06, origin[2]],
      [origin[0] + 1.8, origin[1] + 0.4, origin[2] + 1.8],
    );
    await expect(prompt(page)).toContainText('Rest a while');
    expect(errors).toEqual([]);
  },
);

test(
  'a room on the sea bed drains, and there is air to breathe in it',
  { tag: '@long' },
  async ({ page }) => {
    await page.setViewportSize({ width: 640, height: 360 });
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await enter(page);
    await outfit(page, {
      worn: { back: 'itm_cargo_frame' },
      pack: items({
        itm_assembler: 1,
        itm_alloy_plate: 8,
        itm_fused_glass: 4,
        itm_seal_paste: 4,
        itm_copper_wire: 2,
      }),
      handled: ['itm_alloy_plate'],
    });
    await face(page, [-45, -12, -132], [-39, -13.6, -126]);
    await choose(page, 'Round room');
    // The current carries a swimmer while the list is open, so line up again.
    await face(page, [-45, -12, -132], [-39, -13.6, -126]);
    await expect(builder(page)).toContainText('E · Build round room');
    await page.keyboard.press('e');
    await expect(builder(page)).toBeHidden();
    const { origin, heading } = await home(page);
    const at = (x: number, y: number, z: number): Vec3 => [
      origin[0] + x * Math.cos(heading) + z * Math.sin(heading),
      origin[1] + y,
      origin[2] + z * Math.cos(heading) - x * Math.sin(heading),
    ];
    // The side that faces the player is the one at -X.
    await face(page, at(-8, 0.4, 0), at(-3, 1.2, 0));
    await choose(page, 'Airlock');
    await face(page, at(-8, 0.4, 0), at(-3, 1.2, 0));
    await expect(builder(page)).toContainText('E · Build airlock');
    await page.keyboard.press('e');
    await expect.poll(async () => (await home(page)).pieces.length, { timeout: 60000 }).toBe(2);

    await face(page, at(-4.5, 0.1, 0), at(-3, 1.4, 0));
    await expect(gauge(page)).toContainText('m');
    await expect(prompt(page)).toContainText('Drain the airlock');
    await page.keyboard.press('e');
    await expect(prompt(page)).toContainText('Airlock working');
    await expect(notices(page)).toContainText('Dry, warm air', { timeout: 120000 });
    // Somebody pressed against one door keeps the other from shutting, so let it finish first.
    await pass(page, 4);
    // Walking, not swimming, and through to the room itself.
    await face(page, at(-4.2, 0.1, 0), at(0, 1.6, 0));
    await page.keyboard.down('w');
    await page.waitForFunction(
      ([x, , z]) => {
        const p = (window as Host).__BTK__?.render.camera.position;
        return !!p && Math.hypot(p.x - x, p.z - z) < 1.4;
      },
      at(0, 0, 0),
      { timeout: 90000 },
    );
    await page.keyboard.up('w');
    const water = await page.evaluate(() => {
      const game = (window as Host).__BTK__;
      return game?.world.sampleWater(game.render.camera.position.toArray());
    });
    expect(water).toMatchObject({ submerged: false, depth: 0 });
    expect(water?.around).toBeGreaterThan(8);
    await expect(gauge(page)).toBeHidden({ timeout: 120000 });

    // Continuing from in here must not let the sea in.
    await save(page);
    await enter(page);
    await page.waitForTimeout(1500);
    const again = await page.evaluate(() => {
      const game = (window as Host).__BTK__;
      return game?.world.sampleWater(game.render.camera.position.toArray());
    });
    expect(again).toMatchObject({ submerged: false, depth: 0 });
    expect(errors).toEqual([]);
  },
);

test('a second floor goes up on a ladder shaft, and somebody can climb to it', async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 360 });
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await enter(page);
  const origin: Vec3 = [7, 8.3, 87];
  // Turned a quarter, so its own X runs along the world's Z.
  const at = (x: number, y: number, z: number): Vec3 => [
    origin[0] - z,
    origin[1] + y,
    origin[2] + x,
  ];
  const piece = (id: number, module: string, x: number, turn: number) => ({
    ...{ id, module, x, turn, y: 0, z: 0 },
    ...{ host: null, bay: null, depth: 0 },
  });
  await outfit(page, {
    worn: { hand: 'itm_assembler', back: 'itm_cargo_frame' },
    pack: items({
      itm_alloy_plate: 10,
      itm_fused_glass: 6,
      itm_seal_paste: 8,
      itm_copper_wire: 6,
      itm_horn_fibre: 6,
      itm_horn_cord: 4,
    }),
    handled: ['itm_horn_cord', 'itm_horn_fibre', 'itm_alloy_plate', 'itm_seal_paste'],
    habitats: [
      {
        ...{ id: 1, origin, heading: -Math.PI / 2, charge: 60, storage: [] },
        pieces: [piece(1, 'hab_room', 0, 0), piece(2, 'hab_airlock', -4.5, 2)],
      },
    ],
  });

  await face(page, at(0, 0.06, 0), at(0, 1.4, 3));
  await choose(page, 'Ladder shaft');
  await expect(builder(page)).toContainText('E · Build ladder shaft');
  await page.keyboard.press('e');
  await expect.poll(async () => (await home(page)).pieces.length, { timeout: 60000 }).toBe(3);
  await leave(page);

  // Forward and up together, as on every other climb.
  const height = () =>
    page.evaluate(() => (window as Host).__BTK__?.render.camera.position.y ?? NaN);
  const { turn = 0, x: sx = 0, z: sz = 0 } = (await home(page)).pieces[2] as Record<string, number>;
  const angle = (turn * Math.PI) / 2;
  /** `far` metres from the middle of the shaft towards its ladder, which came round with it. */
  const rung = (far: number, y: number) =>
    at(sx + far * Math.cos(angle), y, sz - far * Math.sin(angle));
  await face(page, rung(-1, 0.06), rung(2, 1.7));
  const below = await height();
  await page.keyboard.down('w');
  await page.keyboard.down('Space');
  await expect.poll(height, { timeout: 180000 }).toBeGreaterThan(below + 3.8);
  // Nobody lets go on the last rung. A step further on is the landing.
  await pass(page, 0.5);
  await page.keyboard.up('Space');
  await page.keyboard.up('w');
  await pass(page, 1);
  expect(await height()).toBeGreaterThan(below + 3.8);

  // A room joined to the landing stands over the first one.
  await face(page, rung(0.95, 4.06), at(0, 5.2, 2));
  await choose(page, 'Round room');
  await expect(builder(page)).toContainText('E · Build round room');
  await page.keyboard.press('e');
  await expect.poll(async () => (await home(page)).pieces.length, { timeout: 60000 }).toBe(4);
  const { pieces } = await home(page);
  expect(pieces[3]).toMatchObject({ module: 'hab_room', x: 0, y: 4, z: 0 });
  await leave(page);

  // Stairs lead off the other side, and go the other way at one press.
  await face(page, at(0, 0.06, 0), at(0, 1.4, -3));
  await choose(page, 'Stairway');
  await expect(builder(page)).toContainText('going up');
  await expect(builder(page)).toContainText('E · Build stairway');
  await page.keyboard.press('e');
  await expect.poll(async () => (await home(page)).pieces.length, { timeout: 60000 }).toBe(5);

  await enter(page);
  expect((await home(page)).pieces).toHaveLength(5);
  await face(page, at(0, 4.06, 0), at(0, 5.4, 3));
  await pass(page, 1);
  expect(await height()).toBeGreaterThan(below + 3.8);
  expect(errors).toEqual([]);
});
