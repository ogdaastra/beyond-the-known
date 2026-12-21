import { expect, test, type Page } from '@playwright/test';
import { enter, face, feed, ground, menu, prompt, save, type Host } from './field';

const sled = [39, 71] as const;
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

/** Start from a kit that takes a long walk to put together. Nothing below touches it again. */
async function outfit(page: Page, kit: Record<string, unknown>) {
  await save(page);
  await page.evaluate(async (kit) => {
    const store = (window as Host).__BTK__?.persistence;
    const slot = 'main_slot_1' as Parameters<NonNullable<typeof store>['load']>[0];
    if (!store) throw new Error('No store');
    const envelope = JSON.parse(await store.exportSlot(slot)) as {
      sections: { expedition: { data: object } };
    };
    Object.assign(envelope.sections.expedition.data, kit);
    await store.importSave(JSON.stringify(envelope));
    await store.load(slot);
  }, kit);
}

test('a sled is opened, read and cut, once each, and stays that way', async ({ page }) => {
  test.setTimeout(150000);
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
  await expect(feed(page)).toContainText('Arc cutter', { timeout: 15000 });
  await page.keyboard.up('e');

  await reach(page, beside(-0.84, 1.9), beside(-0.84, 0.2), 0.95);
  await expect(prompt(page)).toContainText('Open the locker');
  await page.keyboard.down('e');
  await expect(feed(page)).toContainText('Hull panel', { timeout: 15000 });
  await page.keyboard.up('e');
  await expect(prompt(page)).toBeHidden();

  // With a cutter in the pack, the hand takes it up by itself.
  await outfit(page, {
    worn: { hand: 'itm_survey_pick' },
    pack: [{ item: 'itm_arc_cutter', count: 1 }],
  });
  await reach(page, beside(0.34, 1.9), beside(0.34, 0.2), 0.95);
  await expect(prompt(page)).toContainText('Cut the sealed bay');
  await page.keyboard.down('e');
  await expect(feed(page)).toContainText('Drive motor', { timeout: 20000 });
  await page.keyboard.up('e');

  await save(page);
  await enter(page);
  for (const along of [-0.84, 0.34]) {
    await reach(page, beside(along, 1.9), beside(along, 0.2), 0.95);
    await expect(prompt(page)).toBeHidden();
  }
  await page.keyboard.press('i');
  await expect(menu(page).getByRole('button', { name: 'Drive motor' })).toBeVisible();
  await menu(page).getByRole('tab', { name: 'Make' }).click();
  await expect(menu(page).getByRole('button', { name: /Arc cutter/ })).toBeVisible();
  expect(errors).toEqual([]);
});

test('the skimmer pulls a swimmer, spends its charge and takes a cell', async ({ page }) => {
  test.setTimeout(120000);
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
    await page.waitForTimeout(1200);
    const b = await at();
    return Math.hypot(b.x - a.x, b.z - a.z) / (b.t - a.t);
  };
  await page.keyboard.down('w');
  await page.waitForTimeout(300);
  const swimming = await travel();
  await page.keyboard.down('ShiftLeft');
  await page.waitForTimeout(300);
  expect(await travel()).toBeGreaterThan(swimming * 1.6);

  await expect(page.locator('.drive-reserve')).toContainText('Flat', { timeout: 30000 });
  await expect(page.locator('.hud')).toContainText('Skimmer flat. Press B to fit a power cell.');
  await page.keyboard.up('w');
  await page.keyboard.up('ShiftLeft');
  await page.keyboard.press('b');
  await expect(gauge).toHaveAttribute('aria-valuenow', '100');
  await expect(feed(page)).toContainText('Power cell');
  expect(errors).toEqual([]);
});
