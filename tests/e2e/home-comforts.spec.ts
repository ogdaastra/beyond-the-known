import { expect, test } from './play';
import type { GameServices, Vec3 } from '../../src/contracts';
import { enter, face, menu, outfit, pass, prompt, save, type Host } from './field';

const origin: Vec3 = [-47, -13.2, -142];
const at = (x: number, y: number, z: number): Vec3 => [origin[0] + x, origin[1] + y, origin[2] + z];
const piece = (id: number, module: string, more: object) => ({
  ...{ id, module, x: 0, y: 0, z: 0, turn: 0, host: null, bay: null, depth: 12 },
  ...more,
});

test('a home has something to find out, something to look at, and somewhere to sit', async ({
  page,
}) => {
  await page.setViewportSize({ width: 640, height: 360 });
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await enter(page);
  await outfit(page, {
    pack: [
      { item: 'itm_shell_chalk', count: 9 },
      { item: 'itm_glow_gel', count: 5 },
    ],
    handled: ['itm_shell_chalk', 'itm_glow_gel'],
    habitats: [
      {
        ...{ id: 1, origin, heading: 0, charge: 100, storage: [] },
        pieces: [
          piece(1, 'hab_room', {}),
          piece(2, 'hab_airlock', { x: -4.5, turn: 2 }),
          piece(3, 'hab_window', { z: -4, turn: 1 }),
          piece(4, 'hab_lab', { host: 1, bay: 0 }),
          piece(5, 'hab_holo', { host: 1, x: -0.9, z: 0.9 }),
        ],
      },
    ],
  });

  // An experiment takes what it needs, and goes on by itself.
  await face(page, at(0.8, 0.1, -0.8), at(2.4, 1.1, -2.4));
  await expect(prompt(page)).toContainText('Laboratory');
  await page.keyboard.press('e');
  await menu(page).locator('[data-key="try-exp_scrubbed_air"]').click();
  await menu(page).getByRole('button', { name: 'Begin', exact: true }).click();
  await page.keyboard.press('Escape');
  await expect(menu(page)).toBeHidden();
  await expect(prompt(page)).toContainText('ready in');
  await save(page);
  const kept = await page.evaluate(async () => {
    const store = (window as Host).__BTK__?.persistence;
    const slot = 'main_slot_1' as Parameters<NonNullable<GameServices['persistence']>['load']>[0];
    return store ? await store.exportSlot(slot) : '';
  });
  expect(kept).toContain('"trial":"exp_scrubbed_air"');

  // With nothing scanned yet, the table says what it is waiting for.
  await face(page, at(0.6, 0.1, -0.4), at(-0.9, 0.5, 0.9));
  await expect(prompt(page)).toContainText('scan an animal first');

  // Down by the window, for as long as nobody wants to walk.
  const eye = () =>
    page.evaluate(() => (window as Host).__BTK__?.render.camera.position.toArray() as Vec3);
  await face(page, at(0, 0.1, -2.4), at(0, 0.42, -4.6));
  await expect(prompt(page)).toContainText('Sit by the window');
  const chair = page.locator('.helm-prompt[data-kind="chair"]');
  await page.keyboard.press('e');
  await expect(chair).toContainText('Let some time go by');
  await expect(prompt(page)).toBeHidden();
  await page.keyboard.down('s');
  await pass(page, 0.4);
  await page.keyboard.up('s');
  await expect(chair).toBeHidden();
  await pass(page, 1);
  expect((await eye())[1]).toBeGreaterThan(origin[1] + 1.5);
  expect(errors).toEqual([]);
});
