import type { GameServices, Vec3 } from '../../src/contracts';
import type { Bellows } from '../../src/expedition/bellows';
import { drawLess, enter, face, ground, make, menu, outfit, wall } from './field';
import { expect, test, type Page } from './play';

type Host = Window & { __BTK__?: GameServices & { bellows?: Bellows } };

/** Where each of them is, and whether it has come to rest. */
const out = (page: Page) =>
  page.evaluate(() =>
    ((window as Host).__BTK__?.bellows?.out ?? []).map(({ position, rest }) => ({
      at: [...position] as [number, number, number],
      stands: position[1] <= rest,
    })),
  );

test('the first thing on offer is a squeezebox, and the beat in the ground gives air from it', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  // The swell rocks the arm that the menu hangs on, and nothing on it would hold still for a click.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await enter(page);
  await drawLess(page);
  await page.mouse.move(640, 700);

  // With nothing in the pack, this is what the machine is open at.
  await face(page, [27.9, 8.3, 85.2], [29.7, 9.4, 85.2]);
  const about = menu(page).getByRole('heading', { level: 3 });
  await expect(about).toHaveText('Squeezebox');
  await expect(menu(page).locator('.fab-tile').first()).toHaveAccessibleName(/^Squeezebox/);

  // Three handfuls from beside the craft are all that it takes.
  await outfit(page, {
    pack: ['itm_amber_resin', 'itm_horn_fibre', 'itm_iron_slate'].map((item) => ({
      item,
      count: 2,
    })),
    handled: ['itm_amber_resin', 'itm_horn_fibre', 'itm_iron_slate'],
  });
  // Back again only once it has folded, or it folds in front of them.
  await face(page, [25.4, 8.3, 85.2], [29.7, 9.4, 85.2]);
  await expect(menu(page)).toHaveCount(0);
  await face(page, [27.9, 8.3, 85.2], [29.7, 9.4, 85.2]);
  await expect(wall(page)).toHaveAttribute('data-stood', '');
  await make(page, 'Squeezebox');
  await page.keyboard.press('Escape');
  await expect(menu(page)).toHaveCount(0);

  const [x, z] = [0, -10];
  const bed = await ground(page, x, z);
  await face(page, [x, bed + 2, z], [x, bed + 2, z - 9]);
  await page.keyboard.press('v');
  const kit = page.locator('dialog.kit-menu');
  await kit.getByRole('button', { name: /^Squeezebox/ }).click();
  await kit.getByRole('button', { name: 'Use', exact: true }).click();
  await page.keyboard.press('Escape');
  await expect.poll(async () => (await out(page))[0]?.stands, { timeout: 20_000 }).toBe(true);
  const at = (await out(page))[0]?.at ?? [0, 0, 0];

  // Whoever stays over it has more air after a beat than before.
  const over: Vec3 = [at[0], at[1] + 1.4, at[2]];
  const gained = await page.evaluate(async (over) => {
    const game = (window as Host).__BTK__;
    if (!game) throw new Error('No game');
    let [last, most] = [1, 0];
    const stop = game.bus.on('player:dive-changed', ({ breath }) => {
      most = Math.max(most, breath - last);
      last = breath;
    });
    const until = game.clock.elapsed + 26;
    while (game.clock.elapsed < until && most < 0.1) {
      // Being put down is like coming up for air, so only somebody who has drifted off is.
      const { x, z } = game.render.camera.position;
      if (Math.hypot(x - over[0], z - over[2]) > 1.2)
        game.bus.emit('debug:teleport-requested', { position: over });
      await new Promise(requestAnimationFrame);
    }
    stop();
    return most;
  }, over);
  expect(gained).toBeGreaterThan(0.1);
  expect(errors).toEqual([]);
});
