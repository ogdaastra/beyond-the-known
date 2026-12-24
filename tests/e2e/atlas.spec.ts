import { expect, test, type Page } from './play';
import type { GameServices, Vec3 } from '../../src/contracts';
import {
  enter,
  face,
  feed,
  ground,
  look,
  menu,
  noticed,
  outfit,
  prompt,
  save,
  watchNotices,
  type Host,
} from './field';

const builder = (page: Page) => page.locator('.build-prompt:not([hidden])');
const helm = (page: Page) => page.locator('.helm-prompt:not([hidden])');
const items = (counts: Record<string, number>) =>
  Object.entries(counts).map(([item, count]) => ({ item, count }));

interface Suit {
  position: Vec3;
  heading: number;
  hull: number;
  charge: number;
  piloted: boolean;
  cargo: ({ item: string; count: number } | null)[];
}

/** The suit as it would be saved. */
async function suit(page: Page): Promise<Suit> {
  await save(page);
  const [first] = await page.evaluate(async () => {
    const store = (window as Host).__BTK__?.persistence;
    const slot = 'main_slot_1' as Parameters<NonNullable<GameServices['persistence']>['load']>[0];
    if (!store) throw new Error('No store');
    const { sections } = JSON.parse(await store.exportSlot(slot)) as {
      sections: { expedition: { data: { fleet: Suit[] } } };
    };
    return sections.expedition.data.fleet;
  });
  if (!first) throw new Error('No suit');
  return first;
}

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 360 });
});

test('an Atlas is put together, climbed into, walked and left again', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await enter(page);
  await outfit(page, {
    worn: { hand: 'itm_assembler', back: 'itm_cargo_frame' },
    learned: ['veh_atlas'],
    pack: items({
      itm_dense_plate: 6,
      itm_servo_joint: 4,
      itm_drive_motor: 4,
      itm_hull_panel: 6,
      itm_fused_glass: 5,
      itm_power_cell: 5,
    }),
  });
  await page.keyboard.press('n');
  await menu(page).getByRole('button', { name: 'Atlas' }).click();
  await expect(menu(page)).toContainText('Rated for 170 metres');
  await menu(page).getByRole('button', { name: 'Put together', exact: true }).click();
  await expect(builder(page)).toContainText('E · Put together');
  await page.keyboard.press('e');
  await expect(builder(page)).toHaveCount(0);

  // It kneels, and faces whoever built it.
  const { position, heading } = await suit(page);
  const [x, y, z] = position;
  const [before, beyond] = [x - Math.sin(heading) * 3.5, z - Math.cos(heading) * 3.5];
  // At its chest. Any lower and the eye may go past the knee and find nothing.
  const chest: Vec3 = [x, y + 2.6, z];
  await face(page, [before, (await ground(page, before, beyond)) + 0.1, beyond], chest);
  await expect(prompt(page)).toContainText('Climb into the Atlas', { timeout: 20000 });
  await page.keyboard.press('e');
  await expect(helm(page)).toContainText('Climb out', { timeout: 20000 });

  await page.keyboard.press('t');
  await expect(helm(page)).toContainText('T inside');
  await page.keyboard.down('w');
  await expect
    .poll(
      async () => {
        const now = (await suit(page)).position;
        return Math.hypot(now[0] - x, now[2] - z);
      },
      { timeout: 60000 },
    )
    .toBeGreaterThan(8);
  await page.keyboard.up('w');
  await page.keyboard.press('t');

  await page.keyboard.press('e');
  await expect.poll(async () => (await suit(page)).piloted, { timeout: 30000 }).toBe(false);
  expect((await suit(page)).hull).toBe(1);
  expect(errors).toEqual([]);
});

test('its arms cut what no hand can, deeper than anybody could leave it', async ({ page }) => {
  await enter(page);
  await watchNotices(page);
  const [x, z] = [-167.3, -447.9];
  const parked = { id: 1, vehicle: 'veh_atlas', heading: 0, hull: 1, charge: 220 };
  await outfit(page, {
    fleet: [{ ...parked, position: [16, 7.1, 73.4], cargo: [], bays: [], piloted: true }],
  });
  await expect(helm(page)).toContainText('Climb out');
  // The land has to come in before anybody knows how deep it lies.
  await page.evaluate(
    (position) => {
      (window as Host).__BTK__?.bus.emit('debug:teleport-requested', { position });
    },
    [x, -70, z + 6] as Vec3,
  );
  await expect
    .poll(async () => Number.isFinite(await ground(page, x, z)), { timeout: 60000 })
    .toBe(true);
  const bed = await ground(page, x, z);
  await expect
    .poll(async () => (await suit(page)).position[1], { timeout: 60000 })
    .toBeLessThan(bed + 3);
  await expect(async () => {
    await look(page, [x, bed + 0.8, z]);
    await expect(helm(page)).toContainText('Cut Keel iron', { timeout: 800 });
  }).toPass({ timeout: 20000 });
  await page.keyboard.down('f');
  await expect(feed(page)).toContainText('Keel iron', { timeout: 60000 });
  await page.keyboard.up('f');
  expect((await suit(page)).cargo).toContainEqual({ item: 'itm_keel_iron', count: 1 });

  await expect(async () => {
    await page.keyboard.press('e');
    await noticed(page, 'Too deep to get out', 1500);
  }).toPass({ timeout: 20000 });
  expect((await suit(page)).piloted).toBe(true);
});
