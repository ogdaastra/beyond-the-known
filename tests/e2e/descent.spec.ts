import { expect, test, type Page } from './play';
import { bowl, bowls, levelOf } from '../../src/world/descent/plan';
import { drawLess, enter, face, outfit, record, type Host } from './field';

const height = (page: Page) =>
  page.evaluate(() => (window as Host).__BTK__?.render.camera.position.y ?? NaN);

test('a bowl on the slope can be swum up into, breathed from and recorded', async ({ page }) => {
  await page.setViewportSize({ width: 480, height: 270 });
  await enter(page);
  await drawLess(page);
  await outfit(page, { worn: { body: 'itm_pressure_suit' } });
  const [one] = bowls;
  if (!one) throw new Error('No bowls');
  const level = levelOf(one);
  const gauge = page.locator('.dive-reserve');

  await record(page, 'ruins_bowl_of_air', [one.x - 4.5, level - 0.6, one.z]);

  await face(page, [one.x, level - 2.5, one.z], [one.x, level + 1, one.z - 1]);
  await expect(gauge).toBeVisible();
  await page.keyboard.down('Space');
  await expect.poll(() => height(page), { timeout: 30_000 }).toBeGreaterThan(level);
  await page.keyboard.up('Space');
  await expect(gauge).toBeHidden({ timeout: 30_000 });
  // The stone keeps them in, and there is no air to climb out into above it.
  expect(await height(page)).toBeLessThan(level + bowl.high);
});
