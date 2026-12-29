import { expect, test, type Page } from './play';
import { drawLess, enter, face, outfit, prompt, record, use, type Front, type Host } from './field';
import { valveStands, gateStands } from '../../src/world/expanse';
import { damperStands, vaneStands } from '../../src/world/fracture';
import { bridge, release } from '../../src/world/hollow';
import type { Vec3 } from '../../src/contracts';

// Skips the way down, as the other story tests do. Everything else is done as a player does it.
const gear = { body: 'itm_fathom_suit', head: 'itm_rebreather', belt: 'itm_evening_lamp' };

/** Things that hang in the air or stand on a ring of stones, and a place to see them from. */
const seenFrom: Readonly<Record<string, Vec3>> = {
  city_three_boats: [154, -12.7, 65],
  expanse_steward_diving_alcove: [-64, -70.9, -296],
  // Out of the water that roars from it, which carries anybody in front of it away.
  expanse_pristine_trench_conduit: [-103, -169.5, -334],
  expanse_hung_bowl: [79.4, -144.6, -416],
  fracture_suspended_water_sheets: [-99, 4.3, 465],
  fracture_hovering_stone_slabs: [-99, 4.3, 465],
  hollow_anchor_first_sight: [-160, -197.4, 304],
  hollow_chorus_filaments: [-128.6, -230.9, 118.4],
  hollow_external_reference_mast: [-128.5, -230.9, 95],
  hollow_external_reference_port: [-128.5, -230.9, 95.6],
  hollow_dual_choice_diagram: [-128.8, -230.9, 125.6],
};

async function set(
  page: Page,
  puzzle: string,
  stands: readonly Front[],
  presses: readonly number[],
) {
  await page.evaluate((puzzle) => {
    (window as Host).__BTK__?.bus.on('puzzle:state-changed', (now) => {
      if (now.puzzle === puzzle) document.body.dataset['puzzle'] = `${puzzle} ${now.state}`;
    });
  }, puzzle);
  for (const [i, times] of presses.entries())
    for (let n = 0; n < times; n++) await use(page, `${puzzle}_${String(i + 1)}`, stands[i]);
  await expect(page.locator('body')).toHaveAttribute('data-puzzle', `${puzzle} solved`);
}

/**
 * Every find of a region but those that come with a control being worked, and those that are only
 * seen from the bell, which has a test of its own. Or one half of them, where all at once would take
 * longer than a slow machine has for a test.
 */
async function every(page: Page, region: string, half?: 'first' | 'second') {
  const finds = await page.evaluate(
    (region) =>
      (window as Host).__BTK__?.content.bundle.discoveries
        .filter(
          ({ id, location, region: at, trigger }) =>
            at === region && location && trigger !== 'interact' && !id.startsWith('flue_'),
        )
        .map(({ id }) => id) ?? [],
    region,
  );
  const middle = Math.ceil(finds.length / 2);
  const mine = half ? (half === 'first' ? finds.slice(0, middle) : finds.slice(middle)) : finds;
  expect(mine).not.toEqual([]);
  for (const id of mine) await test.step(id, () => record(page, id, seenFrom[id]));
}

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 360 });
  await enter(page);
  await drawLess(page);
  await outfit(page, { worn: gear });
});

/** Lets the sky go on to this second, wherever somebody is, and says what has come with it. */
const weatherAt = (page: Page, seconds: number) =>
  page.evaluate(async (seconds) => {
    const game = (window as Host).__BTK__;
    if (!game?.sky?.local) throw new Error('No weather here');
    const { sky, clock } = game;
    sky.pass(Math.max(0, seconds - sky.seconds));
    for (const until = clock.frame + 3; clock.frame < until;)
      await new Promise(requestAnimationFrame);
    const { local, rain } = sky;
    return { ...local, rain };
  }, seconds);

test('what was laid up in the first three seas can be found, and the last three have weather', async ({
  page,
}) => {
  for (const id of ['basin_mooring_stone', 'ruins_slung_block', 'city_three_boats'])
    await test.step(id, () => record(page, id, seenFrom[id]));

  await test.step('a storm over the deep moves whoever is in it', async () => {
    await face(page, [-74, -12, -404], [-20, -14, -440]);
    expect((await weatherAt(page, 700)).swell).toBeGreaterThan(0.6);
    const [x, z] = await page.evaluate(() => {
      const { position } = (window as Host).__BTK__?.render.camera ?? {};
      return [position?.x ?? 0, position?.z ?? 0] as const;
    });
    await page.waitForFunction(
      ([x, z]) => {
        const { position } = (window as Host).__BTK__?.render.camera ?? {};
        return !!position && Math.hypot(position.x - x, position.z - z) > 0.4;
      },
      [x, z] as const,
    );
  });
  await test.step('dust comes down through the water', async () => {
    await face(page, [-120, -8, 620], [-90, -14, 660]);
    expect((await weatherAt(page, 2150)).silt).toBeGreaterThan(0.6);
  });
  await test.step('it rains under the land', async () => {
    await face(page, [-60, -235, 92], [-130, -215, 110]);
    const { breath, rain } = await weatherAt(page, 2190);
    expect(breath).toBeGreaterThan(0.6);
    expect(rain).toBeGreaterThan(0.2);
  });
});

test(
  'the first half of what is in the trench and the vault under it can be found',
  { tag: '@long' },
  async ({ page }) => {
    await every(page, 'drowned_expanse', 'first');
  },
);

test(
  'the rest of what is in the trench and the vault can be found',
  { tag: '@long' },
  async ({ page }) => {
    await every(page, 'drowned_expanse', 'second');
  },
);

test(
  'all that can be worked in the trench and the vault can be',
  { tag: '@long' },
  async ({ page }) => {
    await set(page, 'puz_expanse_pressure_bell', valveStands, [2, 3]);
    await set(page, 'puz_expanse_abyssal_gate', gateStands, [1, 2, 3]);
  },
);

test('everything in the red country can be found', { tag: '@long' }, async ({ page }) => {
  await every(page, 'the_fracture');
});

test(
  'everything in the red country can be worked once the sea gate is open',
  { tag: '@long' },
  async ({ page }) => {
    await set(page, 'puz_fracture_nodal_bridge', vaneStands, [3, 4]);
    // There is no dry way down until the one at the bottom of the sea has been opened.
    const [stand] = damperStands;
    if (!stand) throw new Error('No dampers');
    const {
      at: [x, y, z],
      turn,
    } = stand;
    await face(
      page,
      [x + 1.7 * Math.sin(turn), y + 0.1, z + 1.7 * Math.cos(turn)],
      [x, y + 0.9, z],
    );
    await expect(prompt(page)).toContainText('Something far below still holds it');
    await set(page, 'puz_expanse_abyssal_gate', gateStands, [1, 2, 3]);
    await set(page, 'puz_fracture_seam_descent', damperStands, [1, 1, 1, 1]);
  },
);

for (const [name, puzzle, { stands, latch }, presses, other] of [
  ['held', 'puz_hollow_calibration_bridge', bridge, [0, 1, 2, 3], release],
  ['let go', 'puz_hollow_release_conduit', release, [3, 2, 1, 0], bridge],
] as const)
  test(
    `the hollow can be read to the end, and then ${name}`,
    { tag: '@long' },
    async ({ page }) => {
      if (name === 'held') await every(page, 'the_hollow');
      await set(page, puzzle, [...stands, latch], [...presses, 1]);
      // Whichever is worked holds the other still for good.
      const { at, turn = 0 } = other.stands[0] ?? { at: [0, 0, 0] };
      const front: Vec3 = [at[0] + 1.7 * Math.sin(turn), at[1] + 0.1, at[2] + 1.7 * Math.cos(turn)];
      await face(page, front, [at[0], at[1] + 0.9, at[2]]);
      await expect(prompt(page)).toContainText('It has gone still');
    },
  );
