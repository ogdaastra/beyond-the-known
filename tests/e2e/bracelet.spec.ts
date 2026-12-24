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
      flat: y < -0.2 && x > 0.04,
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

test('the pack and the menu stand over a flat wrist, each with the use of the other panes', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await enter(page);
  await outfit(page, { pack: [{ item: 'itm_air_flask', count: 3 }] });
  await page.keyboard.press('i');
  const kit = page.getByRole('dialog', { name: 'Field kit' });
  await expect(kit).toBeVisible();
  await expect.poll(() => wrist(page)).toEqual({ up: false, flat: true, rays: true, right: false });
  expect(await page.evaluate(() => (window as Host).__BTK__?.clock.paused)).toBe(true);
  for (const name of ['Oxygen', 'Health', 'Warmth'])
    await expect(kit.getByRole('meter', { name })).toHaveAttribute('aria-valuenow', '100');
  // All of it is in the view at once, clear of the wrist that it stands on.
  for (const part of ['Resume', 'Journal', 'Settings', 'Key bindings', 'Close'])
    await expect(kit.getByRole('button', { name: part, exact: true })).toBeInViewport({ ratio: 1 });
  const strip = await kit.locator('.kit-vitals').boundingBox();
  expect((strip?.y ?? 0) + (strip?.height ?? 0)).toBeLessThan(720 * 0.78);

  await kit.getByRole('button', { name: 'Air flask, 3' }).click();
  await expect(kit.locator('.kit-detail')).toContainText('3 in the pack');
  // A page of the menu takes the place of the pack, and Escape or a tab brings that back.
  const settings = page.getByRole('dialog', { name: 'Settings' });
  await kit.getByRole('button', { name: 'Settings', exact: true }).click();
  await expect(settings.getByLabel('Field of view')).toBeVisible();
  await expect(page.locator('.kit-body')).toBeHidden();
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
  expect(await page.evaluate(() => (window as Host).__BTK__?.clock.paused)).toBe(false);

  // The journal has a key of its own, and that shuts all of it again.
  await page.keyboard.press('j');
  await expect(page.getByRole('dialog', { name: 'Journal' })).toBeVisible();
  await page.keyboard.press('j');
  await expect(menu(page)).toBeHidden();
});

test('in a small window the menu and the pack take turns', async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 360 });
  await enter(page);
  await page.keyboard.press('i');
  const kit = menu(page);
  await expect(kit.locator('.kit-main')).toBeVisible();
  const resume = kit.getByRole('button', { name: 'Resume' });
  await expect(resume).toBeHidden();
  await kit.getByRole('button', { name: 'Menu', exact: true }).click();
  await expect(resume).toBeFocused();
  await expect(kit.locator('.kit-main')).toBeHidden();
  await page.getByRole('tab', { name: 'Pack' }).click();
  await expect(kit.locator('.kit-main')).toBeVisible();
  await kit.getByRole('button', { name: 'Close' }).click();
  await expect(kit).toBeHidden();
});
