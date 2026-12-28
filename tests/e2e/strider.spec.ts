import { expect, test, type Page } from './play';
import type { GameServices, Vec3 } from '../../src/contracts';
import {
  enter,
  openBuilding,
  face,
  menu,
  noticed,
  outfit,
  pass,
  prompt,
  save,
  thing,
  watchNotices,
  type Host,
} from './field';

const builder = (page: Page) => page.locator('.build-prompt:not([hidden])');
const helm = (page: Page) => page.locator('.helm-prompt:not([hidden])');
const gauge = (page: Page) => page.locator('.survey-gear');
const items = (counts: Record<string, number>) =>
  Object.entries(counts).map(([item, count]) => ({ item, count }));

interface Rover {
  position: Vec3;
  heading: number;
  hull: number;
  charge: number;
  piloted: boolean;
  aboard: { feet: Vec3; yaw: number } | null;
  course: number | null;
  cradle: { item: string; charge: number } | null;
}

/** The rover as it would be saved. */
async function rover(page: Page): Promise<Rover> {
  await save(page);
  const [first] = await page.evaluate(async () => {
    const store = (window as Host).__BTK__?.persistence;
    const slot = 'main_slot_1' as Parameters<NonNullable<GameServices['persistence']>['load']>[0];
    if (!store) throw new Error('No store');
    const { sections } = JSON.parse(await store.exportSlot(slot)) as {
      sections: { expedition: { data: { fleet: Rover[] } } };
    };
    return sections.expedition.data.fleet;
  });
  if (!first) throw new Error('No rover');
  return first;
}
const reload = (page: Page) =>
  page.evaluate(async () => {
    const store = (window as Host).__BTK__?.persistence;
    const slot = 'main_slot_1' as Parameters<NonNullable<typeof store>['load']>[0];
    await store?.load(slot);
  });

/**
 * Look at something in the cabin, from where the player stands in it. Worked out within the room,
 * since a point in the world is out of date by the time the mouse has moved.
 */
async function inside(page: Page, [x, y, z]: Vec3) {
  const { aboard } = await rover(page);
  if (!aboard) throw new Error('Not in the cabin');
  const [ox, oy, oz] = aboard.feet;
  const turn = aboard.yaw - Math.atan2(ox - x, oz - z);
  const pitch = Math.atan2(y - oy - 1.62, Math.hypot(x - ox, z - oz));
  await page.evaluate(
    async ([turn, pitch]) => {
      const now = (window as Host).__BTK__?.render.camera.rotation.x ?? 0;
      document.dispatchEvent(
        new MouseEvent('mousemove', {
          movementX: Math.round(Math.atan2(Math.sin(turn), Math.cos(turn)) / 0.002),
          movementY: Math.round((now - pitch) / 0.002),
        }),
      );
      for (let i = 0; i < 4; i++) await new Promise(requestAnimationFrame);
    },
    [turn, pitch] as const,
  );
}

/** Face something in the cabin until its prompt shows, since the room may pitch and turn. */
const reach = (page: Page, at: Vec3, text: string | RegExp) =>
  expect(async () => {
    await inside(page, at);
    await expect(prompt(page)).toHaveText(text, { timeout: 800 });
  }).toPass({ timeout: 20000 });
/** Walk along the cabin to a place this far behind the middle of it. */
async function stroll(page: Page, to: number) {
  const from = (await rover(page)).aboard?.feet[2] ?? 0;
  await inside(page, [0, 1.4, to > from ? 2.4 : -1]);
  await page.keyboard.down('w');
  const left = async () =>
    (to - ((await rover(page)).aboard?.feet[2] ?? from)) * Math.sign(to - from);
  await expect.poll(left).toBeLessThan(0.1);
  await page.keyboard.up('w');
}

// They walk about in a cabin that rolls on meanwhile, and find things in it by eye.
test.use({ hurry: 1 });

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 360 });
});

const built = {
  id: 1,
  vehicle: 'veh_strider',
  position: [16, 8.58, 73.4],
  heading: 0,
  hull: 1,
  charge: 160,
  cargo: [],
  bays: [],
};

test('a Strider is put together, boarded and driven, and its cabin rolls on by itself', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await enter(page);
  await outfit(page, {
    worn: { hand: 'itm_assembler', back: 'itm_cargo_frame' },
    learned: ['veh_strider'],
    pack: items({
      itm_wheel_hub: 4,
      itm_drive_motor: 2,
      itm_hull_panel: 4,
      itm_servo_joint: 2,
      itm_power_cell: 3,
      itm_fused_glass: 3,
    }),
  });
  await openBuilding(page);
  await (await thing(page, 'Strider')).click();
  await expect(menu(page)).toContainText('Wades 1.3 metres');
  await menu(page).getByRole('button', { name: 'Put together', exact: true }).click();
  await expect(builder(page)).toContainText('E · Put together');
  await page.keyboard.press('e');
  await expect(builder(page)).toHaveCount(0);

  // In through the back, which is where whoever built it stands.
  const { position } = await rover(page);
  await face(
    page,
    [position[0], position[1] - 0.5, position[2] + 4.2],
    [position[0], position[1] + 1.2, position[2] + 2.4],
  );
  await expect(prompt(page)).toContainText('Get in the Strider', { timeout: 20000 });
  await page.keyboard.press('e');
  await expect.poll(async () => (await rover(page)).aboard !== null).toBe(true);
  // Whoever has just come in is still straightening up, and may look past the wheel as they press.
  await expect(async () => {
    await reach(page, [0, 1.4, -0.86], /Take the wheel/);
    await page.keyboard.press('e');
    await expect(helm(page)).toContainText('Get up', { timeout: 3000 });
  }).toPass({ timeout: 30000 });
  await expect(gauge(page)).toContainText('m/s', { ignoreCase: true });

  // Away from the water. It keeps the course while nobody is at the wheel.
  await page.keyboard.down('d');
  await page.keyboard.down('w');
  // Seen by the pilot in every frame: any further round and something stands in the way of it.
  await page.waitForFunction(
    () => ((window as Host).__BTK__?.render.camera.rotation.y ?? 0) < -1.2,
    null,
    { timeout: 60000 },
  );
  await page.keyboard.up('d');
  await page.keyboard.up('w');
  await page.keyboard.press('f');
  await expect(helm(page)).toContainText('drop the course');
  await page.keyboard.press('e');
  await expect(helm(page)).toHaveCount(0);
  const before = await rover(page);
  expect(before).toMatchObject({ piloted: false, course: expect.any(Number) });

  // On their feet in it, they walk to the back while it goes on, and cannot step out.
  await stroll(page, 1.9);
  await reach(page, [0.1, 1.3, 2.42], 'Stop before you step out');
  const after = await rover(page);
  const gone = Math.hypot(
    after.position[0] - before.position[0],
    after.position[2] - before.position[2],
  );
  expect(gone).toBeGreaterThan(1);
  expect(errors).toEqual([]);
});

test('a rolling cabin is saved with whoever is in it, holds a skimmer, and lets them out', async ({
  page,
}) => {
  await enter(page);
  await outfit(page, {
    worn: { drive: 'itm_skimmer' },
    fleet: [
      {
        ...built,
        position: [60, 6.5, 10],
        heading: 0.1,
        course: 0.1,
        aboard: { feet: [0.2, 0.43, 1.5], yaw: 1.57 },
      },
    ],
  });
  await expect.poll(async () => (await rover(page)).position[2]).toBeLessThan(7);
  const saved = await rover(page);
  await reload(page);
  const back = await rover(page);
  expect(back.aboard?.feet).toEqual(saved.aboard?.feet.map((v) => expect.closeTo(v, 1)));
  expect(back.course).toBe(0.1);
  expect(
    Math.hypot(back.position[0] - saved.position[0], back.position[2] - saved.position[2]),
  ).toBeLessThan(4);

  // A smaller craft goes into its cradle while the whole room is moving.
  await reach(page, [-1, 1.2, 1.86], /Rack the Skimmer/);
  await page.keyboard.press('e');
  await expect(prompt(page)).toContainText('Take the Skimmer');
  expect((await rover(page)).cradle?.item).toBe('itm_skimmer');

  // The lever is up by the seat, past the bunk.
  await stroll(page, 0.5);
  await reach(page, [0.98, 1.06, -0.42], /Stop$/);
  await page.keyboard.press('e');
  await expect.poll(async () => (await rover(page)).course).toBeNull();
  await stroll(page, 1.5);
  await reach(page, [0.1, 1.3, 2.42], /Step out$/);
  await page.keyboard.press('e');
  await expect.poll(async () => (await rover(page)).aboard).toBeNull();
  // It stays where it was left, and shows how it is.
  const left = await rover(page);
  await page.waitForTimeout(1000);
  expect((await rover(page)).position).toEqual(
    left.position.map((v) => expect.closeTo(v, 1) as unknown),
  );
});

test('a rover on its roof gets up by itself, and does not wade out of its depth', async ({
  page,
}) => {
  await enter(page);
  await watchNotices(page);
  await outfit(page, {
    fleet: [{ ...built, position: [24, 10.9, 78], tilt: [0, 2.6], heading: -1.4, piloted: true }],
  });
  // Held for a moment. A key that is let go of within one frame may never be seen to be down.
  await page.keyboard.down('w');
  await pass(page, 0.2);
  await page.keyboard.up('w');
  await noticed(page, 'back on its wheels');
  await expect
    .poll(async () => (await rover(page)).position[1], { timeout: 30000 })
    .toBeLessThan(9);

  await outfit(page, {
    fleet: [{ ...built, position: [18, -0.1, 12], heading: Math.PI / 2, piloted: true }],
  });
  await page.keyboard.down('w');
  await noticed(page, 'Too deep to wade');
  await page.keyboard.up('w');
  expect((await rover(page)).position[0]).toBeGreaterThan(8);
});
