import { checkFieldNotes, listenForNotes, waitForGlasses } from '../field-notes';
import { test, expect } from './play';
import type { GameServices, DiscoveryId, EntityId } from '../../src/contracts';

test('a recorded moment pages and replays without interrupting mouse look', async ({ page }) => {
  await page.setViewportSize({ width: 800, height: 500 });
  await listenForNotes(page);
  await page.goto('/?debug');
  await page.waitForFunction(() =>
    Boolean((window as Window & { __BTK__?: GameServices }).__BTK__),
  );
  await page.keyboard.press('F3');
  await page.locator('#game-canvas').click();
  await page.waitForFunction(() => !!document.pointerLockElement);
  await waitForGlasses(page);
  const id = await page.evaluate(() => {
    const game = (window as Window & { __BTK__?: GameServices }).__BTK__;
    const record = game?.content.bundle.discoveries.find(
      (d) => d.location?.position[0] === 24 && d.location.position[2] === 84,
    );
    if (!record || !game?.discovery.record(record.id as DiscoveryId)) throw new Error('No record');
    return record.id;
  });
  const reader = page.locator('.story-reader');
  await expect(reader).toBeVisible();
  await expect(reader.locator('.story-caption')).not.toBeEmpty();
  await checkFieldNotes(page, id);
  const start = await reader.locator('p').textContent();
  await page.keyboard.press('r');
  await expect(reader.locator('p')).not.toHaveText(start ?? '');
  const count = await reader.locator('i').count();
  for (let i = 1; i < count; i++) await page.keyboard.press('r');
  await expect(reader).toBeHidden();
  await page.setViewportSize({ width: 640, height: 360 });
  await page.locator('#ui-root').evaluate((root) => {
    root.style.setProperty('--text-scale', '1.5');
  });
  await page.keyboard.press('r');
  await expect(reader.locator('strong')).toContainText('replay');
  await checkFieldNotes(page, id);
  // At this height a long passage used to push its last lines and R hint
  // below the window. Turn one column without skipping the rest of the page.
  await page.locator('#ui-root').evaluate((root) => {
    root.style.setProperty('--text-scale', '1');
  });
  await page.setViewportSize({ width: 280, height: 160 });
  const sheet = reader.locator('.story-sheet');
  // The new size is laid out with the next frame. How many lines a page then
  // takes depends on the fonts here, so go on to one that needs two columns.
  const footer = async () => {
    await page.evaluate(
      () =>
        new Promise((done) => {
          requestAnimationFrame(() => requestAnimationFrame(done));
        }),
    );
    return (await reader.locator('small').textContent()) ?? '';
  };
  const last = (await reader.locator('i').count()) - 1;
  for (let i = 0; i < last && !(await footer()).startsWith('Part 1/'); i++)
    await page.keyboard.press('r');
  await expect(reader.locator('small')).toContainText('Part 1/');
  await expect(reader).toBeInViewport({ ratio: 1 });
  await expect(reader.locator('small')).toBeInViewport({ ratio: 1 });
  const passage = await sheet.textContent();
  await page.keyboard.press('r');
  await expect(reader.locator('small')).toContainText('Part 2/');
  expect(await sheet.textContent()).toBe(passage);
  expect(await sheet.evaluate((el) => el.scrollLeft)).toBeGreaterThan(0);
  expect(await page.evaluate(() => !!document.pointerLockElement)).toBe(true);
  await page.keyboard.press('j');
  await expect(reader).toBeHidden();
});

test('a staged sequence can be read while moving, and once more', async ({ page }) => {
  await page.setViewportSize({ width: 960, height: 540 });
  await page.goto('/?debug');
  type Host = Window & { __BTK__?: GameServices };
  await page.waitForFunction(() => Boolean((window as Host).__BTK__));
  await page.keyboard.press('F3');
  await page.evaluate(() => {
    const game = (window as Host).__BTK__;
    if (!game) throw new Error('Game unavailable');
    for (const part of ['outer', 'inner']) {
      game.bus.emit('interaction:performed', {
        target: ('ruins_sluice_valve_' + part) as EntityId,
        verb: 'use',
      });
    }
  });
  const reader = page.locator('.story-reader[data-kind="sequence"]');
  await expect(reader).toBeVisible();
  await expect(reader.locator('.story-caption')).not.toBeEmpty();
  const count = await reader.locator('i').count();
  expect(count).toBeGreaterThanOrEqual(3);
  expect(await page.evaluate(() => (window as Host).__BTK__?.clock.paused)).toBe(false);
  for (let i = 0; i < count; i++) await page.keyboard.press('r');
  await expect(reader).toBeHidden();
  await page.keyboard.press('r');
  await expect(reader.locator('strong')).toContainText('replay');
});
