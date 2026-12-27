import { expect, test, type Page } from './play';
import type { GameServices, Vec3 } from '../../src/contracts';
import { enter, openBuilding, face, menu, outfit, prompt, save, thing, type Host } from './field';

const builder = (page: Page) => page.locator('.build-prompt:not([hidden])');
const helm = (page: Page) => page.locator('.helm-prompt:not([hidden])');
const notices = (page: Page) => page.locator('.hud-notifications');
const gauge = (page: Page) => page.locator('.survey-gear');
const items = (counts: Record<string, number>) =>
  Object.entries(counts).map(([item, count]) => ({ item, count }));

interface Craft {
  position: Vec3;
  heading: number;
  hull: number;
  charge: number;
  cargo: ({ item: string; count: number } | null)[];
  bays: ({ item: string; count: number } | null)[];
  piloted: boolean;
}

interface Flown {
  throttle: { asked: number };
  phase: string;
}

interface Saved {
  pack: Craft['cargo'];
  fleet: Craft[];
  habitats: { pieces: object[] }[];
}

/** The vehicles and the pack as they would be saved. Reading them changes nothing. */
async function saved(page: Page) {
  await save(page);
  return page.evaluate(async () => {
    const store = (window as Host).__BTK__?.persistence;
    const slot = 'main_slot_1' as Parameters<NonNullable<GameServices['persistence']>['load']>[0];
    if (!store) throw new Error('No store');
    const envelope = JSON.parse(await store.exportSlot(slot)) as {
      sections: { expedition: { data: Saved } };
    };
    return envelope.sections.expedition.data;
  });
}
async function craft(page: Page) {
  const [first] = (await saved(page)).fleet;
  if (!first) throw new Error('No vehicle');
  return first;
}
const eye = (page: Page) =>
  page.evaluate(
    () => (window as Host).__BTK__?.render.camera.position.toArray() ?? ([0, 0, 0] as const),
  );
const below = (page: Page, y: number) =>
  page.waitForFunction((y) => ((window as Host).__BTK__?.render.camera.position.y ?? 0) < y, y, {
    timeout: 180000,
  });
/** The lever as it stands, from -1 to 1. */
const throttle = (page: Page) =>
  page.evaluate(() => {
    const game = (window as Window & { __BTK__?: { vehicles?: Flown } }).__BTK__;
    return game?.vehicles?.throttle.asked;
  });
const phase = (page: Page) =>
  page.evaluate(() => {
    const game = (window as Window & { __BTK__?: { vehicles?: Flown } }).__BTK__;
    return game?.vehicles?.phase;
  });

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 360 });
});

test('a Manta is launched, fitted out, flown below, left, and found again', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await enter(page);
  await outfit(page, {
    worn: { hand: 'itm_assembler', back: 'itm_cargo_frame' },
    learned: ['veh_manta'],
    pack: items({
      itm_drive_motor: 2,
      itm_hull_panel: 5,
      itm_fused_glass: 5,
      itm_power_cell: 2,
      itm_signal_board: 1,
      itm_seal_paste: 4,
      itm_pressure_frame: 1,
      itm_iron_slate: 6,
    }),
    handled: ['itm_drive_motor', 'itm_hull_panel', 'itm_iron_slate'],
  });

  // On dry land there is nowhere to put it, and the reason is given.
  await openBuilding(page);
  await (await thing(page, 'Manta')).click();
  await expect(menu(page)).toContainText('45 metres of water');
  await menu(page).getByRole('button', { name: 'Launch', exact: true }).click();
  await expect(menu(page)).toBeHidden();
  await expect(builder(page)).toHaveAttribute('data-blocked', '');
  await face(page, [-40, -0.9, -56], [-44, -1.2, -64]);
  await expect(builder(page)).toContainText('E · Launch');
  await page.keyboard.press('e');
  await expect(builder(page)).toHaveCount(0);
  const built = await saved(page);
  expect(built.fleet).toHaveLength(1);
  const left = (item: string) =>
    built.pack.reduce((sum, slot) => sum + (slot?.item === item ? slot.count : 0), 0);
  expect(['itm_drive_motor', 'itm_hull_panel', 'itm_power_cell'].map(left)).toEqual([0, 0, 0]);
  expect([left('itm_fused_glass'), left('itm_seal_paste')]).toEqual([1, 1]);

  const lies = built.fleet[0];
  if (!lies) throw new Error('No vehicle');
  const at = (x: number, y: number, z: number): Vec3 => [
    lies.position[0] + x * Math.cos(lies.heading) + z * Math.sin(lies.heading),
    lies.position[1] + y,
    lies.position[2] + z * Math.cos(lies.heading) - x * Math.sin(lies.heading),
  ];
  // Its hold opens from behind.
  await face(page, at(0, -1.6, 4), at(0, 0.1, 1.8));
  await expect(prompt(page)).toContainText('Open the hold', { timeout: 60000 });
  await page.keyboard.press('e');
  await menu(page).getByRole('button', { name: 'Pressure frame', exact: true }).click();
  await menu(page).getByRole('button', { name: 'Fit to the Manta' }).click();
  await expect(menu(page)).toContainText('70 metres of water');
  await menu(page).getByRole('button', { name: 'Flakeiron, 6' }).dblclick();
  await expect(menu(page)).toContainText('Hold');
  await page.keyboard.press('Escape');
  await expect(menu(page)).toBeHidden();
  await page.waitForFunction(() => !!document.pointerLockElement);

  await face(page, at(-3.4, -1.6, -0.6), at(-0.5, 0.2, -0.6));
  await expect(prompt(page)).toContainText('Board the Manta');
  await page.keyboard.press('e');
  await expect(helm(page)).toContainText('Leave the Manta', { timeout: 90000 });
  await expect(gauge(page)).toContainText('/ 70 m', { ignoreCase: true });
  // Dry air for as long as it takes.
  await expect(page.locator('.dive-reserve')).toBeHidden();

  // Tanks sink it from the surface. Then it flies like a plane, on a throttle that stays put.
  await page.keyboard.down('c');
  await below(page, -3);
  await page.keyboard.up('c');
  await page.keyboard.down('w');
  await expect.poll(() => throttle(page)).toBeGreaterThan(0.4);
  await page.keyboard.up('w');
  await page.keyboard.down('ArrowUp');
  await below(page, -5);
  await page.keyboard.up('ArrowUp');
  expect(await throttle(page)).toBeGreaterThan(0.4);
  const [x, , z] = await eye(page);
  expect(Math.hypot(x - lies.position[0], z - lies.position[2])).toBeGreaterThan(1);
  await page.keyboard.down('s');
  // It goes on through nothing without a stop, and into astern.
  await expect.poll(() => throttle(page)).toBeLessThan(-0.1);
  await page.keyboard.up('s');

  // Continuing puts the pilot back in the seat, where the craft was.
  const before = await craft(page);
  expect(before.piloted).toBe(true);
  expect(before.charge).toBeLessThan(120);
  await enter(page);
  await expect(helm(page)).toContainText('Leave the Manta', { timeout: 90000 });
  const again = await craft(page);
  expect(Math.hypot(...again.position.map((v, i) => v - (before.position[i] ?? 0)))).toBeLessThan(
    3,
  );
  expect(again.cargo[0]).toEqual({ item: 'itm_iron_slate', count: 6 });
  expect(again.bays[0]).toEqual({ item: 'itm_pressure_frame', count: 1 });

  // Out into the water, with the craft waiting beside the swimmer. The swimmer starts to rise at
  // once, so note the place on the way out.
  await page.evaluate(() => {
    const game = (window as Host).__BTK__;
    game?.bus.on('vehicle:instruments', (shown) => {
      if (shown) return;
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          document.body.dataset['out'] ??= JSON.stringify(game.render.camera.position.toArray());
        }),
      );
    });
  });
  await page.keyboard.press('e');
  await expect(gauge(page)).toContainText('Air', { ignoreCase: true, timeout: 90000 });
  await expect.poll(async () => (await craft(page)).piloted).toBe(false);
  const parked = await craft(page);
  // Two frames after leaving, which a slow machine may not have drawn yet.
  await page.waitForFunction(() => document.body.dataset['out']);
  const swimmer = JSON.parse(await page.evaluate(() => document.body.dataset['out'] ?? '')) as Vec3;
  expect(Math.hypot(...swimmer.map((v, i) => v - (parked.position[i] ?? 0)))).toBeLessThan(5);
  expect(errors).toEqual([]);
});

test(
  'a Manta docks with a room under the sea, and its pilot walks in dry',
  { tag: '@long' },
  async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await enter(page);
    // Open sea bed, with no stone where the hull has to come in.
    const origin: Vec3 = [-50, -14.1, -116];
    const heading = -Math.PI / 4;
    const at = (x: number, y: number, z: number): Vec3 => [
      origin[0] + x * Math.cos(heading) + z * Math.sin(heading),
      origin[1] + y,
      origin[2] + z * Math.cos(heading) - x * Math.sin(heading),
    ];
    const piece = (id: number, module: string, x: number, turn: number) => ({
      ...{ id, module, x, turn, y: 0, z: 0 },
      ...{ host: null, bay: null, depth: 14 },
    });
    // The room is put up with these same controls in habitat.spec. Its dock is what is new.
    await outfit(page, {
      worn: { hand: 'itm_assembler', back: 'itm_cargo_frame' },
      learned: ['veh_manta'],
      pack: items({ itm_hull_panel: 2, itm_alloy_plate: 2, itm_seal_paste: 2, itm_drive_motor: 1 }),
      handled: ['itm_drive_motor', 'itm_hull_panel', 'itm_alloy_plate', 'itm_seal_paste'],
      habitats: [
        {
          ...{ id: 1, origin, heading, charge: 40, storage: [] },
          pieces: [piece(1, 'hab_room', 0, 0), piece(2, 'hab_airlock', 4.5, 0)],
        },
      ],
      fleet: [
        {
          ...{ id: 1, vehicle: 'veh_manta', hull: 0.7, charge: 60, cargo: [], bays: [] },
          ...{ position: at(-15, 2.4, 1), heading: heading - Math.PI / 2, piloted: false },
        },
      ],
    });
    await face(page, at(-8, 0.4, 0), at(-3, 1.2, 0));
    await openBuilding(page);
    await (await thing(page, 'Vehicle dock')).click();
    await menu(page).getByRole('button', { name: 'Place', exact: true }).click();
    await expect(menu(page)).toBeHidden();
    await expect(builder(page)).toContainText('E · Build vehicle dock');
    await page.keyboard.press('e');
    await expect
      .poll(async () => (await saved(page)).habitats[0]?.pieces.length, { timeout: 60000 })
      .toBe(3);
    await expect(builder(page)).toHaveCount(0);

    // Its nose points at the room, so its left side faces -Z here. The current soon carries a
    // swimmer out of reach, so start upstream, and line up again if a slow machine misses it.
    await expect(async () => {
      await face(page, at(-13.8, 1.7, -1.95), at(-14.2, 3, 1));
      await expect(prompt(page)).toContainText('Board the Manta', { timeout: 10000 });
    }).toPass({ timeout: 180000 });
    await page.keyboard.press('e');
    await expect(helm(page)).toContainText('E · Dock', { timeout: 90000 });
    await page.keyboard.press('e');
    await expect(notices(page)).toContainText('Dry, warm air', { timeout: 180000 });
    const inside = await page.evaluate(() => {
      const game = (window as Host).__BTK__;
      return game?.world.sampleWater(game.render.camera.position.toArray());
    });
    expect(inside).toMatchObject({ submerged: false, depth: 0 });
    expect(inside?.around).toBeGreaterThan(8);

    // The dock charges and mends whatever lies in it.
    const docked = await craft(page);
    await expect
      .poll(async () => (await craft(page)).charge, { timeout: 90000 })
      .toBeGreaterThan(docked.charge + 1);
    await expect.poll(async () => (await craft(page)).hull).toBeGreaterThan(docked.hull);

    // Continuing finds it still on its clamps. From inside, the hatch leads back aboard.
    await enter(page);
    await face(page, at(-3.9, 0.06, 0), at(-6, 1.3, 0));
    await expect(prompt(page)).toContainText('Board the Manta', { timeout: 60000 });
    await page.keyboard.press('e');
    await expect.poll(async () => (await craft(page)).piloted, { timeout: 120000 }).toBe(true);
    // Whoever has flown it for a while is told nothing any more, so this asks the craft itself.
    await expect.poll(() => phase(page), { timeout: 180000 }).toBe('piloting');
    await page.keyboard.down('s');
    await page.waitForFunction(
      ([x, , z]) => {
        const p = (window as Host).__BTK__?.render.camera.position;
        return !!p && Math.hypot(p.x - x, p.z - z) > 12;
      },
      at(0, 0, 0),
      { timeout: 180000 },
    );
    await page.keyboard.up('s');
    expect(errors).toEqual([]);
  },
);
