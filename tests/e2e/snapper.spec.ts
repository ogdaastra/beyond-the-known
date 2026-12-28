import type { Vec3 } from '../../src/contracts';
import type { Photo } from '../../src/expedition/photos';
import { drawLess, enter, face, make, menu, outfit, pass, prompt, save, wall } from './field';
import { expect, test, type Page } from './play';

const origin: Vec3 = [-47, -13.2, -142];
const at = (x: number, y: number, z: number): Vec3 => [origin[0] + x, origin[1] + y, origin[2] + z];
const piece = (id: number, module: string, more: object) => ({
  ...{ id, module, x: 0, y: 0, z: 0, turn: 0, host: null, bay: null, depth: 12 },
  ...more,
});

type Host = Window & {
  __BTK__?: {
    snapper?: {
      photos: { all: readonly Photo[]; sound(photo: Photo): Promise<Blob | null> };
      view: unknown;
    };
    photoWall?: { view: unknown };
  };
};
const photos = (page: Page) =>
  page.evaluate(() => [...((window as Host).__BTK__?.snapper?.photos.all ?? [])]);
/** How large the sound is that the first of them has with it. */
const heard = (page: Page) =>
  page.evaluate(async () => {
    const { photos } = (window as Host).__BTK__?.snapper ?? {};
    const [photo] = photos?.all ?? [];
    return (photo && (await photos?.sound(photo))?.size) ?? 0;
  });
const held = (page: Page, what: 'snapper' | 'photoWall') =>
  page.evaluate((what) => !!(window as Host).__BTK__?.[what]?.view, what);

test('a photo goes from the camera through the bodger to a wall, and hangs there after a reload', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await enter(page);
  await drawLess(page);
  await outfit(page, {
    pack: [
      { item: 'itm_snapper', count: 1 },
      { item: 'itm_horn_fibre', count: 2 },
    ],
    handled: ['itm_horn_fibre'],
    habitats: [
      {
        ...{ id: 1, origin, heading: 0, charge: 100, storage: [] },
        pieces: [
          piece(1, 'hab_room', {}),
          piece(2, 'hab_airlock', { x: -4.5, turn: 2 }),
          piece(3, 'hab_fabricator', { host: 1, bay: 1 }),
          piece(4, 'hab_locker', { host: 1, bay: 0 }),
        ],
      },
    ],
  });

  // Both hands hold it up, and one press takes the picture.
  await face(page, at(1, 0.1, 0.9), at(2.23, 1.6, 2.04));
  await page.keyboard.press('p');
  await expect.poll(() => held(page, 'snapper')).toBe(true);
  await page.keyboard.press('f');
  await expect.poll(async () => (await photos(page)).length).toBe(1);
  const [photo] = await photos(page);
  expect(photo?.printed).toBe(false);
  await page.keyboard.press('p');
  await expect.poll(() => held(page, 'snapper')).toBe(false);

  // Any bodger has it on a shelf of its own.
  await face(page, at(-0.3, 0.1, -0.3), at(-2.4, 1.45, -2.4));
  await expect(wall(page)).toHaveAttribute('data-stood', '');
  await make(page, 'Day 1');
  await expect.poll(async () => (await photos(page))[0]?.printed, { timeout: 20_000 }).toBe(true);

  // It is handed over, and goes where they look.
  await face(page, at(1, 0.1, 0.9), at(2.23, 1.6, 2.04));
  await expect.poll(() => held(page, 'photoWall')).toBe(true);
  await expect(prompt(page)).toContainText('Hang it here');
  await page.keyboard.press('e');
  await expect.poll(async () => (await photos(page))[0]?.hung?.home).toBe(1);
  await expect(prompt(page)).toContainText('Take down Day 1');
  // What was heard with it is only complete some seconds after it was taken.
  await expect.poll(() => heard(page), { timeout: 20_000 }).toBeGreaterThan(20_000);
  await save(page);

  await enter(page);
  await page.evaluate(async () => {
    const { persistence } =
      (window as Host & { __BTK__?: { persistence: { load(slot: string): Promise<void> } } })
        .__BTK__ ?? {};
    await persistence?.load('main_slot_1');
  });
  await face(page, at(1, 0.1, 0.9), at(2.23, 1.6, 2.04));
  await expect(prompt(page)).toContainText('Take down Day 1');
  await expect(page.locator('.hud-notifications')).toContainText('The photo sounds like it did');
  await page.keyboard.press('e');
  await expect.poll(() => held(page, 'photoWall')).toBe(true);
  await pass(page, 0.5);

  // Bare hands put it in the sleeve, and the jotter has it there.
  await page.keyboard.press('h');
  await expect.poll(() => held(page, 'photoWall')).toBe(false);
  await page.keyboard.press('Tab');
  await menu(page).getByRole('tab', { name: 'Photos' }).click();
  await expect(menu(page)).toContainText('In the sleeve');
  await menu(page).getByRole('button', { name: 'Hold', exact: true }).click();
  await expect.poll(() => held(page, 'photoWall')).toBe(true);
  await menu(page).waitFor({ state: 'hidden' });

  // With a print in hand a locker is a place for it, and opens as ever once the hands are free.
  const locker = (y: number) => face(page, at(0.4, 0.1, -0.4), at(1.616, y, -1.616));
  await locker(1.3);
  await expect(prompt(page)).toContainText('Hang it here');
  await page.keyboard.press('e');
  await expect.poll(async () => (await photos(page))[0]?.hung?.home).toBe(1);
  await expect.poll(() => held(page, 'photoWall')).toBe(false);
  const y = (await photos(page))[0]?.hung?.at[1] ?? 0;
  await locker(y);
  await expect(prompt(page)).toContainText('Take down Day 1');
  await locker(0.5);
  await expect(prompt(page)).toContainText('Lockers');
  await page.keyboard.press('e');
  await expect(menu(page)).toBeVisible();
  expect(errors).toEqual([]);
});

test.describe('by finger', () => {
  test.use({ hasTouch: true, viewport: { width: 1368, height: 912 } });

  test('the camera comes out of the extra buttons, and the tool button is its shutter', async ({
    page,
  }) => {
    await enter(page);
    await outfit(page, { pack: [{ item: 'itm_snapper', count: 1 }] });
    await page.touchscreen.tap(700, 300);
    const controls = page.getByRole('group', { name: 'Touch controls' });
    await controls.getByRole('button', { name: 'More', exact: true }).tap();
    await controls.getByRole('button', { name: 'Camera', exact: true }).tap();
    await expect.poll(() => held(page, 'snapper')).toBe(true);
    await expect(page.locator('.hud-notifications')).toContainText('Tool takes the picture');
    await controls.getByRole('button', { name: 'Tool', exact: true }).tap();
    await expect.poll(async () => (await photos(page)).length).toBe(1);
  });
});
