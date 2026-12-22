import { expect, test, type Page } from '@playwright/test';
import { enterGame } from '../enter-game';
import { enter, face, ground, menu, outfit, prompt, type Host } from './field';

/**
 * Every notice drawn on the HUD so far. One stays up for four seconds, which a slow machine can
 * spend on the few frames between a move and the check that follows it.
 */
const watchNotices = (page: Page) =>
  page.evaluate(() => {
    const stack = document.querySelector('.hud-notifications');
    if (!stack) throw new Error('No notices');
    const shown = new Set<string>();
    new MutationObserver(() => {
      for (const { textContent } of stack.children) if (textContent) shown.add(textContent);
      document.body.dataset['notices'] = [...shown].join('\n');
    }).observe(stack, { childList: true, subtree: true, characterData: true });
  });
const noticed = (page: Page, text: string, timeout = 5000) =>
  expect(page.locator('body')).toHaveAttribute('data-notices', new RegExp(text), { timeout });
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
  test.setTimeout(180000);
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
  await page.locator('dialog[open]').getByLabel('Difficulty').selectOption('explorer');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await page.getByText('Saves', { exact: true }).click();
  await page.getByText('Save now').click();
  await expect(page.locator('.save-controls')).toContainText('Saved on this device.');

  await page.reload();
  await enterGame(page, true);
  await expect(await settings()).toHaveValue('explorer');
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

  // The middle of a clear night, already chilled.
  const kit = {
    pack: [stack('itm_heat_pack', 1), stack('itm_alloy_plate', 7), stack('itm_glass_sand', 3)],
    worn: { hand: 'itm_survey_pick', body: 'itm_thermal_lining' },
  };
  await outfit(page, kit, 1230, { mode: 'survival', warmth: 0.21 });
  await face(page, [40, (await ground(page, 40, 96)) + 0.1, 96], [60, 14, 80]);
  await expect(gauge(page, 'warmth')).toContainText('Freezing', { timeout: 60000 });
  await noticed(page, 'Very cold');
  const cold = await body(page);
  expect(cold.temperature).toBeLessThan(6);
  await page.keyboard.press('g');
  await expect.poll(async () => (await body(page)).warmth).toBeGreaterThan(cold.warmth + 0.3);

  // Nothing left to give.
  await outfit(page, kit, 1230, { mode: 'survival', warmth: 0, condition: 0.1 });
  const fell = [40, 96] as const;
  await face(page, [fell[0], (await ground(page, ...fell)) + 0.1, fell[1]], [60, 14, 80]);
  await expect(page.locator('.rest-veil:not([hidden])').first()).toBeVisible({ timeout: 90000 });
  await noticed(page, 'You come round in the survey craft.', 60000);
  const after = await body(page);
  expect(after.condition).toBeGreaterThan(0.3);
  expect(after.warmth).toBeGreaterThan(0.6);
  // Warm inside, whatever it is like out there.
  await expect.poll(async () => (await body(page)).temperature).toBe(19);

  // What was worn, and what is meant for an emergency, stays with the explorer.
  await page.keyboard.press('i');
  await expect(menu(page)).toContainText('Your field bag is');
  await expect(menu(page).getByRole('button', { name: 'Thermal lining' })).toBeVisible();
  await expect(menu(page).getByRole('button', { name: 'Heat pack' })).toBeVisible();
  await expect(menu(page).getByRole('button', { name: /^Alloy plate/ })).toHaveCount(0);
  await page.keyboard.press('i');

  const floor = await ground(page, ...fell);
  await face(page, [fell[0] - 1.6, floor + 0.1, fell[1]], [fell[0], floor + 0.3, fell[1]]);
  await expect(prompt(page)).toContainText('Take your things back');
  await page.keyboard.press('e');
  await noticed(page, 'You have your things back.');
  await page.keyboard.press('i');
  await expect(menu(page).getByRole('button', { name: 'Alloy plate, 7' })).toBeVisible();
  await expect(menu(page)).not.toContainText('Your field bag');
  expect(errors).toEqual([]);
});

test('a vent warms, then burns, and a suit has a depth it is made for', async ({ page }) => {
  await enter(page);
  await watchNotices(page);
  const [x, z] = [-42.1, -29.8] as const;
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

  const deep = [-74, -30] as const;
  const bed = await ground(page, ...deep);
  await face(page, [deep[0], bed + 0.4, deep[1]], [deep[0] + 20, bed + 4, deep[1]]);
  await expect(gauge(page, 'dive')).toContainText('/ 28 m');
  await noticed(page, 'This suit is made for 28 metres of water.');
  await outfit(page, { worn: { body: 'itm_pressure_suit' } }, 300, { condition: 1, warmth: 1 });
  await face(page, [deep[0], bed + 0.4, deep[1]], [deep[0] + 20, bed + 4, deep[1]]);
  await expect(gauge(page, 'dive')).toBeVisible();
  await expect(gauge(page, 'dive')).not.toContainText('/ 28 m');
  await page.keyboard.press('i');
  await expect(menu(page)).toContainText('good to 50 m');
});
