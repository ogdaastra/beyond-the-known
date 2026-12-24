import { expect, test, type Page } from './play';
import { beside, drawLess, enter, face, outfit, prompt, record, use, type Host } from './field';
import { valveStands, gateStands } from '../../src/world/expanse';
import { damperStands, vaneStands } from '../../src/world/fracture';
import { bridge, release } from '../../src/world/hollow';
import type { Vec3 } from '../../src/contracts';

// Skips the way down, as the other story tests do. Everything else is done as a player does it.
type Stands = readonly { readonly at: Vec3 }[];

const gear = { body: 'itm_fathom_suit', head: 'itm_rebreather', belt: 'itm_evening_lamp' };

async function set(page: Page, puzzle: string, stands: Stands, presses: readonly number[]) {
  await page.evaluate((puzzle) => {
    (window as Host).__BTK__?.bus.on('puzzle:state-changed', (now) => {
      if (now.puzzle === puzzle) document.body.dataset['puzzle'] = `${puzzle} ${now.state}`;
    });
  }, puzzle);
  for (const [i, times] of presses.entries()) {
    const { at } = stands[i] ?? {};
    if (!at) throw new Error('No stand');
    for (let n = 0; n < times; n++)
      await use(page, `${puzzle}_${String(i + 1)}`, [at[0], at[1] + 0.75, at[2]]);
  }
  await expect(page.locator('body')).toHaveAttribute('data-puzzle', `${puzzle} solved`);
}

async function every(page: Page, region: string, except: readonly string[] = []) {
  const finds = await page.evaluate(
    (region) =>
      (window as Host).__BTK__?.content.bundle.discoveries
        .filter((find) => find.region === region && find.location)
        .map(({ id }) => id as string) ?? [],
    region,
  );
  for (const id of finds.filter((id) => !except.includes(id)))
    await test.step(id, () => record(page, id));
}

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 360 });
  await enter(page);
  await drawLess(page);
  await outfit(page, { worn: gear });
});

test('everything in the trench and the vault under it can be found and worked', async ({
  page,
}) => {
  await every(page, 'drowned_expanse');
  await set(page, 'puz_expanse_pressure_bell', valveStands, [2, 3]);
  await set(page, 'puz_expanse_abyssal_gate', gateStands, [1, 2, 3]);
});

test('everything in the red country can be found and worked', async ({ page }) => {
  await every(page, 'the_fracture');
  await set(page, 'puz_fracture_nodal_bridge', vaneStands, [3, 4]);
  await set(page, 'puz_fracture_seam_descent', damperStands, [1, 1, 1, 1]);
});

for (const [name, puzzle, { stands, latch }, presses, other] of [
  ['held', 'puz_hollow_calibration_bridge', bridge, [0, 1, 2, 3], release],
  ['let go', 'puz_hollow_release_conduit', release, [3, 2, 1, 0], bridge],
] as const)
  test(`the hollow can be read to the end, and then ${name}`, async ({ page }) => {
    if (name === 'held') await every(page, 'the_hollow');
    await set(page, puzzle, [...stands, latch], [...presses, 1]);
    // Whichever is worked holds the other still for good.
    const [x, y, z] = other.stands[0]?.at ?? [0, 0, 0];
    const at: Vec3 = [x, y + 0.75, z];
    await face(page, await beside(page, at, 0), at);
    await expect(prompt(page)).toContainText('It has gone still');
  });
