import type { GameServices, Vec3 } from '../../src/contracts';
import type { SimulationClock } from '../../src/core';
import type { VesselSave } from '../../src/expedition/fleet';
import type { OpenLife } from '../../src/wildlife';
import { expect, test, type Frame, type Locator, type Page } from './play';
import {
  drawLess,
  enter,
  face,
  grounds,
  menu,
  outfit,
  prompt,
  save,
  wall,
  type Host,
} from './field';
import { enterGame, loadingGame } from '../enter-game';

type Pad = Window & {
  __PAD__?: { buttons: { pressed: boolean; value: number }[]; axes: number[]; shaken: number };
  whistles?: string[];
};
type Flight = Window & {
  __BTK__?: {
    vehicles?: { lie: number[]; throttle: { asked: number } };
    input: GameServices['input'];
  };
};
type Life = Window & { __BTK__?: GameServices & { openLife?: OpenLife } };

const BUTTONS = 'A B X Y LB RB LT RT View Menu LS RS Up Down Left Right'.split(' ');

/** A controller in the standard layout, of which the test moves the sticks and buttons. */
const plugIn = (page: Page) =>
  page.addInitScript(() => {
    const pad = {
      ...{ id: 'Xbox', index: 0, connected: true, mapping: 'standard' },
      buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })),
      axes: [0, 0, 0, 0],
      /** How hard its heavy motor has turned since somebody last asked. */
      shaken: 0,
      vibrationActuator: {
        effects: ['dual-rumble'],
        playEffect: (_: string, { strongMagnitude }: { strongMagnitude: number }) => {
          pad.shaken = Math.max(pad.shaken, strongMagnitude);
          return Promise.resolve('complete');
        },
        reset: () => Promise.resolve('complete'),
      },
    };
    (window as Pad).__PAD__ = pad;
    Object.defineProperty(navigator, 'getGamepads', { value: () => [pad] });
  });
const hold = (page: Page | Frame, name: string, value = 1) =>
  page.evaluate(
    async ([at, value]) => {
      const pad = (window as Pad).__PAD__;
      if (!pad) throw new Error('No pad');
      pad.buttons[at] = { pressed: value > 0, value };
      // It is read once a frame, and what it did counts in the frame after that.
      for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame);
    },
    [BUTTONS.indexOf(name), value] as const,
  );
/** Down and up at once. Three slow frames are long enough to count as holding it. */
const click = (page: Page, name: string) =>
  page.evaluate(async (at) => {
    const pad = (window as Pad).__PAD__;
    if (!pad) throw new Error('No pad');
    pad.buttons[at] = { pressed: true, value: 1 };
    for (let i = 0; i < 2; i++) await new Promise(requestAnimationFrame);
    pad.buttons[at] = { pressed: false, value: 0 };
    for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame);
  }, BUTTONS.indexOf(name));
const press = async (page: Page | Frame, ...names: string[]) => {
  for (const name of names) {
    await hold(page, name);
    await hold(page, name, 0);
  }
};
const stick = (page: Page, side: 'left' | 'right', x: number, y: number) =>
  page.evaluate(
    ([at, x, y]) => {
      (window as Pad).__PAD__?.axes.splice(at, 2, x, y);
    },
    [side === 'left' ? 0 : 2, x, y] as const,
  );
const shaken = (page: Page) =>
  page.evaluate(() => {
    const pad = (window as Pad).__PAD__;
    if (!pad) throw new Error('No pad');
    const { shaken } = pad;
    pad.shaken = 0;
    return shaken;
  });
const view = (page: Page) =>
  page.evaluate(() => {
    const game = (window as Host).__BTK__;
    if (!game) throw new Error('No game');
    const { position, rotation } = game.render.camera;
    return { x: position.x, z: position.z, yaw: rotation.y, paused: game.clock.paused };
  });
const focused = (page: Page) => page.locator(':focus');

/** How far the picture of the game has been out of its place at most, in pixels, in any frame. */
const strayed = (page: Page) =>
  page.evaluate(() => (window as Window & { __STRAYED__?: number }).__STRAYED__ ?? NaN);
const watchPicture = (page: Page) =>
  page.evaluate(() => {
    const canvas = document.querySelector('#game-canvas');
    const host = window as Window & { __STRAYED__?: number };
    host.__STRAYED__ = 0;
    const look = () => {
      const { left = NaN, top = NaN } = canvas?.getBoundingClientRect() ?? {};
      host.__STRAYED__ = Math.max(host.__STRAYED__ ?? 0, Math.hypot(left, top));
      requestAnimationFrame(look);
    };
    look();
  });

test('a journey starts, moves, looks and stops with nothing but a controller', async ({ page }) => {
  await plugIn(page);
  await page.goto('/?debug&title');
  await page.locator('.title-screen').waitFor({ timeout: 60000 });
  await expect(page.getByRole('button', { name: 'New game', exact: true })).toBeFocused();
  // A pointer left lying over another entry takes nothing from the one that is chosen.
  const other = page.getByRole('button', { name: 'Settings', exact: true });
  await other.hover();
  await press(page, 'Down');
  await expect(page.getByRole('button', { name: 'Manage saves' })).toBeFocused();
  const rim = () => focused(page).evaluate((on) => getComputedStyle(on, '::before').boxShadow);
  expect(await rim()).toContain('rgb(255, 194, 122)');
  await expect(focused(page)).toHaveCSS('color', 'rgb(255, 194, 122)');
  await expect(other).toHaveCSS('color', 'rgb(244, 251, 255)');
  await press(page, 'Up', 'A');
  // They wake up, and the pause menu has the way past that.
  await expect(page.locator('.first-skip')).toBeVisible({ timeout: 60000 });
  await press(page, 'Menu');
  await expect(page.getByRole('button', { name: 'Resume' })).toBeFocused();
  await press(page, 'Down', 'Down', 'Down', 'Down', 'A');
  await expect(page.locator('.first-skip')).toHaveCount(0);
  await expect(page.locator('dialog[open]')).toHaveCount(0);

  const start = await view(page);
  await stick(page, 'left', 0, -1);
  await expect
    .poll(async () => {
      const { x, z } = await view(page);
      return Math.hypot(x - start.x, z - start.z);
    })
    .toBeGreaterThan(1);
  await stick(page, 'left', 0, 0);
  // They feel their own steps, and only just.
  const step = await shaken(page);
  expect(step).toBeGreaterThan(0.05);
  expect(step).toBeLessThan(0.4);
  await stick(page, 'right', 1, 0);
  await expect.poll(async () => (await view(page)).yaw).not.toBeCloseTo(start.yaw, 1);
  await stick(page, 'right', 0, 0);

  // A click of the right stick whistles, and one that is held whistles lower. Frames are so slow
  // here that a click may count as held too.
  await page.evaluate(() => {
    const host = window as Pad;
    host.whistles = [];
    (window as Host).__BTK__?.bus.on('player:whistled', ({ call }) => host.whistles?.push(call));
  });
  const whistles = () => page.evaluate(() => (window as Pad).whistles);
  await press(page, 'RS');
  await expect.poll(whistles).toHaveLength(1);
  await hold(page, 'RS');
  await expect.poll(async () => (await whistles())?.slice(1)).toEqual(['falling']);
  await hold(page, 'RS', 0);
  // Both sticks at once shut their eyes. The game goes on, and nobody whistles or runs.
  await page.evaluate(() => {
    for (const at of [10, 11])
      (window as Pad).__PAD__?.buttons.splice(at, 1, { pressed: true, value: 1 });
  });
  const listening = page.locator('#ui-root[data-glancing]');
  await expect(listening).toHaveCount(1);
  expect((await view(page)).paused).toBe(false);
  expect(
    await page.evaluate(() => {
      const input = (window as Host).__BTK__?.input;
      return [input?.isDown('close_eyes'), input?.isDown('sprint'), input?.isDown('whistle')];
    }),
  ).toEqual([true, false, false]);
  await hold(page, 'RS', 0);
  await hold(page, 'LS', 0);
  await expect(listening).toHaveCount(0);
  expect(await whistles()).toHaveLength(2);

  await press(page, 'Menu');
  expect((await view(page)).paused).toBe(true);
  await expect(page.getByRole('button', { name: 'Resume' })).toBeFocused();
  // Into the settings, along a slider and back out.
  await press(page, 'Down', 'A');
  const speed = page.getByLabel('Controller and keyboard look speed');
  await speed.focus();
  await press(page, 'Right', 'Right');
  await expect(speed).toHaveValue('1.2');
  // Whoever changes how much they feel, feels it at once.
  await page.getByLabel('Controller vibration').focus();
  await shaken(page);
  await press(page, 'Left');
  await expect(page.getByLabel('Controller vibration')).toHaveValue('90');
  expect(await shaken(page)).toBeCloseTo(0.54);
  await speed.focus();
  // The shoulder buttons go from one part of a long page to the next, and back.
  await press(page, 'RB');
  await expect(page.getByLabel('Graphics preset')).toBeFocused();
  await press(page, 'LB');
  await expect(page.getByRole('checkbox', { name: 'Control hints' })).toBeFocused();
  await press(page, 'B', 'B');
  await expect(page.locator('dialog[open]')).toHaveCount(0);
  expect((await view(page)).paused).toBe(false);
});

test('two buttons trade places, and the words on the screen follow', async ({ page }) => {
  await plugIn(page);
  await page.goto('/?debug');
  await page.waitForFunction(() => Boolean((window as Host).__BTK__));
  await press(page, 'Menu');
  const pause = page.getByRole('dialog');
  await pause.getByRole('button', { name: 'Keybinds', exact: true }).focus();
  await press(page, 'A');
  await pause.getByRole('button', { name: 'Interact: controller X' }).focus();
  await press(page, 'A', 'B');
  await expect(pause.getByRole('button', { name: 'Interact: controller B' })).toBeFocused();
  await expect(pause.getByRole('button', { name: 'Crouch: controller X' })).toBeVisible();
  await expect(pause.getByRole('button', { name: 'Swim down: controller X' })).toBeVisible();
  await expect(pause.getByRole('button', { name: 'Interact: KeyE' })).toBeVisible();
  await press(page, 'Menu', 'Menu');
  await expect(pause).toBeHidden();
  const names = () =>
    page.evaluate(() => (window as Window & { __BTK__?: GameServices }).__BTK__?.input.device);
  expect(await names()).toBe('pad');
  await page.keyboard.press('z');
  expect(await names()).toBe('keys');
});

test('the wrist is worked with a controller', async ({ page }) => {
  await plugIn(page);
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/?debug');
  await page.waitForFunction(() => Boolean((window as Host).__BTK__));
  await outfit(page, {
    pack: [
      { item: 'itm_air_flask', count: 3 },
      { item: 'itm_seal_paste', count: 2 },
    ],
  });
  await press(page, 'View');
  const kit = menu(page);
  const tab = (name: string) => kit.getByRole('tab', { name });
  await expect(tab('Pack')).toBeFocused();
  await press(page, 'RB');
  await expect(tab('Materials')).toHaveAttribute('aria-selected', 'true');
  await press(page, 'LB', 'Down');
  await expect(kit.locator('.kit-cell:focus')).toHaveCount(1);
  await expect(focused(page)).toHaveAttribute('aria-pressed', 'true');
  const cell = await focused(page).boundingBox();
  await press(page, 'Right');
  await expect(kit.locator('.kit-cell:focus')).toHaveCount(1);
  expect((await focused(page).boundingBox())?.x).toBeGreaterThan(cell?.x ?? Infinity);
  // A second press on what is chosen leads to what can be done with it.
  await press(page, 'Left', 'A');
  await expect(kit.locator('.kit-actions button:focus')).toHaveCount(1);
  // The game goes on behind it, and the stick still walks.
  const before = await view(page);
  expect(before.paused).toBe(false);
  await stick(page, 'left', 0, 1);
  await expect.poll(async () => (await view(page)).z).not.toBeCloseTo(before.z, 1);
  await stick(page, 'left', 0, 0);
  await press(page, 'View');
  await expect(kit).toBeHidden();
  // B puts it away as well.
  await press(page, 'View', 'B');
  await expect(kit).toBeHidden();
  await expect(prompt(page)).toBeHidden();

  // With a locker open, one press moves a thing across, and one more brings it back.
  await page.evaluate(() => {
    const target = 'craft_locker' as never;
    (window as Host).__BTK__?.bus.emit('interaction:performed', { target, verb: 'use' });
  });
  await expect(kit).toBeVisible();
  // It starts on something that A can move, and not up on the slider.
  await expect(kit.getByRole('button', { name: 'Air flask, 3' })).toBeFocused();
  await press(page, 'Right');
  await expect(kit.locator('.kit-detail h3')).toHaveText('Seal paste');
  await press(page, 'A');
  const [pack, locker] = [kit.locator('.kit-grid').nth(1), kit.locator('.kit-grid').nth(2)];
  const paste = { name: 'Seal paste, 2' };
  // They are side by side, and what is worn is out of the way under them.
  const [here, there] = [await pack.boundingBox(), await locker.boundingBox()];
  expect(there?.x).toBeGreaterThan((here?.x ?? Infinity) + (here?.width ?? 0) * 0.8);
  await expect(locker.getByRole('button', paste)).toBeVisible();
  await expect(pack.getByRole('button', paste)).toHaveCount(0);
  await locker.getByRole('button', paste).focus();
  await press(page, 'A');
  await expect(pack.getByRole('button', paste)).toBeVisible();
  // The rest of what can be done with it is behind another button.
  await pack.getByRole('button', { name: 'Air flask, 3' }).focus();
  await press(page, 'X');
  await expect(kit.locator('.kit-actions button:focus')).toHaveCount(1);
  await expect(kit.locator('.kit-detail h3')).toHaveText('Air flask');
});

/** Look at something on the page with the right stick, until it lights up in the middle of the view. */
const aim = (on: Locator) =>
  on.evaluate(async (on) => {
    const pad = (window as Pad).__PAD__;
    if (!pad) throw new Error('No pad');
    for (let still = 0; still < 3;) {
      const { left, right, top, bottom } = on.getBoundingClientRect();
      const lit = on.hasAttribute('data-lit');
      still = lit ? still + 1 : 0;
      const lean = (off: number) =>
        lit || Math.abs(off) < 4 ? 0 : Math.sign(off) * Math.min(0.7, 0.2 + Math.abs(off) / 900);
      pad.axes.splice(
        2,
        2,
        lean((left + right - innerWidth) / 2),
        lean((top + bottom - innerHeight) / 2),
      );
      await new Promise(requestAnimationFrame);
    }
  });

test('a fabricator is looked at and pressed with a controller', async ({ page }) => {
  await plugIn(page);
  await page.setViewportSize({ width: 1280, height: 720 });
  await enter(page);
  await outfit(page, {
    pack: [
      { item: 'itm_horn_fibre', count: 4 },
      { item: 'itm_horn_cord', count: 2 },
      { item: 'itm_alloy_plate', count: 2 },
    ],
    handled: ['itm_horn_fibre', 'itm_horn_cord', 'itm_alloy_plate'],
  });
  // Until then nobody knows that they play with one.
  await press(page, 'Up');
  await watchPicture(page);
  await face(page, [27.9, 8.3, 85.2], [29.7, 9.4, 85.2]);
  // It comes out by itself, and takes nothing over: no pointer, and nothing to go through.
  await expect(wall(page)).toHaveAttribute('data-stood', '');
  const { yaw } = await view(page);
  await expect(wall(page).locator(':focus')).toHaveCount(0);
  expect(await page.evaluate(() => !!document.pointerLockElement)).toBe(true);
  // The view turns as ever. Whatever is in the middle of it lights up, and RT presses that.
  const group = wall(page).getByRole('button', { name: /^Components/ });
  await aim(group);
  expect((await view(page)).yaw).not.toBeCloseTo(yaw, 2);
  await press(page, 'RT');
  await expect(group).toHaveAttribute('aria-expanded', 'true');
  const cord = wall(page).getByRole('button', { name: /^Horn cord/ });
  await aim(cord);
  await expect(wall(page)).toContainText('RT · Make');
  await press(page, 'RT');
  await expect(wall(page).getByRole('status')).toContainText('made', { timeout: 60000 });
  // No button uses the machine itself. It folds for whoever looks away, and comes back by itself.
  await face(page, [27.9, 8.3, 85.2], [20, 9.4, 85.2]);
  await expect(wall(page)).toHaveCount(0);
  await face(page, [27.9, 8.3, 85.2], [29.7, 9.4, 85.2]);
  await expect(wall(page)).toHaveAttribute('data-stood', '');
  await expect(prompt(page)).toBeHidden();
  // They can go on walking the whole time. Once they have left it goes off by itself.
  await stick(page, 'left', 0, 1);
  await expect(wall(page)).toHaveCount(0);
  await stick(page, 'left', 0, 0);
  expect(await strayed(page)).toBe(0);
});

test('an animal that asks for it is petted with a controller', async ({ page }) => {
  await plugIn(page);
  await page.setViewportSize({ width: 640, height: 360 });
  await enter(page);
  await drawLess(page);
  const [x, y, z] = await grounds(page, 'basin_burble', 5);
  await face(page, [x, y + 1.5, z + 6], [x, y + 1.5, z]);
  // It is met on a day when it is not shy, a little way off, and does the rest by itself.
  await page.evaluate(async () => {
    const game = (window as Life).__BTK__;
    const one = game?.openLife?.burbles[5];
    if (!game || !one) throw new Error('No animal');
    if (game.survival) Object.assign(game.survival, { step: () => undefined });
    const { x, y, z } = game.render.camera.position;
    // On a slow machine it has met them by now, and may be hiding or be asking already.
    Object.assign(one, { met: true, shy: false, wait: 0, mood: 'home', since: 0 });
    one.rover.position.splice(0, 3, x, y - 0.3, z - 2.5);
    // A prompt from before that goes away first.
    for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame);
  });
  const strokes = () =>
    page.evaluate(() => (window as Life).__BTK__?.openLife?.burbles[5]?.strokes ?? 0);
  await expect(prompt(page).filter({ hasText: 'Pet', visible: true })).toBeVisible({
    timeout: 40000,
  });
  await press(page, 'X');
  await expect.poll(strokes, { timeout: 40000 }).toBeGreaterThan(0);
  // Meanwhile the view holds still, whatever they do with the stick. A push on the other one ends it.
  const { held, turned, free } = await page.evaluate(async () => {
    const [game, pad] = [(window as Life).__BTK__, (window as Pad).__PAD__];
    const one = game?.openLife?.burbles[5];
    if (!game || !one || !pad) throw new Error('Nobody there');
    const { rotation } = game.render.camera;
    const { clock } = game;
    const wait = async (seconds: number) => {
      const from = clock.elapsed;
      while (clock.elapsed - from < seconds) await new Promise(requestAnimationFrame);
    };
    await wait(0.6);
    const held = one.mood;
    const { y } = rotation;
    pad.axes[2] = 0.8;
    await wait(0.6);
    const turned = Math.abs(rotation.y - y);
    pad.axes[2] = 0;
    pad.axes[1] = 1;
    await wait(0.6);
    pad.axes[1] = 0;
    return { held, turned, free: one.mood };
  });
  expect(held).toBe('petted');
  expect(turned).toBeLessThan(0.01);
  expect(free).not.toBe('petted');
});

test('the habitat builder comes out into the hand, and shows its list when it is used', async ({
  page,
}) => {
  await plugIn(page);
  await enter(page);
  await outfit(page, { pack: [{ item: 'itm_assembler', count: 1 }] });
  await face(page, [16, 8.1, 80], [24, 9, 80]);
  const words = page.locator('.build-prompt');
  await press(page, 'Left');
  await expect(words).toBeVisible();
  await expect(words).toContainText('X · Choose what to build');
  await expect(menu(page)).toBeHidden();
  await press(page, 'X');
  await expect(menu(page)).toContainText('Rooms');
  await press(page, 'B');
  await expect(menu(page)).toBeHidden();
  // With bare hands there is nothing to build with, until it is taken up again.
  await press(page, 'Right');
  await expect(words).toBeHidden();
  await press(page, 'X');
  await expect(menu(page)).toBeHidden();
  await press(page, 'Right');
  await expect(words).toBeVisible();
  await press(page, 'Left');
  await expect(words).toBeHidden();
  await press(page, 'X');
  await expect(menu(page)).toBeHidden();
});

test('View opens the page that a pill speaks of, while it is up', async ({ page }) => {
  await plugIn(page);
  await enter(page);
  // Only a pad that was last touched says what View does.
  await press(page, 'LS');
  const title = await page.evaluate(() => {
    const game = (window as Host).__BTK__;
    const [first] = game?.content.bundle.discoveries ?? [];
    if (!game || !first) throw new Error('Nothing to find');
    game.discovery.record(first.id as Parameters<typeof game.discovery.record>[0]);
    return first.title;
  });
  const pill = page.locator('.hud-notification[data-page]');
  await expect(pill).toContainText('View');
  await press(page, 'View');
  const kit = menu(page);
  await expect(kit.locator('.kit-detail h3')).toHaveText(title);
  // The row says that it is new for a moment, and then where it was found.
  const [fresh, place] = [
    kit.locator('.kit-when > span').first(),
    kit.locator('.kit-when > span + span'),
  ];
  if (await fresh.count()) await expect(place).toHaveCSS('opacity', '1', { timeout: 10000 });
  await press(page, 'View');
  await expect(kit).toBeHidden();
  await expect(pill).toHaveCount(0, { timeout: 30000 });
  // With no pill left it is the pack again.
  await press(page, 'View');
  await expect(kit.getByRole('tab', { name: 'Pack' })).toHaveAttribute('aria-selected', 'true');
  await press(page, 'B');

  await page.evaluate(() => {
    const game = (window as Host).__BTK__;
    const item = game?.content.bundle.deposits?.[0]?.yields[0]?.item;
    if (!game || !item) throw new Error('No deposit');
    game.bus.emit('site:surveyed', { name: 'A seam', item: item as never, nearby: 0 });
  });
  await expect(pill).toContainText('Details in jotter · Materials');
  await press(page, 'View');
  await expect(kit.getByRole('tab', { name: 'Materials' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
});

test('a Manta is painted and named with nothing but a controller', async ({ page }) => {
  await plugIn(page);
  await enter(page);
  const [x, y, z]: Vec3 = [-90, -9, -150];
  await outfit(page, {
    learned: ['veh_manta'],
    fleet: [
      {
        ...{ id: 1, vehicle: 'veh_manta', position: [x, y, z], heading: 0 },
        ...{ hull: 1, charge: 60, cargo: [], bays: [], piloted: false },
      },
    ],
  });
  await expect(async () => {
    await face(page, [x, y - 1.7, z + 3.4], [x, y, z + 1.6]);
    await expect(prompt(page)).toContainText('Open the hold', { timeout: 5000 });
  }).toPass({ timeout: 40000 });
  await press(page, 'X');
  const button = menu(page).getByRole('button', { name: 'Paint and name' });
  await button.focus();
  await press(page, 'A');

  const sheet = page.getByRole('dialog', { name: 'Manta' });
  await expect(sheet.getByRole('button', { name: 'Magnolia' })).toBeFocused();
  // The hull is looked at from outside meanwhile, and can be turned.
  const away = () =>
    page.evaluate(
      () => (window as Window & { __BTK__?: { chase?: { away: number } } }).__BTK__?.chase?.away,
    );
  await expect.poll(away).toBeGreaterThan(3);
  await press(page, 'Down', 'A');
  await expect(sheet.getByRole('button', { name: 'Red lead' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await press(page, 'RB', 'RB');
  await expect(sheet.getByRole('tab', { name: 'Wings' })).toBeFocused();
  await press(page, 'Down', 'Right', 'A');
  await expect(sheet.getByRole('button', { name: 'Band' })).toHaveAttribute('aria-pressed', 'true');
  // A name without a keyboard comes off the stencils.
  await press(page, 'RB', 'Down', 'A', 'Right', 'A');
  await expect(page.getByRole('dialog', { name: 'Ab' })).toBeVisible();
  await press(page, 'B');
  await expect(page.locator('dialog[open]')).toHaveCount(0);
  await expect.poll(away).toBe(0);
  await expect(prompt(page)).toContainText('Ab');

  await save(page);
  const kept = await page.evaluate(async () => {
    const store = (window as Host).__BTK__?.persistence;
    const slot = 'main_slot_1' as Parameters<NonNullable<GameServices['persistence']>['load']>[0];
    const { sections } = JSON.parse((await store?.exportSlot(slot)) ?? '') as {
      sections: { expedition: { data: { fleet: VesselSave[] } } };
    };
    return sections.expedition.data.fleet[0]?.livery;
  });
  expect(kept).toMatchObject({ title: 'Ab', skin: 'red_lead', pattern: 'band' });

  // And it is flown with it: the throttle on the bumpers, the hull on the left stick.
  const flown = () =>
    page.evaluate(() => {
      const { vehicles, input } = (window as Flight).__BTK__ ?? {};
      const [roll = 0] = vehicles?.lie.slice(5) ?? [];
      return { throttle: vehicles?.throttle.asked, roll, scans: input?.isDown('scan') };
    });
  await expect(async () => {
    await face(page, [x - 3.4, y - 1.6, z - 0.6], [x - 0.5, y + 0.2, z - 0.6]);
    await expect(prompt(page)).toContainText('Board', { timeout: 5000 });
  }).toPass({ timeout: 40000 });
  await press(page, 'X');
  await expect(page.locator('.helm-prompt:not([hidden])')).toContainText(
    'RB\u00a0LB\u00a0throttle',
  );
  await hold(page, 'RB');
  await expect.poll(async () => (await flown()).throttle).toBeGreaterThan(0.4);
  await hold(page, 'RB', 0);
  await stick(page, 'left', 1, 0);
  await expect.poll(async () => (await flown()).roll).toBeLessThan(-0.5);
  await stick(page, 'left', 0, 0);
  // Let go, it stays the way it is.
  await page.waitForTimeout(400);
  const { roll } = await flown();
  await page.waitForTimeout(600);
  expect(Math.cos((await flown()).roll - roll)).toBeGreaterThan(0.98);
  expect((await flown()).throttle).toBeGreaterThan(0.4);
  // Held in, the right stick scans. A click of it is the view from outside.
  await hold(page, 'RS');
  await expect.poll(async () => (await flown()).scans).toBe(true);
  await hold(page, 'RS', 0);
  expect(await flown()).toMatchObject({ scans: false });
  await expect.poll(away).toBe(0);
  await click(page, 'RS');
  await expect.poll(away).toBeGreaterThan(3);
});

test('a rewind takes a pilot and their Manta out of the ground', async ({ page }) => {
  await plugIn(page);
  await page.goto('/?debug&title');
  await enterGame(page);
  const slot = 'main_slot_1' as Parameters<GameServices['persistence']['load']>[0];
  const offered = () =>
    page.evaluate(
      async (slot) => (await (window as Host).__BTK__?.persistence.moments(slot))?.length,
      slot,
    );
  // The game keeps them by itself.
  await expect.poll(offered, { timeout: 60000 }).toBe(1);

  const [x, y, z]: Vec3 = [-90, -9, -150];
  await outfit(page, {
    pack: [{ item: 'itm_iron_slate', count: 6 }],
    fleet: [
      {
        ...{ id: 1, vehicle: 'veh_manta', position: [x, y, z], heading: 0 },
        ...{ hull: 1, charge: 60, cargo: [], bays: [], piloted: true },
      },
    ],
  });
  const lies = async () => {
    await save(page);
    return page.evaluate(async (slot) => {
      const { sections } = JSON.parse(
        (await (window as Host).__BTK__?.persistence.exportSlot(slot)) ?? '',
      ) as { sections: { expedition: { data: { fleet: VesselSave[]; pack: object[] } } } };
      const { fleet, pack } = sections.expedition.data;
      return { manta: fleet[0], pack };
    }, slot);
  };

  // Far into the rock, for more than a minute, and by then the save has it too.
  await page.evaluate(
    async ([slot, position]) => {
      const game = (window as Host).__BTK__;
      if (!game) throw new Error('No game');
      await game.persistence.remember(slot);
      game.bus.emit('debug:teleport-requested', { position });
      const clock = game.clock as GameServices['clock'] & Pick<SimulationClock, 'restoreElapsed'>;
      clock.restoreElapsed(clock.elapsed + 65);
    },
    [slot, [x + 60, -120, z] as Vec3] as const,
  );
  await expect.poll(async () => (await view(page)).x, { timeout: 30000 }).toBeGreaterThan(x + 50);
  await save(page);

  await press(page, 'Menu', 'Down', 'Down', 'Down', 'Down', 'Down');
  await expect(page.getByRole('button', { name: 'Rewind', exact: true })).toBeFocused();
  await press(page, 'A');
  await expect(focused(page)).toHaveText('1 minute ago');
  // The page is loaded again before the button comes up.
  await hold(page, 'A').catch(() => undefined);
  await expect(page.locator('.title-screen')).toContainText('Rewound 1 minute', { timeout: 60000 });
  await expect(page.getByRole('button', { name: 'Continue' })).toBeFocused();
  await press(page, 'A');
  // The game on the loading screen has a page of its own. What leads out of it opens nothing here.
  await loadingGame(page).getByRole('button', { name: 'Your save is ready' }).waitFor();
  const cover = page.frames().find((frame) => frame !== page.mainFrame());
  if (!cover) throw new Error('Nothing to load by');
  await hold(cover, 'Menu');
  // Letting go goes in, and the page of that game is gone before it has drawn again.
  await hold(cover, 'Menu', 0).catch(() => undefined);
  await expect(page.locator('.title-screen, .cover')).toHaveCount(0);
  await expect(page.locator('dialog[open]')).toHaveCount(0);
  const { manta, pack } = await lies();
  expect(manta).toMatchObject({ piloted: true, hull: 1 });
  expect(Math.hypot(...[x, y, z].map((v, i) => v - (manta?.position[i] ?? 0)))).toBeLessThan(12);
  expect(pack[0]).toEqual({ item: 'itm_iron_slate', count: 6 });
});

test('the ears that suit somebody best are found with a controller, over the title', async ({
  page,
}) => {
  await plugIn(page);
  await page.goto('/?debug&title');
  await page.locator('.title-screen').waitFor({ timeout: 60000 });
  await page.getByRole('button', { name: 'Settings', exact: true }).focus();
  await press(page, 'A');
  const tune = page.getByRole('button', { name: 'Tune to my ears' });
  await tune.focus();
  await press(page, 'A');
  const test = page.locator('.ear-test');
  const first = test.getByRole('button', { name: 'First', exact: true });
  const second = test.getByRole('button', { name: 'Second', exact: true });
  await expect(first).toBeFocused({ timeout: 30000 });
  // B takes them back to where they were, and only so far.
  await press(page, 'B');
  await expect(test).toBeHidden();
  await expect(tune).toBeFocused();
  await press(page, 'A');
  await expect(first).toBeFocused();

  await press(page, 'Right', 'A');
  await expect(second).toHaveAttribute('aria-pressed', 'true');
  await press(page, 'Down');
  await expect(focused(page)).toHaveText(/is more real|no difference/);
  // The place is kept from one pair to the next, so the same button does for all of them.
  await test.getByRole('button', { name: 'is more real' }).focus();
  for (let round = 0; round < 3; round++) {
    await expect(focused(page)).toHaveText(/is more real/);
    await press(page, 'A');
    await expect(test.locator('[aria-busy]')).toHaveCount(0);
  }
  const far = await test.getByRole('progressbar').getAttribute('aria-valuenow');
  expect(Number(far)).toBeGreaterThanOrEqual(15);
  await press(page, 'B');
  await expect(tune).toBeFocused();
});
