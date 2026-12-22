import { expect, test } from '@playwright/test';
import type { GameServices } from '../../src/contracts';
import { enableOverlay, enterGame } from '../enter-game';

test('the journal holds the route question until the player opts into field directions', async ({
  page,
}) => {
  test.slow();
  await page.setViewportSize({ width: 800, height: 450 });
  await page.goto('/');
  await enterGame(page);
  const goal = page.locator('.route-goal');
  await expect(page.locator('.route-arrival h2')).toBeVisible();
  await expect(goal).toBeHidden();
  await page.keyboard.press('j');
  await expect(
    page.getByRole('dialog', { name: 'Journal' }).locator('.route-goal'),
  ).toBeInViewport();
  await expect(goal.locator('span')).not.toBeEmpty();
  await page.keyboard.press('Escape');
  await expect(goal).toBeHidden();
  await enableOverlay(page, 'Show investigation during play');
  await expect(goal).toBeVisible();
  await expect(page.locator('[data-goal]')).toHaveCount(1);
  const pause = await page.locator('.pause-open').boundingBox();
  const panel = await goal.boundingBox();
  if (!pause || !panel) throw new Error('Missing controls');
  expect(panel.y + panel.height).toBeLessThanOrEqual(pause.y);
  await expect(goal.locator('span')).not.toBeEmpty();
  await page.locator('#game-canvas').click();
  await expect(goal).toBeInViewport();
});
test('a saved observation updates the question and a crossing changes the card', async ({
  page,
}) => {
  test.slow();
  await page.setViewportSize({ width: 640, height: 360 });
  await page.goto('/?debug');
  const goal = page.locator('.route-goal span');
  const card = page.locator('.route-arrival h2');
  await expect(goal).toBeVisible({ timeout: 60000 });
  type Host = Window & { __BTK__?: GameServices; saved?: boolean };
  await page.evaluate(() => {
    const host = window as Host;
    host.__BTK__?.bus.on('save:completed', () => {
      host.saved = true;
    });
  });
  const initial = await goal.textContent();
  const area = await card.textContent();
  await page.evaluate(() => {
    const game = (window as Window & { __BTK__?: GameServices }).__BTK__;
    if (!game) throw new Error('Boot failed');
    const first = game.content.bundle.discoveries.find(
      (item) => item.location?.position[0] === 24 && item.location.position[2] === 84,
    );
    if (
      !first ||
      !game.discovery.record(first.id as Parameters<GameServices['discovery']['record']>[0])
    )
      throw new Error('Recording failed');
    game.bus.emit('save:requested', { reason: 'checkpoint' });
    // Well past the line. Nothing is announced to somebody who has only just crossed it.
    game.bus.emit('debug:teleport-requested', { position: [-56, -5, -138] });
  });
  await expect(goal).not.toHaveText(initial ?? '');
  const changed = await goal.textContent();
  const next = await page.evaluate(
    () =>
      (window as Window & { __BTK__?: GameServices }).__BTK__?.content.bundle.story?.[0]?.goals[1],
  );
  if (!next) throw new Error('Missing authored question');
  await expect(page.locator('[data-goal]')).toHaveAttribute('data-goal', next.id);
  await expect(goal).toHaveText(next.prompt);
  await expect(card).not.toHaveText(area ?? '', { timeout: 60000 });
  // Loading the ground there and writing the save share a thread.
  await page.waitForFunction(() => (window as Host).saved, null, { timeout: 60000 });
  await page.reload();
  await expect(goal).toHaveText(changed ?? '', { timeout: 60000 });
  await page.setViewportSize({ width: 320, height: 180 });
  await page.locator('#game-canvas').click();
  await page.waitForFunction(() => !!document.pointerLockElement);
  const fits = await page.locator('.route-goal').evaluate((panel) => {
    const game = (window as Window & { __BTK__?: GameServices }).__BTK__;
    const steps = game?.content.bundle.story?.[0]?.goals;
    const copy = panel.cloneNode(true) as HTMLElement;
    const line = copy.querySelector('span');
    if (!steps?.length || !line) throw new Error('Missing questions');
    panel.after(copy);
    try {
      return steps.every(({ prompt, completeWhen }) => {
        const more = completeWhen?.kind === 'all_discoveries' && completeWhen.followUps;
        return [prompt, ...Object.values(more || {})].every((text) => {
          line.textContent = text;
          const rect = copy.getBoundingClientRect();
          return rect.top >= 0 && rect.bottom <= innerHeight && rect.right <= innerWidth;
        });
      });
    } finally {
      copy.remove();
    }
  });
  expect(fits).toBe(true);
});
