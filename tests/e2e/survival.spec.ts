import { expect, test, type Page } from './play';
import type { Vec3 } from '../../src/contracts';
import { enterGame, skipOpening } from '../enter-game';
import {
  enter,
  face,
  ground,
  menu,
  nearest,
  noticed,
  outfit,
  prompt,
  watchNotices,
  type Host,
} from './field';

const gauge = (page: Page, kind: 'body' | 'warmth' | 'dive' | 'water' | 'food') =>
  page.locator(`.${kind}-reserve`);
const body = (page: Page) =>
  page.evaluate(() => {
    const now = (window as Host).__BTK__?.survival;
    if (!now) throw new Error('No survival');
    const { mode, warmth, condition, food, water, temperature } = now;
    return { mode, warmth, condition, food, water, temperature };
  });
const stack = (item: string, count: number) => ({ item, count });

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 360 });
});

test('the difficulty is chosen before a game, kept by its save and open to change', async ({
  page,
}) => {
  const settings = async () => {
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    return page.locator('dialog[open]').getByLabel('Difficulty');
  };
  await page.goto('/');
  const choice = page.locator('.title-screen').getByLabel('Difficulty');
  await expect(choice).toHaveValue('expedition');
  await choice.selectOption('survival');
  await expect(page.locator('.title-screen')).toContainText('hunger and thirst');
  await enterGame(page);

  await expect(await settings()).toHaveValue('survival');
  const help = page.locator('dialog[open]').getByLabel('Weaker currents when you swim');
  await expect(help).toBeDisabled();
  await page.locator('dialog[open]').getByLabel('Difficulty').selectOption('explorer');
  await help.check();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Saves', exact: true }).click();
  await page.getByText('Save now').click();
  await expect(page.locator('.save-controls')).toContainText('Saved on this device.');

  await page.reload();
  await enterGame(page, true);
  await expect(await settings()).toHaveValue('explorer');
  await expect(help).toBeChecked();
});

test('permanent death is asked for twice, and erases the save of whoever dies', async ({
  page,
}) => {
  await page.goto('/?debug&title');
  const title = page.locator('.title-screen');
  const click = (name: string) => page.getByRole('button', { name, exact: true }).click();
  const choice = title.getByLabel('Permanent death');
  await expect(choice).not.toBeChecked({ timeout: 60000 });
  await choice.check();
  await expect(title).toContainText('erased for good');
  await click('New game');
  await expect(title).toContainText('Start with permanent death?');
  await expect(page.getByRole('button', { name: 'Cancel' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(choice).toBeChecked();
  await click('New game');
  await click('Start with one life');
  await skipOpening(page);
  await title.waitFor({ state: 'detached' });

  // A loaded save still has it, and the title says so. There is no copy to go back to.
  await page.reload();
  await expect(title).toContainText('Permanent death', { timeout: 60000 });
  await click('Manage saves');
  const slot = page.getByRole('region', { name: /^Slot 1/ });
  await expect(slot).toContainText('Permanent death');
  await expect(slot.getByRole('button', { name: 'Copy' })).toBeDisabled();
  await click('Back to title');
  await enterGame(page, true);
  await outfit(page, {}, 1230, { mode: 'survival', warmth: 0, condition: 0.1 });

  const end = page.locator('.last-page');
  await expect(end).toContainText('Your expedition ends here.', { timeout: 120000 });
  await expect(end).toContainText('it has been erased');
  // Leaving the page is when the game would save itself.
  await page.evaluate(() => {
    (window as Host).__BTK__?.bus.emit('save:requested', { reason: 'auto' });
  });
  await click('Back to title');
  await expect(page.getByRole('button', { name: 'New game', exact: true })).toBeFocused({
    timeout: 60000,
  });
  await expect(page.getByRole('button', { name: 'Continue' })).toHaveCount(0);
  await expect(choice).not.toBeChecked();
});

test('cold shows, a heat pack answers it, and a collapse ends in the survey craft', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await enter(page);
  await watchNotices(page);
  await expect(gauge(page, 'body')).toBeHidden();
  await expect(gauge(page, 'warmth')).toBeHidden();

  // The middle of a clear night, already chilled, on level ground.
  const fell = [16, 80] as const;
  const kit = {
    pack: [stack('itm_heat_pack', 1), stack('itm_alloy_plate', 7), stack('itm_glass_sand', 3)],
    worn: { hand: 'itm_survey_pick', body: 'itm_thermal_lining' },
  };
  await outfit(page, kit, 1230, { mode: 'survival', warmth: 0.204 });
  await face(page, [fell[0], (await ground(page, ...fell)) + 0.1, fell[1]], [60, 14, 80]);
  await expect(gauge(page, 'warmth')).toContainText('Freezing', { timeout: 180000 });
  await noticed(page, 'Very cold');
  const cold = await body(page);
  expect(cold.temperature).toBeLessThan(6);
  await page.keyboard.press('g');
  await expect.poll(async () => (await body(page)).warmth).toBeGreaterThan(cold.warmth + 0.3);

  // Nothing left to give.
  await outfit(page, kit, 1230, { mode: 'survival', warmth: 0, condition: 0.1 });
  await face(page, [fell[0], (await ground(page, ...fell)) + 0.1, fell[1]], [60, 14, 80]);
  await expect(page.locator('.rest-veil:not([hidden])').first()).toBeVisible({ timeout: 240000 });
  await noticed(page, 'You come round in the survey craft.', 60000);
  const after = await body(page);
  expect(after.condition).toBeGreaterThan(0.3);
  expect(after.warmth).toBeGreaterThan(0.6);
  // Warm inside, whatever it is like out there.
  await expect.poll(async () => (await body(page)).temperature).toBe(19);

  // What was worn, and what is meant for an emergency, stays with the explorer.
  await page.keyboard.press('i');
  await expect(menu(page)).toContainText('Your field bag is');
  await expect(menu(page).getByRole('button', { name: 'Quilted lining' })).toBeVisible();
  await expect(menu(page).getByRole('button', { name: 'Heat pack' })).toBeVisible();
  await expect(menu(page).getByRole('button', { name: /^Flakeiron plate/ })).toHaveCount(0);
  await page.keyboard.press('i');
  await expect(menu(page)).toBeHidden();
  await page.waitForFunction(() => !!document.pointerLockElement);

  // The slope can carry somebody a little way before they fall.
  const [x, floor, z] = await page.evaluate((): Vec3 => {
    const { scene } = (window as Host).__BTK__?.render ?? {};
    const bag = scene?.getObjectByName('field-bags')?.children[0];
    if (!bag) throw new Error('No field bag');
    return [bag.position.x, bag.position.y, bag.position.z];
  });
  await face(page, [x - 1.6, (await ground(page, x - 1.6, z)) + 0.1, z], [x, floor + 0.3, z]);
  await expect(prompt(page)).toContainText('Take your things back');
  await page.keyboard.press('e');
  await noticed(page, 'You have your things back.');
  await page.keyboard.press('i');
  await expect(menu(page).getByRole('button', { name: 'Flakeiron plate, 7' })).toBeVisible();
  await expect(menu(page)).not.toContainText('Your field bag');
  expect(errors).toEqual([]);
});

test('a vent warms, then burns, and a suit has a depth it is made for', async ({ page }) => {
  await enter(page);
  await watchNotices(page);
  const [x, z] = await nearest(page, 'dep_vent_sulphur');
  await outfit(page, { pack: [] }, 300, { warmth: 0.4 });
  const vent = await ground(page, x, z);
  const beside = await ground(page, x - 4.5, z);
  await face(page, [x - 4.5, beside + 0.4, z], [x, vent + 0.3, z]);
  // Beside it the water gives warmth back.
  const near = await body(page);
  await expect.poll(async () => (await body(page)).warmth).toBeGreaterThan(near.warmth + 0.005);
  expect((await body(page)).condition).toBe(1);
  const edge = await ground(page, x, z + 0.7);
  await face(page, [x, edge + 0.1, z + 0.7], [x, vent + 0.2, z]);
  await noticed(page, 'The water scalds.');
  await expect(gauge(page, 'body')).toContainText('Scalding');

  const deep = [-88, -285] as const;
  const bed = await ground(page, ...deep);
  await face(page, [deep[0], bed + 0.4, deep[1]], [deep[0], bed + 4, deep[1] + 20]);
  await expect(gauge(page, 'dive')).toContainText('/ 28 m');
  await noticed(page, 'This suit is made for 28 metres of water.');
  await outfit(page, { worn: { body: 'itm_pressure_suit' } }, 300, { condition: 1, warmth: 1 });
  await face(page, [deep[0], bed + 0.4, deep[1]], [deep[0], bed + 4, deep[1] + 20]);
  await expect(gauge(page, 'dive')).toBeVisible();
  await expect(gauge(page, 'dive')).not.toContainText('/ 28 m');
  await page.keyboard.press('i');
  await expect(menu(page)).toContainText('good to 70 m');
});
