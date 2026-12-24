import type { GameServices } from '../../src/contracts';
import { expect, test, type Page } from './play';
import { enter, face, make, menu, outfit, prompt } from './field';

type Host = Window & { __BTK__?: GameServices };

const eye = (page: Page) =>
  page.evaluate(() => (window as Host).__BTK__?.render.camera.position.toArray() ?? []);
const projector = (page: Page) =>
  page.evaluate(
    () => (window as Host).__BTK__?.render.scene.getObjectByName('wall-projector')?.visible,
  );

test('the fabricator holds its own hologram up beside it, and takes it back', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await enter(page);
  await outfit(page, {
    pack: [{ item: 'itm_horn_fibre', count: 4 }],
    handled: ['itm_horn_fibre'],
  });
  await face(page, [27.9, 8.3, 85.2], [29.7, 9.4, 85.2]);
  await expect(prompt(page)).toContainText('Fabricator');
  const before = await eye(page);
  await page.keyboard.press('e');
  const sheet = page.getByRole('dialog', { name: 'Fabricator' });
  await expect(sheet).toHaveAttribute('data-stood', '');
  for (const name of ['Make', 'Track', 'Close'])
    await expect(sheet.getByRole('button', { name, exact: true })).toBeInViewport({ ratio: 1 });
  // It hangs in the world, on the right of the machine, and the game goes on.
  const box = await sheet.boundingBox();
  expect((box?.x ?? 0) + (box?.width ?? 0) / 2).toBeGreaterThan(660);
  expect(await page.evaluate(() => (window as Host).__BTK__?.clock.paused)).toBe(false);
  await make(page, 'Horn cord');
  await page.keyboard.press('Escape');
  await expect(menu(page)).toBeHidden();
  await expect.poll(() => projector(page)).not.toBe(true);
  const after = await eye(page);
  expect(Math.hypot(...before.map((v, i) => v - (after[i] ?? 0)))).toBeLessThan(0.05);
  expect(errors).toEqual([]);
});
