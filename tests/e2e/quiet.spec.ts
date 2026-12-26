import { expect, test, type Page } from './play';
import type { ItemId } from '../../src/contracts';
import { enterGame } from '../enter-game';
import { enter, face, feed, type Host } from './field';

// The suit's own instruments, the menu buttons, and the controls that a new game shows once.
// Everything else would be commentary.
const kept =
  '.survey-gear, .field-bearing, .pause-open, .save-controls, .hud-debug, .first-controls, dialog';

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

test('nothing but the controls is written over the view in the first minute of a new game', async ({
  page,
}) => {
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
  await page.getByLabel('Notices and story text during play').uncheck();
  await page.getByLabel('Captions for sounds').uncheck();
  // What is found has a setting of its own, and says so with the captions off.
  await page.getByLabel('Notifications for finds and items').uncheck();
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
    bus.emit('inventory:changed', {
      item: 'itm_glass_sand' as ItemId,
      delta: 2,
      total: 2,
      reason: 'gathered',
    });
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

  // Once it has been scanned its name stands under the key, also while it cannot be taken.
  const name = 'Spraycopper';
  await page.evaluate((name) => {
    const { bus } = (window as Host).__BTK__ ?? {};
    bus?.emit('interaction:focus-changed', {
      ...{ target: null, verb: 'take', name },
      label: `Gather ${name} · 2 left`,
    });
  }, name);
  await expect(prompt.locator('kbd')).toBeVisible();
  await expect.poll(heard).toEqual(['E', 'Q', name]);
  await page.evaluate((name) => {
    const { bus } = (window as Host).__BTK__ ?? {};
    bus?.emit('interaction:focus-changed', {
      ...{ target: null, verb: 'take', name, blocked: true },
      label: `${name} · shut`,
    });
  }, name);
  await expect(prompt.locator('kbd')).toHaveCount(0);
  await expect(prompt.getByText(name)).toBeVisible();
  await page.evaluate(() => {
    (window as Host).__BTK__?.bus.emit('interaction:focus-changed', { target: null, verb: null });
  });
  await expect(prompt).toBeHidden();

  // Another place: no card, no name.
  await face(page, [-56, -5, -150], [-56, -5, -200]);
  await page.waitForTimeout(600);
  expect(await heard()).toEqual(['E', 'Q', name]);

  // A save that fails is not commentary. Losing a journey in silence would be worse.
  await page.evaluate(() => {
    (window as Host).__BTK__?.bus.emit('ui:notification', { kind: 'alert', text: 'Not saved.' });
  });
  await expect(page.locator('.hud-notifications').getByText('Not saved.')).toBeVisible();
});

test('what somebody gets counts up on one pane of glass, also with the captions off, and fades', async ({
  page,
}) => {
  await enter(page);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByLabel('Notices and story text during play').uncheck();
  await page.getByLabel('Captions for sounds').uncheck();
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  const get = (delta: number, total: number) =>
    page.evaluate(
      ([delta, total]) => {
        (window as Host).__BTK__?.bus.emit('inventory:changed', {
          item: 'itm_glass_sand' as ItemId,
          delta,
          total,
          reason: delta > 0 ? 'gathered' : 'used',
        });
      },
      [delta, total] as const,
    );
  const panes = feed(page).locator('[data-kind="gain"]');
  await get(2, 2);
  await expect(panes).toBeVisible();
  await expect(panes.locator('b')).toHaveText('+2');
  await get(3, 5);
  await expect(panes).toHaveCount(1);
  await expect(panes.locator('b')).toHaveText('+5');
  await expect(panes).toContainText('5 in pack');
  // What is spent is commentary.
  await get(-1, 4);
  await expect(feed(page).locator('[data-kind="other"]')).toBeHidden();
  await expect(panes.locator('b')).toHaveText('+5');

  // More of it while it fades brings it back, with the same count.
  await expect(panes).toHaveAttribute('data-leaving', '');
  await get(1, 5);
  await expect(panes).not.toHaveAttribute('data-leaving');
  await expect(panes.locator('b')).toHaveText('+6');
  await expect(panes).toHaveCSS('opacity', '1');

  // It goes through every shade on its way out.
  const shades = await panes.evaluate(async (pane) => {
    const seen: number[] = [];
    while (pane.isConnected) {
      seen.push(Number(getComputedStyle(pane).opacity));
      await new Promise(requestAnimationFrame);
    }
    return seen.filter((shade) => shade > 0 && shade < 1);
  });
  expect(shades.length).toBeGreaterThan(3);
  expect(shades).toEqual([...shades].sort((a, b) => b - a));

  // Holding the key over something with no room for it would otherwise do nothing, without a word.
  await page.evaluate(() => {
    (window as Host).__BTK__?.bus.emit('inventory:full', { item: 'itm_glass_sand' as ItemId });
  });
  await expect(feed(page).getByText('Pack full')).toBeVisible();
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
