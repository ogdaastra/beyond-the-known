import type { GameServices } from '../../src/contracts';
import { expect, test, type Page } from './play';
import { enter, face, look, make, menu, outfit, pass, prompt, thing } from './field';

type Host = Window & { __BTK__?: GameServices };

const eye = (page: Page) =>
  page.evaluate(() => (window as Host).__BTK__?.render.camera.position.toArray() ?? []);
const projector = (page: Page) =>
  page.evaluate(
    () => (window as Host).__BTK__?.render.scene.getObjectByName('wall-projector')?.visible,
  );

/** Turn to the first sign that hangs beside the machine in the craft, which is the one for tools. */
async function aimAtSign(page: Page) {
  const at = await page.evaluate(() => {
    const signs = (window as Host).__BTK__?.render.scene.getObjectByName('wall-signs');
    if (!signs) throw new Error('No signs');
    // It is a square metre, stretched. The first sign is near its upper corner on the left.
    const { x, y, z } = signs.localToWorld(signs.position.clone().set(0, 0.2, 0.25));
    return [x, y, z] as const;
  });
  await look(page, [...at]);
  // What is looked at is found once a frame, and a click before that is still on the machine.
  await pass(page, 0.3);
  return /Tools and lamps/;
}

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
  // Its signs stay beside it for as long as somebody stands there, and the eyes are back.
  await expect
    .poll(async () => {
      const after = await eye(page);
      return Math.hypot(...before.map((v, i) => v - (after[i] ?? 0)));
    })
    .toBeLessThan(0.05);
  expect(await projector(page)).toBe(true);

  // A click straight on one of the signs opens the hologram on that group.
  const group = await aimAtSign(page);
  await page.evaluate(() => {
    document.dispatchEvent(new MouseEvent('mousedown', { button: 0 }));
  });
  await expect(sheet.getByRole('tab', { selected: true })).toHaveAccessibleName(group);
  // A thing is chosen with one click, and made with one more.
  await expect(sheet.getByRole('tab')).not.toHaveCount(1);
  const cord = await thing(page, 'Horn cord');
  await cord.click();
  await expect(sheet.getByRole('status')).toBeEmpty();
  await cord.click();
  await expect(sheet.getByRole('status')).toContainText('made', { timeout: 60000 });
  // Whoever walks off leaves it.
  await page.keyboard.press('s');
  await expect(menu(page)).toBeHidden();
  await look(page, [20, 9, 85.2]);
  await expect.poll(() => projector(page)).toBe(false);
  expect(errors).toEqual([]);
});
