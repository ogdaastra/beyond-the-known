import { expect, test, type Page } from './play';
import type { GameServices, Vec3 } from '../../src/contracts';
import { enter, face, make, menu, outfit, pass, prompt, save, type Host } from './field';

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

/** Leave the assembler. Two presses inside one slow frame would only count as one. */
async function putAway(page: Page) {
  await page.keyboard.press('v');
  await expect(menu(page)).toBeVisible();
  await page.keyboard.press('v');
  await expect(menu(page)).toBeHidden();
  await page.waitForFunction(() => !!document.pointerLockElement);
}

async function choose(page: Page, module: string) {
  await page.keyboard.press('v');
  await expect(menu(page)).toBeVisible();
  await menu(page).getByRole('button', { name: module }).first().click();
  await menu(page).getByRole('button', { name: 'Place', exact: true }).click();
  await expect(menu(page)).toBeHidden();
  await expect(builder(page)).toContainText(new RegExp(module, 'i'));
  await page.waitForFunction(() => !!document.pointerLockElement);
}

test('a first shelter goes up on land, holds what is in it, and is still there next time', async ({
  page,
}) => {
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
      itm_spar_lens: 1,
      itm_horn_fibre: 6,
      itm_horn_cord: 1,
    }),
    handled: ['itm_horn_cord', 'itm_horn_fibre', 'itm_alloy_plate'],
  });

  // Without the tool the list can be read, and says what is missing.
  await page.keyboard.press('v');
  await expect(menu(page)).toContainText('needs an assembler');
  await page.keyboard.press('v');
  await expect(menu(page)).toBeHidden();
  await face(page, [27.9, 8.3, 85.2], [29.7, 9.4, 85.2]);
  await expect(prompt(page)).toContainText('Fabricator');
  await page.keyboard.press('e');
  await make(page, 'Assembler');
  await expect(menu(page).getByRole('status')).toContainText('Press V');
  await page.keyboard.press('Escape');

  // Something is always said about a place that will not do.
  await face(page, [16, 8.1, 80], [24, 8, 80]);
  await choose(page, 'Round room');
  await expect(builder(page)).toHaveAttribute('data-blocked', '');
  await face(page, [16, 8.1, 80], [16, 8, 89]);
  await expect(builder(page)).toContainText('E · Build round room');
  await page.keyboard.press('e');
  await expect(builder(page)).toBeHidden();
  await expect(notices(page)).toContainText('Join an airlock', { timeout: 60000 });
  const { origin } = await home(page);

  await face(page, [16, 8.1, 80], [origin[0], origin[1] + 1.2, origin[2] - 3]);
  await choose(page, 'Airlock');
  await expect(builder(page)).toContainText('E · Build airlock');
  await page.keyboard.press('e');
  await expect(builder(page)).toBeHidden();
  await expect(notices(page)).toContainText('make more', { timeout: 60000 });
  const before = await home(page);
  expect(before.pieces).toHaveLength(2);
  // Three plates, two plates and one for the tool.
  expect(before.plates).toBe(4);

  await face(page, [9, 8.1, 84], [10.5, 8, 88.5]);
  await choose(page, 'Solar array');
  await expect(builder(page)).toContainText('E · Build solar array');
  await page.keyboard.press('e');
  await expect.poll(async () => (await home(page)).pieces.length).toBe(3);
  await putAway(page);

  // The doors open by themselves for somebody on foot.
  await face(page, [16, 8.1, 81.5], [origin[0], origin[1] + 1.62, origin[2]]);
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
  await page.keyboard.press('v');
  await menu(page).getByRole('button', { name: 'Take apart…' }).click();
  await expect(builder(page)).toContainText('Hold E · Take apart bunk');
  await face(
    page,
    [origin[0], origin[1] + 0.06, origin[2]],
    [origin[0], origin[1] + 0.1, origin[2] + 1.4],
  );
  await page.keyboard.down('e');
  await expect(builder(page)).toContainText('Take out what is inside first.');
  await page.keyboard.up('e');
  await putAway(page);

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
});

test('a room on the sea bed drains, and there is air to breathe in it', async ({ page }) => {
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
  await face(page, [-41, -12, -146], [-47, -13.6, -152]);
  await choose(page, 'Round room');
  // The current carries a swimmer while the list is open, so line up again.
  await face(page, [-41, -12, -146], [-47, -13.6, -152]);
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
  await expect.poll(async () => (await home(page)).pieces.length).toBe(2);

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
});
