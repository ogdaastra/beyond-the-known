import type { Mesh, Object3D, Scene } from 'three';
import type { GameServices } from '../../src/contracts';
import { expect, test, type Page } from './play';
import { enter, menu, outfit, pass } from './field';

type Host = Window & {
  __BTK__?: GameServices & { render: { view: { scene: Scene } } };
  cues?: string[];
};

/** Where the bracelet is, and whether it draws a picture, as the camera of the hands has it. */
const wrist = (page: Page) =>
  page.evaluate(() => {
    const scene = (window as Host).__BTK__?.render.view.scene;
    const hand = scene?.getObjectByName('left-hand');
    const rays = scene?.getObjectByName('wrist-rays') as Mesh | undefined;
    if (!scene || !hand || !rays) throw new Error('No hands');
    const { x, y } = hand.getWorldPosition(scene.position.clone());
    // The other hand puts its tool away while the bracelet lies across the view.
    let tool: Object3D | null = scene.getObjectByName('held-scanner') ?? null;
    let right = !!tool;
    for (; tool; tool = tool.parent) right &&= tool.visible;
    return {
      // Close to the middle of the view, or laid across the foot of it.
      up: y > -0.08 && x > 0.04,
      flat: y < -0.14 && x > 0.04,
      rays: rays.visible,
      right,
    };
  });
const down = { up: false, flat: false, rays: false, right: true };

test('the wrist comes up to be read while its key is held, and by itself when air runs low', async ({
  page,
}) => {
  await page.setViewportSize({ width: 960, height: 540 });
  await enter(page);
  await expect(page.locator('.survey-gear[data-shown]')).toHaveCount(0);
  await expect.poll(() => wrist(page)).toEqual(down);
  await page.keyboard.down('z');
  await expect.poll(() => wrist(page)).toEqual({ ...down, up: true });
  await expect(page.locator('#ui-root')).toHaveAttribute('data-glancing', '');
  await page.keyboard.up('z');
  await expect.poll(() => wrist(page)).toEqual(down);

  await page.evaluate(() => {
    const host = window as Host;
    host.cues = [];
    host.__BTK__?.bus.on('audio:cue', ({ cue }) => host.cues?.push(cue));
    host.__BTK__?.bus.emit('player:dive-changed', { depth: 9, breath: 0.2, phase: 'low' });
  });
  await expect.poll(() => wrist(page)).toEqual({ ...down, up: true });
  // Air has a tone of its own. The buzz is for what has none.
  expect(await page.evaluate(() => (window as Host).cues)).not.toContain('wrist_low');
  await expect.poll(() => wrist(page), { timeout: 15000 }).toEqual(down);
});

test('the pack hangs over the wrist while the game goes on', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await enter(page);
  await outfit(page, { pack: [{ item: 'itm_air_flask', count: 3 }] });
  await page.keyboard.press('v');
  const kit = page.getByRole('dialog', { name: 'Jotter' });
  await expect(kit).toBeVisible();
  await expect.poll(() => wrist(page)).toEqual({ up: false, flat: true, rays: true, right: false });
  const paused = () => page.evaluate(() => (window as Host).__BTK__?.clock.paused);
  expect(await paused()).toBe(false);
  for (const name of ['Oxygen', 'Health', 'Warmth'])
    await expect(kit.getByRole('meter', { name })).toHaveAttribute('aria-valuenow', '100');
  // All of it is in the view at once, on a sheet that leans the way the bracelet does.
  await expect(kit).toHaveAttribute('data-stood', '');
  for (const name of ['Pack', 'Materials', 'Findings'])
    await expect(kit.getByRole('tab', { name })).toBeInViewport({ ratio: 1 });
  await expect(kit.getByRole('button', { name: 'Close' })).toBeInViewport({ ratio: 1 });
  const wide = async (part: string) => (await kit.locator(part).boundingBox())?.width ?? 0;
  expect(await wide('footer')).toBeGreaterThan(1.1 * (await wide('header')));

  // What is under the pointer comes up off the sheet, and its place on the sheet stays put.
  const flask = kit.getByRole('button', { name: 'Air flask, 3' });
  const height = async () => (await flask.locator('svg').boundingBox())?.height ?? 0;
  // The view drifts after the pointer, and takes all of the sheet along. So it is measured there.
  const beside = kit.getByRole('button', { name: 'Empty space' }).first();
  const place = () =>
    Promise.all([flask.boundingBox(), beside.boundingBox()]).then(
      ([one, next]) => (one?.y ?? 0) - (next?.y ?? 0),
    );
  await kit.getByRole('tab', { name: 'Pack' }).hover();
  const [before, low] = [await place(), await height()];
  await flask.hover();
  await expect.poll(height).toBeGreaterThan(low * 1.03);
  expect(Math.abs((await place()) - before)).toBeLessThan(1);
  await flask.click();
  await expect(kit.locator('.kit-detail')).toContainText('3 in the pack');
  // It is the first of its row, far from the middle, and still comes up over its own space.
  const [space, lifted] = [await flask.boundingBox(), await flask.locator('svg').boundingBox()];
  if (!space || !lifted) throw new Error('No flask');
  const aside = lifted.x + lifted.width / 2 - space.x - space.width / 2;
  expect(Math.abs(aside)).toBeLessThan(space.width * 0.1);
  await page.keyboard.press('Escape');
  await expect(menu(page)).toBeHidden();
  await expect.poll(() => wrist(page)).toEqual(down);
  expect(await paused()).toBe(false);
});

test('the slider and the arrow keys go from the pack to the materials and the findings', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await enter(page);
  await outfit(page, {
    pack: [{ item: 'itm_copper_wire', count: 2 }],
    handled: ['itm_copper_wire', 'itm_grey_basalt'],
  });
  await page.keyboard.press('v');
  const kit = menu(page);
  const tab = (name: string) => kit.getByRole('tab', { name });
  await expect(tab('Pack')).toBeFocused();
  for (const gone of ['Make', 'Build', 'Field guide', 'Journal', 'Settings', 'Keybinds'])
    await expect(kit.getByText(gone, { exact: true })).toHaveCount(0);

  await page.keyboard.press('ArrowRight');
  await expect(tab('Materials')).toBeFocused();
  // What makes a thing comes up under the pointer. Nothing is said of what is only picked up.
  const about = kit.locator('.kit-detail');
  await kit.getByRole('button', { name: 'Fuse wire' }).hover();
  await expect(about).toContainText('Made from');
  await kit.getByRole('button', { name: 'Pipe basalt' }).hover();
  await expect(about).toContainText('Pipe basalt');
  await expect(about).not.toContainText('Made from');

  await page.keyboard.press('ArrowRight');
  await expect(tab('Findings')).toHaveAttribute('aria-selected', 'true');
  await expect(kit.locator('.kit-kinds')).toContainText('Everything');
  // The last one is the end of it.
  await page.keyboard.press('ArrowRight');
  await expect(tab('Findings')).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  await expect(tab('Materials')).toBeFocused();
  await tab('Pack').click();
  await expect(kit.locator('.kit-main')).toContainText('of 16');
  await page.keyboard.press('v');
  await expect(kit).toBeHidden();
});

test('a find comes down as a pill of glass, and its key opens the findings on it', async ({
  page,
}) => {
  await enter(page);
  const title = await page.evaluate(() => {
    const game = (window as Host).__BTK__;
    const [first] = game?.content.bundle.discoveries ?? [];
    if (!game || !first) throw new Error('Nothing to find');
    game.discovery.record(first.id as Parameters<typeof game.discovery.record>[0]);
    return first.title;
  });
  const pill = page.locator('.hud-notification[data-kind="found"]', { hasText: title });
  await expect(pill).toBeVisible();
  await expect(pill).toContainText('Jotter · Findings');
  // Along the top, clear of the page that may be read at the same time, once both have come in.
  expect((await pill.boundingBox())?.y ?? 99).toBeLessThan(80);
  const gap = async () => {
    const card = await page.locator('.story-reader').boundingBox();
    return ((await pill.boundingBox())?.x ?? 0) - (card ? card.x + card.width : 0);
  };
  await expect.poll(gap).toBeGreaterThan(0);
  await page.keyboard.press('j');
  await expect(menu(page).locator('.kit-detail h3')).toHaveText(title);
  await page.keyboard.press('j');
  await expect(menu(page)).toBeHidden();
});

test('walking goes on under the hologram, and Escape has a menu of its own', async ({ page }) => {
  await enter(page);
  const at = () =>
    page.evaluate(() => {
      const game = (window as Host).__BTK__;
      const { x = 0, z = 0 } = game?.render.camera.position ?? {};
      return { x, z, paused: game?.clock.paused, time: game?.clock.elapsed ?? 0 };
    });
  const far = async (from: { x: number; z: number }) => {
    const { x, z } = await at();
    return Math.hypot(x - from.x, z - from.z);
  };
  await page.keyboard.press('v');
  const kit = menu(page);
  await expect(kit).toBeVisible();
  const start = await at();
  await page.keyboard.down('w');
  await expect.poll(() => far(start)).toBeGreaterThan(1);
  await page.keyboard.up('w');
  // They stand still again before the game is stopped, or the last step is only drawn after it.
  await pass(page, 1);
  await page.keyboard.press('Escape');
  await expect(kit).toBeHidden();
  expect((await at()).paused).toBe(false);

  await page.keyboard.press('Escape');
  const pause = page.locator('.pause-menu');
  await expect(pause.getByRole('button', { name: 'Resume' })).toBeFocused();
  await expect(kit).toBeHidden();
  const stopped = await at();
  expect(stopped.paused).toBe(true);
  await page.keyboard.press('w', { delay: 200 });
  // The head still comes to rest after the last step, by far less than a millimetre.
  expect(await far(stopped)).toBeLessThan(0.001);
  expect((await at()).time).toBe(stopped.time);
  await page.keyboard.press('v');
  await expect(kit).toBeHidden();
  await pause.getByRole('button', { name: 'Resume' }).click();
  await expect(pause).toBeHidden();
  expect((await at()).paused).toBe(false);
});

test('in a small window the hologram lies across the view', async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 360 });
  await enter(page);
  await page.keyboard.press('v');
  const kit = menu(page);
  for (const name of ['Pack', 'Materials', 'Findings']) {
    await kit.getByRole('tab', { name }).click();
    await expect(kit.locator('.kit-main')).toBeInViewport({ ratio: 1 });
  }
  await kit.getByRole('button', { name: 'Close' }).click();
  await expect(kit).toBeHidden();
});
