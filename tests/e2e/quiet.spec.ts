import { expect, test, type Page } from './play';
import type { ItemId } from '../../src/contracts';
import { enterGame } from '../enter-game';
import { enter, face, type Host } from './field';

// The suit's own instruments and the menu buttons. Everything else would be commentary.
const kept = '.survey-gear, .field-bearing, .pause-open, .save-controls, .hud-debug, dialog';

/** Every word over the view, for as long as the page is open. */
async function listen(page: Page) {
  await page.evaluate((kept) => {
    const root = document.getElementById('ui-root');
    if (!root) throw new Error('No interface');
    const heard = new Set<string>();
    const look = () => {
      const words = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      for (let node = words.nextNode(); node; node = words.nextNode()) {
        const text = node.textContent?.trim();
        const owner = node.parentElement;
        if (!text || !owner || owner.closest(kept)) continue;
        if (!owner.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
        if (getComputedStyle(owner).color.endsWith(', 0)')) continue;
        heard.add(text);
      }
      root.setAttribute('data-heard', JSON.stringify([...heard]));
      requestAnimationFrame(look);
    };
    look();
  }, kept);
  return () =>
    page.evaluate(
      () => JSON.parse(document.getElementById('ui-root')?.dataset['heard'] ?? '[]') as string[],
    );
}

test('nothing is written over the view from the first minute of a new game', async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 360 });
  await page.goto('/');
  await enterGame(page);
  await page.locator('#game-canvas').click();
  await page.waitForFunction(() => !!document.pointerLockElement);
  const heard = await listen(page);
  // The receiver sounds, the lamp comes on, and somebody looks about and walks.
  for (const key of ['f', 'w', 'q', 'l', 'r']) {
    await page.keyboard.down(key);
    await page.waitForTimeout(1200);
    await page.keyboard.up(key);
  }
  expect((await heard()).filter((text) => text.length > 1)).toEqual([]);
});

test('finds, items, places and weather say nothing, and a thing to use shows only its key', async ({
  page,
}) => {
  await page.setViewportSize({ width: 640, height: 360 });
  await enter(page);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByLabel('Captions and notices during play').uncheck();
  // What is found has a setting of its own, and says so with the captions off.
  await page.getByLabel('Notifications for what you find').uncheck();
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  const heard = await listen(page);
  await page.evaluate(() => {
    const game = (window as Host).__BTK__;
    if (!game) throw new Error('No game');
    const { bus, content, discovery } = game;
    const find = content.bundle.discoveries.find(({ region }) => region === 'arrival_basin');
    if (!find) throw new Error('No find');
    discovery.record(find.id as Parameters<typeof discovery.record>[0]);
    bus.emit('ui:notification', { kind: 'system', text: 'Rain begins to fall.' });
    bus.emit('inventory:full', { item: 'itm_glass_sand' as ItemId });
    bus.emit('player:medium-changed', { medium: 'water', depth: 3.5 });
    bus.emit('player:medium-changed', { medium: 'air', depth: 0 });
  });
  await page.waitForTimeout(600);
  expect(await heard()).toEqual([]);

  // One thing to take, and also to scan.
  await page.evaluate(() => {
    (window as Host).__BTK__?.bus.emit('interaction:focus-changed', {
      target: null,
      verb: 'take',
      label: 'Copper bloom',
      scan: 'Survey',
    });
  });
  const prompt = page.locator('.interaction-prompt');
  await expect(prompt.locator('kbd').first()).toBeVisible();
  await expect.poll(heard).toEqual(['E', 'Q']);
  await page.evaluate(() => {
    (window as Host).__BTK__?.bus.emit('interaction:focus-changed', {
      target: null,
      verb: 'touch',
      label: 'Sealed · needs a cutter',
      blocked: true,
    });
  });
  await expect(prompt).toBeHidden();

  // Another place: no card, no name.
  await face(page, [-56, -5, -150], [-56, -5, -200]);
  await page.waitForTimeout(600);
  expect(await heard()).toEqual(['E', 'Q']);

  // A save that fails is not commentary. Losing a journey in silence would be worse.
  await page.evaluate(() => {
    (window as Host).__BTK__?.bus.emit('ui:notification', { kind: 'alert', text: 'Not saved.' });
  });
  await expect(page.locator('.hud-notifications').getByText('Not saved.')).toBeVisible();
});

test('the light and the colour of the sea follow the way into a place, and back out', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 180 });
  await enter(page);
  const inside = (z: number) =>
    page.evaluate((z) => {
      const places = (window as Host).__BTK__?.world.presenceAt?.([-56, -5, z]) ?? [];
      return places.find(({ region }) => region === 'submerged_ruins')?.weight ?? NaN;
    }, z);
  expect(await inside(0)).toBe(0);
  const way = [await inside(-110), await inside(-128), await inside(-150), await inside(-190)];
  expect(way).toEqual([...way].sort((a, b) => a - b));
  expect(way[0]).toBeGreaterThan(0);
  expect(way[1]).toBeLessThan(0.3);
  expect(way[3]).toBeGreaterThan(0.85);
});
