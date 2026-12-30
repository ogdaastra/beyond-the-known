import { enterGame } from '../enter-game';
import { outfit, type Host } from './field';
import { expect, test, type Page } from './play';

test.use({ hasTouch: true, viewport: { width: 1368, height: 912 } });

/** All that the browser keeps of the game, as it lies on the disk. */
const kept = (page: Page) =>
  page.evaluate(async () => {
    const read = <T>(request: IDBRequest<T>) =>
      new Promise<T>((resolve, reject) => {
        request.onsuccess = () => {
          resolve(request.result);
        };
        request.onerror = () => {
          reject(new Error('Cannot read'));
        };
      });
    const all: Record<string, unknown> = { local: Object.entries(localStorage) };
    for (const { name = '' } of await indexedDB.databases()) {
      const db = await read(indexedDB.open(name));
      for (const store of db.objectStoreNames) {
        const rows = db.transaction(store).objectStore(store);
        all[`${name}/${store}`] = JSON.stringify([
          await read(rows.getAllKeys()),
          await read(rows.getAll()),
        ]);
      }
      db.close();
    }
    return all;
  });

test('a speed test by touch leaves the save exactly as it was', async ({ page }) => {
  await page.goto('/?debug&title');
  await enterGame(page);
  await outfit(page, { pack: [{ item: 'itm_iron_slate', count: 6 }] });
  await page.touchscreen.tap(900, 300);
  await page.getByRole('button', { name: 'Pause', exact: true }).tap();
  await page.getByRole('button', { name: 'Speed test' }).tap();

  const start = page.getByRole('button', { name: 'Start' });
  await expect(start).toBeVisible({ timeout: 60000 });
  const before = await kept(page);
  expect(JSON.stringify(before)).toContain('itm_iron_slate');
  await start.tap();
  const at = () => page.evaluate(() => (window as Host).__BTK__?.render.camera.position.x ?? 0);
  await expect.poll(at, { timeout: 20000 }).toBeGreaterThan(40);
  // Whatever asks for a save in there gets one that is gone with the page.
  await page.evaluate(() => {
    (window as Host).__BTK__?.bus.emit('save:requested', { reason: 'checkpoint' });
  });
  await expect(page.getByText('standing still')).toBeVisible({ timeout: 20000 });
  await page.getByRole('button', { name: 'Stop' }).tap();
  await expect(page.getByText('You stopped it.')).toBeVisible();
  expect(await kept(page)).toEqual(before);

  await page.getByRole('button', { name: 'Back to my game' }).tap();
  await expect(page.getByRole('button', { name: 'Continue' })).toBeVisible({ timeout: 60000 });
  expect(await kept(page)).toEqual(before);
});

test('the settings over the title start a speed test as well', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Settings', exact: true }).tap();
  await page.getByRole('button', { name: 'Speed test' }).tap();
  await expect(page.getByRole('button', { name: 'Start' })).toBeVisible({ timeout: 60000 });
  await page.getByRole('button', { name: 'Back to my game' }).tap();
  await expect(page.getByRole('button', { name: 'Settings', exact: true })).toBeVisible();
});
