import { checkFieldNotes, listenForNotes } from '../field-notes';
import { test, expect } from '@playwright/test';
import type { GameServices, DiscoveryId, EntityId } from '../../src/contracts';

test('a recorded moment pages and replays without interrupting mouse look', async ({ page }) => {
  test.slow();
  await page.setViewportSize({ width: 800, height: 500 });
  await listenForNotes(page);
  await page.goto('/?debug');
  await page.waitForFunction(() =>
    Boolean((window as Window & { __BTK__?: GameServices }).__BTK__),
  );
  await page.keyboard.press('F3');
  await page.locator('#game-canvas').click();
  await page.waitForFunction(() => !!document.pointerLockElement);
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
  await expect(reader.locator('strong')).toContainText('Replay');
  await checkFieldNotes(page, id);
  const layout = await reader.evaluate((card) => {
    const goal = document.querySelector('.route-goal')?.getBoundingClientRect();
    const panel = card.getBoundingClientRect();
    if (!goal) throw new Error('Missing investigation');
    return {
      gap: goal.left - panel.right,
      visible:
        goal.width > 0 && goal.top >= 0 && goal.bottom <= innerHeight && goal.right <= innerWidth,
      pageFits: panel.bottom <= innerHeight,
    };
  });
  expect(layout.gap).toBeGreaterThan(0);
  expect(layout.visible && layout.pageFits).toBe(true);
  // With both columns open at maximum text size, leave the upper
  // corner clear for the compact air readout, even on a follow-up.
  await page.setViewportSize({ width: 320, height: 180 });
  const fits = await reader.evaluate((card) => {
    const steps = (window as Window & { __BTK__?: GameServices }).__BTK__?.content.bundle.story?.[0]
      ?.goals;
    const goal = document.querySelector('.route-goal');
    if (!goal || !steps?.length) throw new Error('Missing investigation');
    const copy = goal.cloneNode(true) as HTMLElement;
    const line = copy.querySelector('span');
    if (!line) throw new Error('Missing question');
    const right = card.getBoundingClientRect().right;
    goal.after(copy);
    try {
      return steps.every(({ prompt, completeWhen }) => {
        const extra = completeWhen?.kind === 'all_discoveries' && completeWhen.followUps;
        return [prompt, ...Object.values(extra || {})].every((text) => {
          line.textContent = text;
          const b = copy.getBoundingClientRect();
          return (
            b.left > right &&
            b.top >= 24 &&
            b.bottom <= innerHeight &&
            b.right <= innerWidth &&
            copy.scrollHeight <= copy.clientHeight
          );
        });
      });
    } finally {
      copy.remove();
    }
  });
  expect(fits).toBe(true);
  // At this height a long passage used to push its last lines and R hint
  // below the window. Turn one column without skipping the rest of the page.
  await page.locator('#ui-root').evaluate((root) => {
    root.style.setProperty('--text-scale', '1');
  });
  await page.setViewportSize({ width: 320, height: 180 });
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

test('a staged sequence can be read while moving and stays in the journal on reload', async ({
  page,
}) => {
  test.slow();
  await page.setViewportSize({ width: 960, height: 540 });
  await page.goto('/?debug');
  type Host = Window & { __BTK__?: GameServices };
  await page.waitForFunction(() => Boolean((window as Host).__BTK__));
  await page.keyboard.press('F3');
  await page.keyboard.press('j');
  await expect(page.locator('.sequence-record')).toHaveCount(0);
  await page.keyboard.press('j');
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
  const heading = await reader.locator('h2').textContent();
  await expect(reader.locator('.story-caption')).not.toBeEmpty();
  const count = await reader.locator('i').count();
  expect(count).toBeGreaterThanOrEqual(3);
  expect(await page.evaluate(() => (window as Host).__BTK__?.clock.paused)).toBe(false);
  for (let i = 0; i < count; i++) await page.keyboard.press('r');
  await expect(reader).toBeHidden();
  await page.keyboard.press('r');
  await expect(reader.locator('strong')).toContainText('Replay');
  await page.evaluate(async () => {
    await (window as Host).__BTK__?.persistence.list();
  });
  await page.reload();
  await expect(page.locator('.save-controls')).toContainText('Local save restored', {
    timeout: 20000,
  });
  await expect(reader).toBeHidden();
  await page.keyboard.press('j');
  const section = page.getByLabel('Journal section');
  await section.selectOption({ label: 'Field sequence' });
  const log = page.locator('.sequence-record');
  await expect(log.locator('h4').first()).toHaveText(heading ?? '');
  await expect(log.locator('h4')).toHaveCount(3);
  await expect(log.locator('.log-caption')).toHaveCount(3);
});
