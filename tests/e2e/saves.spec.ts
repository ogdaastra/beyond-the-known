import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from './play';
import type { GameServices } from '../../src/contracts';

async function start(page: Page) {
  await page.goto('/?debug');
  await waitForRestore(page);
}

async function waitForRestore(page: Page) {
  await page.waitForFunction(() =>
    Boolean((window as Window & { __BTK__?: GameServices }).__BTK__),
  );
}

test('event autosaves persist across reload, export and confirmed import', async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 360 });
  await start(page);
  await page.evaluate(() => {
    const game = (window as Window & { __BTK__?: GameServices }).__BTK__;
    game?.bus.emit('save:requested', { reason: 'checkpoint' });
  });
  const panel = page.locator('.save-controls');
  await expect(panel).toContainText('Saved on this device');
  await page.reload();
  await waitForRestore(page);
  await panel.locator('summary').click();
  await expect(panel).toContainText('Local save restored');
  await expect(panel.locator('.save-details')).toContainText('Play time');
  const downloading = page.waitForEvent('download');
  await panel.getByText('Export save').click();
  const file = await downloading;
  expect(file.suggestedFilename()).toContain('slot_1.json');
  page.on('dialog', async (dialog) => {
    await dialog.accept();
  });
  const picker = panel.locator('input');
  await picker.setInputFiles({
    name: 'bad.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{}'),
  });
  await expect(panel).toContainText('not a save from this game', { timeout: 60000 });
  await expect(panel).toContainText('Local save unchanged');
  await expect(panel.getByText('Import save')).toBeEnabled();
  await panel.getByText('Save now').click();
  await expect(panel).toContainText('Saved on this device');
  const original = await page.evaluate(async () => {
    const game = (window as Window & { __BTK__?: GameServices }).__BTK__;
    const slot = (await game?.persistence.list())?.[0]?.slot;
    if (!game || !slot) throw new Error('Missing checkpoint');
    return game.persistence.exportSlot(slot);
  });
  // A file from another slot goes into the one in use, and into no other.
  const text = await readFile(await file.path(), 'utf8');
  await picker.setInputFiles({
    name: 'other-slot.json',
    mimeType: 'application/json',
    buffer: Buffer.from(text.replace('"slot":"main_slot_1"', '"slot":"main_slot_2"')),
  });
  await expect(panel).toContainText('Save imported and restored', { timeout: 60000 });
  const slots = await page.evaluate(async () => {
    const game = (window as Window & { __BTK__?: GameServices }).__BTK__;
    return (await game?.persistence.list())?.map(({ slot }) => slot);
  });
  expect(slots).toEqual(['main_slot_1']);
  await expect(panel).toContainText('Previous save available until reload.');
  const backup = page.waitForEvent('download');
  await panel.getByText('Download previous save').click();
  const copy = await backup;
  expect(copy.suggestedFilename()).toContain('-previous.json');
  expect(await readFile(await copy.path(), 'utf8')).toBe(original);
});

test('a stale tab cannot silently overwrite progress', async ({ page, context }) => {
  const other = await context.newPage();
  for (const tab of [page, other]) {
    await tab.setViewportSize({ width: 320, height: 180 });
    await start(tab);
    await expect(tab.locator('.save-controls')).toContainText('Autosaves');
    await tab.locator('.save-controls summary').press('Enter');
  }
  for (const tab of [page, other]) {
    // Keyboard activation avoids waiting for mouse stability on a background tab.
    await tab.getByRole('button', { name: 'Save now' }).press('Enter');
    await expect(tab.locator('.save-controls')).toContainText(
      tab === page ? 'Saved on this device' : 'Save failed',
      { timeout: 60000 },
    );
  }
  await expect(other.locator('.save-controls summary')).toHaveText('Saves · Attention');
});

test('a provider restore failure preserves the previous file', async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 360 });
  await start(page);
  const panel = page.locator('.save-controls');
  await panel.locator('summary').click();
  await panel.getByText('Save now').click();
  await expect(panel).toContainText('Saved on this device');
  const json = await page.evaluate(async () => {
    const game = (window as Window & { __BTK__?: GameServices }).__BTK__;
    if (!game) throw new Error('missing services');
    const [entry] = await game.persistence.list();
    if (!entry) throw new Error('missing save');
    return game.persistence.exportSlot(entry.slot);
  });
  const bad = json.replace(
    '"discoveries":[]',
    '"discoveries":[{"discovery":"INVALID","playtimeSeconds":1}]',
  );
  expect(bad).not.toBe(json);
  page.once('dialog', async (dialog) => {
    await dialog.accept();
  });
  await panel.locator('input').setInputFiles({
    name: 'invalid.json',
    mimeType: 'application/json',
    buffer: Buffer.from(bad),
  });
  await expect(panel).toContainText('Local save unchanged');
  await page.reload();
  await waitForRestore(page);
  await expect(panel).toContainText('Local save restored');
});
