import type { Locator, Page } from './play';
import { expect, test } from './play';
import { enter, face, menu, outfit, pass, prompt, wall, type Host } from './field';

// A tablet of the size that this was asked for.
test.use({ hasTouch: true, viewport: { width: 1368, height: 912 } });

type At = readonly [x: number, y: number];

/** Fingers on the glass, as many as it takes. Playwright's own has one that only taps. */
async function fingers(page: Page) {
  const glass = await page.context().newCDPSession(page);
  const on = new Map<number, At>();
  const say = (type: 'touchStart' | 'touchMove' | 'touchEnd') =>
    glass.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: [...on].map(([id, [x, y]]) => ({ id, x, y })),
    });
  return {
    down: async (id: number, at: At) => {
      on.set(id, at);
      await say('touchStart');
    },
    move: async (id: number, to: At, steps = 6) => {
      const [x, y] = on.get(id) ?? to;
      for (let i = 1; i <= steps; i++) {
        on.set(id, [x + ((to[0] - x) * i) / steps, y + ((to[1] - y) * i) / steps]);
        await say('touchMove');
      }
    },
    up: async (id: number) => {
      on.delete(id);
      await say('touchEnd');
    },
  };
}
const middle = async (on: Locator): Promise<At> => {
  const box = await on.boundingBox();
  if (!box) throw new Error('Not there');
  return [box.x + box.width / 2, box.y + box.height / 2];
};
const now = (page: Page) =>
  page.evaluate(() => {
    const game = (window as Host).__BTK__;
    if (!game) throw new Error('No game');
    const { position, rotation } = game.render.camera;
    const { device } = game.input;
    const [forward, run] = [game.input.amount('move_forward'), game.input.isDown('sprint')];
    const { paused } = game.clock;
    return { x: position.x, z: position.z, yaw: rotation.y, device, forward, run, paused };
  });
const controls = (page: Page) => page.getByRole('group', { name: 'Touch controls' });
const press = (page: Page, name: string) =>
  controls(page).getByRole('button', { name, exact: true });

test('a journey starts, moves, looks and stops with nothing but fingers', async ({ page }) => {
  await page.goto('/?debug&title');
  await page.locator('.title-screen').waitFor({ timeout: 60000 });
  await page.getByRole('button', { name: 'New game', exact: true }).tap();
  await expect(press(page, 'Use')).toBeHidden();
  await page.getByRole('button', { name: 'Skip' }).tap({ timeout: 60000 });
  await expect(press(page, 'Use')).toBeVisible();
  await expect(page.locator('.first-controls')).toContainText('Left thumb');

  // The left thumb walks and then runs, while the right one looks around.
  const hand = await fingers(page);
  const start = await now(page);
  await hand.down(1, [200, 700]);
  await hand.move(1, [200, 650]);
  await expect.poll(async () => (await now(page)).forward).toBeGreaterThan(0.6);
  expect((await now(page)).run).toBe(false);
  await hand.down(2, [900, 400]);
  await hand.move(2, [1100, 400]);
  await expect.poll(async () => (await now(page)).yaw - start.yaw).toBeLessThan(-0.4);
  await hand.move(1, [200, 600]);
  await expect.poll(async () => (await now(page)).run).toBe(true);
  await expect
    .poll(async () => {
      const { x, z } = await now(page);
      return Math.hypot(x - start.x, z - start.z);
    })
    .toBeGreaterThan(1);
  await hand.up(2);
  await hand.up(1);
  await expect.poll(async () => (await now(page)).forward).toBe(0);
  expect(await now(page)).toMatchObject({ run: false, device: 'touch' });

  // A button that is held can be looked around from. The clicks that follow a tap change nothing.
  const { yaw } = await now(page);
  const scan = await middle(press(page, 'Scan'));
  await hand.down(3, scan);
  await hand.move(3, [scan[0] - 150, scan[1]]);
  await expect.poll(async () => (await now(page)).yaw).toBeGreaterThan(yaw + 0.3);
  const scans = () => page.evaluate(() => (window as Host).__BTK__?.input.isDown('scan'));
  expect(await scans()).toBe(true);
  await hand.up(3);
  expect(await scans()).toBe(false);
  await page.touchscreen.tap(900, 300);
  await expect(press(page, 'Use')).toBeVisible();
  expect(await page.evaluate(() => !!document.pointerLockElement)).toBe(false);

  const whistled = page.evaluate(
    () =>
      new Promise((done) => {
        (window as Host).__BTK__?.bus.on('player:whistled', ({ call }) => {
          done(call);
        });
      }),
  );
  await press(page, 'Whistle').tap();
  expect(await whistled).toBe('rising');

  await press(page, 'Pause').tap();
  await expect(press(page, 'Use')).toBeHidden();
  expect((await now(page)).paused).toBe(true);
  await page.getByRole('button', { name: 'Resume' }).tap();
  await expect(press(page, 'Use')).toBeVisible();
  expect((await now(page)).paused).toBe(false);

  // The wrist opens and shuts, and one tap keeps it up for its gauges.
  await press(page, 'Pack').tap();
  await expect(menu(page)).toBeVisible();
  await menu(page).getByRole('tab', { name: 'Materials' }).tap();
  await expect(menu(page).getByRole('tab', { name: 'Materials' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await menu(page).getByRole('button', { name: 'Close' }).tap();
  await expect(menu(page)).toBeHidden();
  await press(page, 'More').tap();
  await press(page, 'Wrist').tap();
  await expect(press(page, 'Wrist')).toHaveAttribute('aria-pressed', 'true');
  await press(page, 'Wrist').tap();
  await expect(press(page, 'Wrist')).toHaveAttribute('aria-pressed', 'false');

  // At the helm of something there are other things to press.
  await expect(press(page, 'Horn')).toBeHidden();
  await page.evaluate(() => {
    const moves = { mode: 'piloting', previous: 'walking' } as const;
    (window as Host).__BTK__?.bus.emit('player:movement-mode-changed', moves);
  });
  await expect(press(page, 'Horn')).toBeVisible();
  await expect(press(page, 'Build')).toBeHidden();

  await page.keyboard.press('z');
  await expect(press(page, 'Use')).toBeHidden();
  expect((await now(page)).device).toBe('keys');
});

test('a finger takes over from the mouse, and works a fabricator', async ({ page }) => {
  await enter(page);
  await outfit(page, {
    pack: [
      { item: 'itm_horn_fibre', count: 4 },
      { item: 'itm_horn_cord', count: 2 },
      { item: 'itm_alloy_plate', count: 2 },
    ],
    handled: ['itm_horn_fibre', 'itm_horn_cord', 'itm_alloy_plate'],
  });
  await face(page, [27.9, 8.3, 85.2], [29.7, 9.4, 85.2]);
  await expect(wall(page)).toHaveAttribute('data-stood', '');
  // The game goes on: letting go of the mouse is no reason to stop it.
  await wall(page)
    .getByRole('button', { name: /^Components/ })
    .tap();
  await expect(press(page, 'Use')).toBeVisible();
  expect((await now(page)).paused).toBe(false);
  // One tap tells what it takes. Another one makes it.
  const tile = (name: RegExp) => wall(page).getByRole('button', { name });
  await tile(/^Horn cord/).tap();
  await expect(wall(page).locator('.fab-page h3')).toHaveText('Horn cord');
  await expect(wall(page).getByRole('status')).not.toContainText('made');
  await expect(wall(page)).toContainText('Tap · Make');
  await tile(/^Horn cord/).tap();
  await expect(wall(page).getByRole('status')).toContainText('made', { timeout: 60000 });
  // Until that has been handed over, a line of it lies over the machine, where the next tap goes.
  await expect(wall(page)).not.toHaveAttribute('data-away');
  // A tap beside it puts it away. Whoever steps away and comes back has it again.
  await page.touchscreen.tap(700, 60);
  await expect(wall(page)).toHaveCount(0);
  await expect(prompt(page)).toBeHidden();
  await face(page, [25.4, 8.3, 85.2], [29.7, 9.4, 85.2]);
  await pass(page, 0.3);
  await face(page, [27.9, 8.3, 85.2], [29.7, 9.4, 85.2]);
  await expect(wall(page)).toHaveCount(1);
  await page.mouse.move(300, 300);
  await page.waitForTimeout(900);
  await page.mouse.move(500, 320, { steps: 4 });
  await expect(press(page, 'Use')).toBeHidden();
});

test('a Manta goes where a finger looks, with one thumb to drive it', async ({ page }) => {
  await enter(page);
  await outfit(page, {
    fleet: [
      {
        ...{ id: 1, vehicle: 'veh_manta', position: [-90, -9, -150], heading: 0, hull: 1 },
        ...{ charge: 90, cargo: [], bays: [], piloted: true },
      },
    ],
  });
  const helm = page.locator('.helm-prompt:not([hidden])');
  await expect(helm).toContainText('throttle', { timeout: 60000 });
  await page.touchscreen.tap(900, 300);
  await expect(helm).toContainText('Left thumb\u00a0go');
  await expect(press(page, 'Up')).toBeVisible();
  for (const name of ['Faster', 'Slower', 'Left', 'Right'])
    await expect(press(page, name)).toBeHidden();

  const hand = await fingers(page);
  const start = await now(page);
  await hand.down(1, [200, 700]);
  await hand.move(1, [200, 645]);
  await expect
    .poll(async () => {
      const { x, z } = await now(page);
      return Math.hypot(x - start.x, z - start.z);
    })
    .toBeGreaterThan(2);
  const { yaw } = await now(page);
  await hand.down(2, [900, 400]);
  await hand.move(2, [700, 400]);
  await expect.poll(async () => (await now(page)).yaw).toBeGreaterThan(yaw + 0.2);
  await hand.up(2);
  await hand.up(1);

  // Whoever takes the keys has the whole plane, and a finger brings the easy way back.
  const flies = () => page.evaluate(() => (window as Host).__BTK__?.input.flying);
  expect(await flies()).toBe(false);
  await page.keyboard.press('z');
  await expect.poll(flies).toBe(true);
  await page.touchscreen.tap(900, 300);
  await expect.poll(flies).toBe(false);
});
