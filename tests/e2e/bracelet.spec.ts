import type { Mesh, Object3D, Scene } from 'three';
import type { GameServices } from '../../src/contracts';
import { expect, test, type Page } from './play';
import { enter, menu, outfit } from './field';

type Host = Window & {
  __BTK__?: GameServices & { render: { view: { scene: Scene } } };
  cues?: string[];
};

/** Where the bracelet is, and whether it draws a picture, as the camera of the hands has it. */
const wrist = (page: Page) =>
  page.evaluate(() => {
    const scene = (window as Host).__BTK__?.render.view.scene;
    const glove = scene?.getObjectByName('open-glove');
    const rays = scene?.getObjectByName('wrist-rays') as Mesh | undefined;
    const grip = scene?.getObjectByName('grip')?.parent as Object3D | undefined;
    if (!glove || !rays || !grip) throw new Error('No hands');
    const { x, y } = glove.position;
    return {
      // Close to the middle of the view, or laid across the foot of it.
      up: y > -0.08 && x > 0.04,
      flat: y < -0.14 && x > 0.04,
      rays: rays.visible,
      right: grip.visible,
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
  expect(await page.evaluate(() => (window as Host).cues)).toContain('wrist_low');
  await expect.poll(() => wrist(page), { timeout: 15000 }).toEqual(down);
});

test('the pack and the menu hang over the wrist while the game goes on', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await enter(page);
  await outfit(page, { pack: [{ item: 'itm_air_flask', count: 3 }] });
  await page.keyboard.press('i');
  const kit = page.getByRole('dialog', { name: 'Field kit' });
  await expect(kit).toBeVisible();
  await expect.poll(() => wrist(page)).toEqual({ up: false, flat: true, rays: true, right: false });
  const paused = () => page.evaluate(() => (window as Host).__BTK__?.clock.paused);
  expect(await paused()).toBe(false);
  for (const name of ['Oxygen', 'Health', 'Warmth'])
    await expect(kit.getByRole('meter', { name })).toHaveAttribute('aria-valuenow', '100');
  // All of it is in the view at once, on a sheet that leans the way the bracelet does.
  await expect(kit).toHaveAttribute('data-stood', '');
  for (const part of ['Pause the game', 'Journal', 'Settings', 'Key bindings', 'Close'])
    await expect(kit.getByRole('button', { name: part, exact: true })).toBeInViewport({ ratio: 1 });
  const wide = async (part: string) => (await kit.locator(part).boundingBox())?.width ?? 0;
  expect(await wide('footer')).toBeGreaterThan(1.1 * (await wide('header')));

  // What is under the pointer comes up off the sheet, and its place on the sheet stays put.
  const flask = kit.getByRole('button', { name: 'Air flask, 3' });
  const height = async () => (await flask.locator('svg').boundingBox())?.height ?? 0;
  await kit.getByRole('tab', { name: 'Pack' }).hover();
  const [place, low] = [await flask.boundingBox(), await height()];
  await flask.hover();
  await expect.poll(height).toBeGreaterThan(low * 1.03);
  const now = await flask.boundingBox();
  expect(Math.abs((now?.y ?? 0) - (place?.y ?? 0))).toBeLessThan(1);
  await flask.click();
  await expect(kit.locator('.kit-detail')).toContainText('3 in the pack');
  // A page of the menu takes the place of the pack, and Escape or a tab brings that back.
  const settings = page.getByRole('dialog', { name: 'Settings' });
  await kit.getByRole('button', { name: 'Settings', exact: true }).click();
  await expect(settings.getByLabel('Field of view')).toBeVisible();
  await expect(menu(page).locator('.kit-body')).toBeHidden();
  await page.keyboard.press('Escape');
  await expect(kit.locator('.kit-detail')).toContainText('Air flask');
  await expect(kit.getByRole('button', { name: 'Settings', exact: true })).toBeFocused();
  await kit.getByRole('button', { name: 'Journal', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Journal' })).toBeVisible();
  await page.getByRole('tab', { name: 'Field guide' }).click();
  await expect(kit.locator('.kit-guide')).toBeVisible();
  await expect(page.locator('.holo-page')).toBeHidden();
  await page.keyboard.press('Escape');
  await expect(menu(page)).toBeHidden();
  await expect.poll(() => wrist(page)).toEqual(down);
  expect(await paused()).toBe(false);

  // The journal has a key of its own, and that shuts all of it again.
  await page.keyboard.press('j');
  await expect(page.getByRole('dialog', { name: 'Journal' })).toBeVisible();
  expect(await paused()).toBe(false);
  await page.keyboard.press('j');
  await expect(menu(page)).toBeHidden();
});

test('walking goes on under the hologram, until somebody pauses the game from it', async ({
  page,
}) => {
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
  await page.keyboard.press('i');
  const kit = menu(page);
  await expect(kit).toBeVisible();
  const start = await at();
  await page.keyboard.down('w');
  await expect.poll(() => far(start)).toBeGreaterThan(1);
  await page.keyboard.up('w');
  await kit.getByRole('button', { name: 'Pause the game' }).click();
  await expect(kit).toBeVisible();
  await expect(kit.locator('.holo-state')).toHaveText('Paused');
  const stopped = await at();
  expect(stopped.paused).toBe(true);
  await page.keyboard.press('w', { delay: 200 });
  // The head still comes to rest after the last step, by far less than a millimetre.
  expect(await far(stopped)).toBeLessThan(0.001);
  const { paused, time } = await at();
  expect({ paused, time }).toEqual({ paused: true, time: stopped.time });
  await kit.getByRole('button', { name: 'Resume' }).click();
  await expect(kit).toBeHidden();
  expect((await at()).paused).toBe(false);
  // Escape is still the way to stop it at once.
  await page.keyboard.press('Escape');
  await expect(kit.getByRole('button', { name: 'Resume' })).toBeFocused();
  expect((await at()).paused).toBe(true);
});

test('in a small window the menu and the pack take turns', async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 360 });
  await enter(page);
  await page.keyboard.press('i');
  const kit = menu(page);
  await expect(kit.locator('.kit-main')).toBeVisible();
  const pause = kit.getByRole('button', { name: 'Pause the game' });
  await expect(pause).toBeHidden();
  await kit.getByRole('button', { name: 'Menu', exact: true }).click();
  await expect(pause).toBeFocused();
  await expect(kit.locator('.kit-main')).toBeHidden();
  await page.getByRole('tab', { name: 'Pack' }).click();
  await expect(kit.locator('.kit-main')).toBeVisible();
  await kit.getByRole('button', { name: 'Close' }).click();
  await expect(kit).toBeHidden();
});
