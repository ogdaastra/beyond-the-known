import { expect, test, type Page } from './play';
import type { GameServices, Vec3 } from '../../src/contracts';
import { enter, face, look, outfit, prompt, save, walkUpTo, type Host } from './field';

const helm = (page: Page) => page.locator('.helm-prompt:not([hidden])');

interface Craft {
  id: number;
  position: Vec3;
  heading: number;
  hull: number;
  piloted: boolean;
  aboard: { feet: Vec3 } | null;
  course: number | null;
  held: number | null;
}

/** Everything that can be sailed or flown, as it would be saved. She is the first of them. */
async function fleet(page: Page): Promise<[Craft, ...Craft[]]> {
  await save(page);
  const [first, ...rest] = await page.evaluate(async () => {
    const store = (window as Host).__BTK__?.persistence;
    const slot = 'main_slot_1' as Parameters<NonNullable<GameServices['persistence']>['load']>[0];
    if (!store) throw new Error('No store');
    const { sections } = JSON.parse(await store.exportSlot(slot)) as {
      sections: { expedition: { data: { fleet: Craft[] } } };
    };
    return sections.expedition.data.fleet;
  });
  if (!first) throw new Error('No vessel');
  return [first, ...rest];
}
const ship = async (page: Page) => (await fleet(page))[0];

/** A point of hers in the world, wherever she has got to: to starboard, up, and towards her stern. */
async function aboard(page: Page, [x, y, z]: Vec3): Promise<Vec3> {
  const { position, heading } = await ship(page);
  return [
    position[0] + x * Math.cos(heading) + z * Math.sin(heading),
    position[1] + y,
    position[2] + z * Math.cos(heading) - x * Math.sin(heading),
  ];
}
/** Look at something of hers until it says what it is for. She moves on the swell meanwhile. */
const find = (page: Page, at: Vec3, words: string) =>
  expect(async () => {
    await look(page, await aboard(page, at));
    await expect(prompt(page)).toContainText(words, { timeout: 800 });
  }).toPass({ timeout: 30000 });

const lying = { heading: 0, hull: 1, cargo: [], bays: [] };
const horizon = { ...lying, id: 1, vehicle: 'veh_horizon', charge: 1500, stage: 4 };

// She is steered and walked about in by eye, and that goes wrong when she moves three times as fast.
test.use({ hurry: 1 });

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 360 });
});

test(
  'the Horizon is boarded, sailed, and walked about in while she keeps her course',
  { tag: '@long' },
  async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await enter(page);
    // In open water: nearer the shore the land under her stern pushes her off, and she scrapes past it.
    await outfit(page, { fleet: [{ ...horizon, position: [-30, 0, -100] }] });
    await face(page, [-24.4, -1.6, -92], [-30, -0.6, -92]);
    await expect(prompt(page)).toContainText('Climb aboard the Horizon', { timeout: 30000 });
    await page.keyboard.press('e');
    await expect.poll(async () => (await ship(page)).aboard, { timeout: 30000 }).not.toBeNull();

    // Along the deck to the door in the tower, and down the ladder behind it.
    await look(page, await aboard(page, [0.2, 3.2, 2.5]));
    await walkUpTo(page, 'Go below');
    await page.keyboard.press('e');
    await expect
      .poll(async () => (await ship(page)).aboard?.feet[1], { timeout: 30000 })
      .toBeLessThan(0);
    // Straight ahead along the passage, through the saloon and onto the bridge.
    await look(page, await aboard(page, [0.35, 0.7, -40]));
    await page.keyboard.down('w');
    await expect
      .poll(async () => (await ship(page)).aboard?.feet[2], { timeout: 60000 })
      .toBeLessThan(-10.5);
    await page.keyboard.up('w');
    await find(page, [0, -0.17, -12.38], 'Take the wheel');
    await page.keyboard.press('e');
    await expect(helm(page)).toContainText('Get up', { timeout: 30000 });

    const from = (await ship(page)).position[2];
    await page.keyboard.down('w');
    await expect
      .poll(async () => from - (await ship(page)).position[2], { timeout: 60000 })
      .toBeGreaterThan(15);
    await page.keyboard.up('w');
    await page.keyboard.press('e');
    await expect.poll(async () => (await ship(page)).course).not.toBeNull();

    const stood = (await ship(page)).aboard?.feet[2] ?? 0;
    await look(page, await aboard(page, [0, 0.7, 40]));
    await page.keyboard.down('w');
    await expect
      .poll(async () => ((await ship(page)).aboard?.feet[2] ?? 0) - stood, { timeout: 60000 })
      .toBeGreaterThan(3);
    await page.keyboard.up('w');

    // Read again from what was just written, she sails on with the same person on their feet in her.
    const before = await ship(page);
    await page.evaluate(async () => {
      const slot = 'main_slot_1' as Parameters<NonNullable<GameServices['persistence']>['load']>[0];
      await (window as Host).__BTK__?.persistence.load(slot);
    });
    await expect
      .poll(async () => before.position[2] - (await ship(page)).position[2], { timeout: 60000 })
      .toBeGreaterThan(6);
    const after = await ship(page);
    expect(after.course).toBeCloseTo(before.course ?? 0, 3);
    expect(after.aboard?.feet[2]).toBeCloseTo(before.aboard?.feet[2] ?? 0, 0);
    expect(after.hull).toBe(1);
    expect(errors).toEqual([]);
  },
);

test('a Mantis comes up into her bay, and goes out of it again', async ({ page }) => {
  await enter(page);
  const [x, y, z]: Vec3 = [-50, 0, -120];
  await outfit(page, {
    fleet: [
      { ...horizon, position: [x, y, z] },
      {
        ...{ ...lying, id: 2, vehicle: 'veh_manta', charge: 60, piloted: true },
        position: [x, -8.5, z + 8.1],
      },
    ],
  });
  await expect(helm(page)).toContainText('Go up into the bay', { timeout: 60000 });
  await page.keyboard.press('e');
  await expect.poll(async () => (await ship(page)).held, { timeout: 60000 }).toBe(2);
  await expect.poll(async () => (await ship(page)).aboard, { timeout: 60000 }).not.toBeNull();

  await expect(async () => {
    await find(page, [0, -0.25, 8.47], 'Launch the Mantis');
    await page.keyboard.press('e');
    // The swell can take it out of their hands between the two.
    await expect.poll(async () => (await ship(page)).held, { timeout: 5000 }).toBeNull();
  }).toPass({ timeout: 40000 });
  await page.keyboard.down('c');
  await expect
    .poll(async () => (await fleet(page))[1]?.position[1], { timeout: 60000 })
    .toBeLessThan(-8);
  await page.keyboard.up('c');
  const [her, manta] = await fleet(page);
  expect(her).toMatchObject({ held: null, aboard: null, piloted: false });
  expect(manta).toMatchObject({ piloted: true, hull: 1 });
});
