import { expect, test, type Page } from './play';
import {
  enter,
  face,
  feed,
  ground,
  menu,
  outfit,
  pass,
  prompt,
  save,
  scanPiece,
  thing,
  type Host,
} from './field';

const sled = [39, 69] as const;
const heading = 2.7;
/** A point in the first sled's own space, in the world. */
function beside(along: number, across: number): readonly [number, number] {
  const cos = Math.cos(heading);
  const sin = Math.sin(heading);
  return [sled[0] + along * cos + across * sin, sled[1] - along * sin + across * cos];
}

async function reach(
  page: Page,
  stand: readonly [number, number],
  aim: readonly [number, number],
  height: number,
) {
  const base = await ground(page, ...sled);
  await face(
    page,
    [stand[0], (await ground(page, ...stand)) + 0.1, stand[1]],
    [aim[0], base + height, aim[1]],
  );
}

test('a sled is opened, read and cut once, and broken pieces give away how a tool is made', async ({
  page,
}) => {
  await page.setViewportSize({ width: 640, height: 360 });
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await enter(page);

  // The sealed bay names what it needs.
  await reach(page, beside(0.34, 1.9), beside(0.34, 0.2), 0.95);
  await expect(prompt(page)).toContainText('needs an Arc cutter');
  await expect(prompt(page)).toHaveAttribute('data-blocked', '');

  await reach(page, beside(-3.1, -0.2), beside(-1.6, -0.18), 1.1);
  await expect(prompt(page)).toContainText('Study the data plate');
  await page.keyboard.down('e');
  await expect(page.locator('.hud-notification[data-kind="note"]')).toBeVisible({ timeout: 60000 });
  await page.keyboard.up('e');

  await reach(page, beside(-0.84, 1.9), beside(-0.84, 0.2), 0.95);
  await expect(prompt(page)).toContainText('Open the locker');
  await page.keyboard.down('e');
  await expect(feed(page)).toContainText('Hull panel', { timeout: 60000 });
  await page.keyboard.up('e');
  await expect(prompt(page)).toBeHidden();

  // With a cutter in the pack, the hand takes it up by itself.
  await outfit(page, {
    worn: { hand: 'itm_survey_pick' },
    pack: [
      { item: 'itm_arc_cutter', count: 1, charge: 0 },
      { item: 'itm_power_cell', count: 1 },
    ],
  });
  await reach(page, beside(0.34, 1.9), beside(0.34, 0.2), 0.95);
  // Not while it is empty. A power cell goes in by hand.
  await expect(prompt(page)).toContainText('Arc cutter empty, press B');
  await page.keyboard.press('b');
  await expect(prompt(page)).toContainText('Cut the sealed bay');
  await page.keyboard.down('e');
  await expect(feed(page)).toContainText('Drive motor', { timeout: 60000 });
  await page.keyboard.up('e');

  // Two broken ones under water are enough to make a cutter.
  await scanPiece(page, 'frg_bay_1', 'arc_cutter_case', '1 of 2');
  await scanPiece(page, 'frg_bay_5', 'arc_cutter_part', 'Blueprint complete');

  await save(page);
  await enter(page);
  for (const along of [-0.84, 0.34]) {
    await reach(page, beside(along, 1.9), beside(along, 0.2), 0.95);
    await expect(prompt(page)).toBeHidden();
  }
  await page.keyboard.press('i');
  await expect(menu(page).getByRole('button', { name: 'Drive motor' })).toBeVisible();
  await page.keyboard.press('i');
  await face(page, [27.9, 8.3, 85.2], [29.7, 9.4, 85.2]);
  await expect(prompt(page)).toContainText('Fabricator');
  await page.keyboard.press('e');
  await expect(await thing(page, /Arc cutter/)).toBeVisible();
  expect(errors).toEqual([]);
});

test('the skimmer pulls a swimmer, spends its charge and changes its battery', async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 360 });
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await enter(page);
  await outfit(page, {
    worn: { drive: 'itm_skimmer' },
    drive: 0.03,
    pack: [{ item: 'itm_power_cell', count: 1 }],
  });
  // Open water, level, with room to run north.
  await face(page, [-46, -4, -66], [-46, -2.5, -90]);
  const gauge = page.getByRole('meter', { name: 'Drive charge' });
  await expect(gauge).toBeVisible();
  const travel = async () => {
    const at = () =>
      page.evaluate(() => {
        const host = (window as Host).__BTK__;
        const p = host?.render.camera.position;
        return { x: p?.x ?? 0, z: p?.z ?? 0, t: host?.clock.elapsed ?? 0 };
      });
    const a = await at();
    await pass(page, 1);
    const b = await at();
    return Math.hypot(b.x - a.x, b.z - a.z) / (b.t - a.t);
  };
  await page.keyboard.down('w');
  await pass(page, 0.3);
  const swimming = await travel();
  await page.keyboard.down('ShiftLeft');
  await pass(page, 0.3);
  expect(await travel()).toBeGreaterThan(swimming * 1.6);

  await expect(page.locator('.drive-reserve')).toContainText('Flat', { timeout: 90000 });
  await expect(page.locator('.hud')).toContainText(
    'Skimmer flat. Press B to change its power cell.',
  );
  await page.keyboard.up('w');
  await page.keyboard.up('ShiftLeft');
  await page.keyboard.press('b');
  await expect(gauge).toHaveAttribute('aria-valuenow', '100');
  // The spent one is in the pack, and goes into the charger of the craft.
  await page.keyboard.press('i');
  await expect(menu(page).getByRole('button', { name: 'Power cell, 0% charged' })).toBeVisible();
  await page.keyboard.press('i');
  await face(page, [28.9, 8.3, 85.4], [28.9, 9.6, 84]);
  await expect(prompt(page)).toContainText('Charge power cell');
  await page.keyboard.press('e');
  await expect(prompt(page)).toContainText(/Take power cell · [1-9]\d?%/);
  await page.keyboard.press('e');
  await expect(feed(page)).toContainText('Power cell');
  expect(errors).toEqual([]);
});
