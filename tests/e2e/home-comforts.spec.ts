import { expect, test } from './play';
import type { GameServices, Vec3 } from '../../src/contracts';
import { drawLess, enter, face, menu, outfit, pass, prompt, save, thing, type Host } from './field';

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
      { item: 'itm_brood_egg', count: 1 },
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
          piece(6, 'hab_nest', { host: 1, x: -0.9, z: -1.2 }),
        ],
      },
    ],
  });

  // An experiment takes what it needs, and goes on by itself.
  await face(page, at(0.8, 0.1, -0.8), at(2.4, 1.1, -2.4));
  await expect(prompt(page)).toContainText('Laboratory');
  await page.keyboard.press('e');
  await (await thing(page, 'Scrubbed air')).click();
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

  // A warm bowl, for something that has to be kept warm.
  await face(page, at(0, 0.1, -0.2), at(-0.9, 0.75, -1.2));
  await expect(prompt(page)).toContainText('Put the egg in');
  await page.keyboard.press('e');
  await expect(prompt(page)).toContainText('Lay a hand on the egg');

  // Every switch by a door turns down the lights of the whole home.
  const lights = () =>
    page.evaluate(async () => {
      const store = (window as Host).__BTK__?.persistence;
      const slot = 'main_slot_1' as Parameters<NonNullable<GameServices['persistence']>['load']>[0];
      return store ? (await store.exportSlot(slot)).includes('"dim":true') : false;
    });
  await face(page, at(1.5, 0.1, 0.8), at(2.7, 1.32, 1.01));
  await expect(prompt(page)).toContainText('Turn the lights down');
  await page.keyboard.press('e');
  await expect(prompt(page)).toContainText('Turn the lights up');
  await save(page);
  expect(await lights()).toBe(true);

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

test('what a home at the bottom of the sea finds out can be made there', async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 360 });
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await enter(page);
  await drawLess(page);
  const [x, y, z]: Vec3 = [-190.9, -743.2, -542.2];
  const deep = { depth: 743 };
  await outfit(page, {
    worn: { body: 'itm_still_suit' },
    habitats: [
      {
        ...{ id: 1, origin: [x, y, z], heading: 0, charge: 100, storage: [] },
        pieces: [
          piece(1, 'hab_deep_room', deep),
          piece(2, 'hab_deep_airlock', { ...deep, x: -4.5, turn: 2 }),
          // Nothing says how long it has to go, so it is over.
          piece(4, 'hab_lab', { ...deep, host: 1, bay: 0, trial: 'exp_lighter_load' }),
          piece(5, 'hab_fabricator', { ...deep, host: 1, bay: 1 }),
          piece(6, 'hab_hearth', { ...deep, host: 1, x: -0.9, z: 0.9 }),
        ],
      },
    ],
  });
  await face(page, [x + 0.8, y + 0.1, z - 0.8], [x + 2.4, y + 1.1, z - 2.4]);
  await expect(prompt(page)).toContainText('See what came of it');
  await page.keyboard.press('e');
  await expect(menu(page)).toContainText('You know how to make a kitestring frame.');
  await page.keyboard.press('Escape');
  await expect(menu(page)).toBeHidden();
  await face(page, [x - 0.8, y + 0.1, z - 0.8], [x - 2.4, y + 1.3, z - 2.4]);
  await expect(await thing(page, 'Kitestring frame')).toBeVisible();
  expect(errors).toEqual([]);
});

/** So many seconds of a plain note, as a file. */
function wave(seconds: number, hertz: number): Buffer {
  const rate = 16000;
  const count = seconds * rate;
  const bytes = Buffer.alloc(44 + 2 * count);
  bytes.write('RIFF', 0);
  bytes.writeUInt32LE(36 + 2 * count, 4);
  bytes.write('WAVEfmt ', 8);
  bytes.writeUInt32LE(16, 16);
  bytes.writeUInt16LE(1, 20);
  bytes.writeUInt16LE(1, 22);
  bytes.writeUInt32LE(rate, 24);
  bytes.writeUInt32LE(2 * rate, 28);
  bytes.writeUInt16LE(2, 32);
  bytes.writeUInt16LE(16, 34);
  bytes.write('data', 36);
  bytes.writeUInt32LE(2 * count, 40);
  for (let i = 0; i < count; i++)
    bytes.writeInt16LE(Math.round(9000 * Math.sin((2 * Math.PI * hertz * i) / rate)), 44 + 2 * i);
  return bytes;
}

test('the tape player plays the songs that somebody brings, and keeps them', async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 360 });
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const row = (name: string) => menu(page).locator('.tape-list button', { hasText: name });
  await enter(page);
  await outfit(page, {
    habitats: [
      {
        ...{ id: 1, origin, heading: 0, charge: 100, storage: [] },
        pieces: [
          piece(1, 'hab_room', {}),
          piece(2, 'hab_airlock', { x: -4.5, turn: 2 }),
          piece(3, 'hab_tape', { host: 1, x: -0.9, z: 0.9 }),
        ],
      },
    ],
  });
  await face(page, at(0.6, 0.1, -0.4), at(-0.9, 0.4, 0.9));
  await expect(prompt(page)).toContainText('Tape player');
  await page.keyboard.press('e');

  const window = page.waitForEvent('filechooser');
  await menu(page).getByRole('button', { name: 'Add songs' }).click();
  await (
    await window
  ).setFiles([
    { name: '01 - Short.wav', mimeType: 'audio/wav', buffer: wave(1, 440) },
    { name: 'Long one.wav', mimeType: 'audio/wav', buffer: wave(40, 550) },
    { name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('no song') },
  ]);
  await expect(menu(page)).toContainText("Added 2 songs. This browser can't play notes.txt.");
  await expect(row('Long one')).toContainText('0:40');

  // The next song follows by itself, and a tape takes its place.
  await row('Short').click();
  await expect(row('Long one')).toContainText('Playing');
  await row('Dance band').click();
  await expect(row('Dance band')).toContainText('Playing');
  await expect(row('Long one')).toContainText('0:40');
  await row('Long one').click();
  await expect(row('Dance band')).toContainText('1:39');
  await page.keyboard.press('Escape');
  await expect(prompt(page)).toContainText('Tape player · Long one');

  // They are on this computer, for the next time.
  const kept = () =>
    page.evaluate(
      () =>
        new Promise<number[]>((resolve, reject) => {
          const open = indexedDB.open('beyond-the-known-songs');
          open.onerror = () => {
            reject(open.error ?? new Error('No songs'));
          };
          open.onsuccess = () => {
            const all = open.result.transaction('sounds').objectStore('sounds').getAll();
            all.onsuccess = () => {
              open.result.close();
              resolve((all.result as Blob[]).map(({ size }) => size));
            };
          };
        }),
    );
  expect((await kept()).sort((a, b) => a - b)).toEqual([32044, 1280044]);
  await page.keyboard.press('e');
  await menu(page).getByRole('button', { name: 'Take off' }).click();
  await expect(row('Long one')).toBeHidden();
  await expect(row('Short')).toBeVisible();
  expect(await kept()).toEqual([32044]);
  expect(errors).toEqual([]);
});
