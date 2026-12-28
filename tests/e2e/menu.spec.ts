import { enterGame } from '../enter-game';
import { test, expect } from './play';
import type { GameServices } from '../../src/contracts';

test('pause stops simulation, manages focus and applies accessible settings', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/?debug');
  await page.waitForFunction(() =>
    Boolean((window as Window & { __BTK__?: GameServices }).__BTK__),
  );
  const pause = page.getByRole('button', { name: 'Pause', exact: true });
  await expect(pause).toBeVisible();
  await page.keyboard.press('Escape');
  const menu = page.getByRole('dialog');
  await expect(menu.locator('.pause-context')).toContainText('Click the view');
  await expect(menu.locator('.pause-context')).toContainText(/Build \d+\.\d+\.\d+\+/);
  const resume = menu.getByRole('button', { name: 'Resume' });
  await expect(resume).toBeFocused();
  const read = () =>
    page.evaluate(() => {
      const game = (window as Window & { __BTK__?: GameServices }).__BTK__;
      return {
        time: game?.clock.elapsed,
        paused: game?.clock.paused,
        fov: game?.render.camera.fov,
      };
    });
  const before = await read();
  expect(before.paused).toBe(true);
  await page.keyboard.press('Tab');
  await expect(menu.getByRole('button', { name: 'Settings', exact: true })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(menu).toHaveAccessibleName('Settings');
  // They asked for less motion, so the menu is simply there, and so is its page.
  // What only follows how far somebody has scrolled is not motion of its own.
  expect(
    await page.evaluate(
      () => document.getAnimations().filter((a) => a.timeline instanceof DocumentTimeline).length,
    ),
  ).toBe(0);
  await expect(menu.getByLabel('Reduce motion')).toBeChecked();
  await menu.getByLabel('Field of view').press('ArrowRight');
  await menu.getByLabel('Text size').press('End');
  await expect(page.locator('#ui-root')).toHaveCSS('--text-scale', '1.5');
  await menu.getByLabel('Notices and story text during play').uncheck();
  expect(await read()).toEqual({ ...before, fov: 71 });
  await page.keyboard.press('Escape');
  await expect(menu.getByRole('button', { name: 'Settings', exact: true })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
  // They came by a key. On the button, the one that jumps would pause again.
  await expect(pause).not.toBeFocused();
  expect((await read()).paused).toBe(false);
  await page.keyboard.press('i');
  await expect(page.locator('.kit-menu[open]')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.kit-menu[open]')).toBeHidden();
  // Nothing holds them here, but somebody who says that they are stuck is moved all the same.
  const feet = () =>
    page.evaluate(() => {
      const { x, z } = (window as Window & { __BTK__?: GameServices }).__BTK__?.render.camera
        .position ?? { x: 0, z: 0 };
      return [x, z] as const;
    });
  const [x, z] = await feet();
  await page.keyboard.press('Escape');
  await menu.getByRole('button', { name: 'Unstuck' }).click();
  await expect(menu).toBeHidden();
  await expect
    .poll(async () => {
      const [nx, nz] = await feet();
      return Math.hypot(nx - x, nz - z);
    })
    .toBeGreaterThan(4);
});

test('key capture cancels, changes alternate bindings and honours a rebound pause', async ({
  page,
}) => {
  await page.setViewportSize({ width: 640, height: 360 });
  await page.goto('/');
  await enterGame(page);
  // The debug menu, without a debug boot: no teleport, and the game goes on behind it.
  const tools = page.getByRole('dialog', { name: 'Engine tools' });
  const locked = () => page.evaluate(() => !!document.pointerLockElement);
  await page.locator('#game-canvas').click();
  await expect.poll(locked).toBe(true);
  await page.keyboard.press('Backquote');
  await expect(tools).toBeVisible();
  await expect.poll(locked).toBe(false);
  await expect(page.locator('.pause-menu')).toBeHidden();
  await expect(tools.getByRole('button', { name: 'Teleport' })).toHaveCount(0);
  await tools.getByRole('button', { name: 'Toggle stats' }).click();
  await expect(page.locator('.hud-debug')).toBeVisible();
  await page.keyboard.press('F3');
  await page.keyboard.press('Backquote');
  await expect(tools).toBeHidden();
  await expect.poll(locked).toBe(true);
  await page.keyboard.press('Escape');
  const menu = page.getByRole('dialog');
  await menu.getByRole('button', { name: 'Keybinds', exact: true }).click();
  const forward = menu.getByRole('button', { name: 'Move forward: KeyW' });
  await forward.click();
  await page.keyboard.press('Escape');
  await expect(forward).toHaveText('W');
  await expect(forward).toHaveAttribute('title', 'KeyW');
  await menu.getByRole('button', { name: 'Move forward: ArrowUp' }).click();
  await page.keyboard.press('KeyU');
  await expect(menu.getByRole('button', { name: 'Move forward: KeyU' })).toBeVisible();
  await expect(forward).toBeVisible();
  await menu.getByRole('button', { name: 'Pause: Escape' }).click();
  await page.keyboard.press('KeyO');
  await page.keyboard.press('Escape');
  await menu.getByText('Resume').click();
  await page.keyboard.press('KeyO');
  await expect(menu).toBeVisible();
  await menu.getByRole('button', { name: 'Keybinds', exact: true }).click();
  await menu.getByText('Reset keybinds').click();
  await expect(menu.getByRole('button', { name: 'Move forward: ArrowUp' })).toBeVisible();
  await expect(menu.getByRole('button', { name: 'Pause: Escape' })).toBeVisible();
});

test('settings and keys use the active IndexedDB slot across reloads', async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 360 });
  await page.goto('/?debug');
  await page.waitForFunction(() =>
    Boolean((window as Window & { __BTK__?: GameServices }).__BTK__),
  );
  await page.keyboard.press('Escape');
  const menu = page.getByRole('dialog');
  await menu.getByRole('button', { name: 'Settings', exact: true }).click();
  await menu.getByLabel('Field of view').press('ArrowRight');
  await menu.getByLabel('Invert vertical look').check();
  await page.keyboard.press('Escape');
  await menu.getByRole('button', { name: 'Keybinds', exact: true }).click();
  await menu.getByRole('button', { name: 'Move forward: KeyW' }).click();
  await page.keyboard.press('KeyU');
  await page.keyboard.press('Escape');
  // A queued read waits for the last automatic write before navigating away.
  await page.evaluate(async () => {
    await (window as Window & { __BTK__?: GameServices }).__BTK__?.persistence.list();
  });
  await page.reload();
  // Restoring a streamed pose can outlast the default DOM assertion timeout.
  await page.waitForFunction(() =>
    Boolean((window as Window & { __BTK__?: GameServices }).__BTK__),
  );
  await expect(page.locator('.save-controls')).toContainText('Local save restored');
  await page.keyboard.press('Escape');
  await menu.getByRole('button', { name: 'Settings', exact: true }).click();
  await expect(menu.getByLabel('Field of view')).toHaveValue('71');
  await expect(menu.getByLabel('Invert vertical look')).toBeChecked();
  await page.keyboard.press('Escape');
  await menu.getByRole('button', { name: 'Keybinds', exact: true }).click();
  await expect(menu.getByRole('button', { name: 'Move forward: KeyU' })).toBeVisible();
});

test('mouse look clears the corners but keeps captions and pause controls accessible', async ({
  page,
}) => {
  await page.setViewportSize({ width: 640, height: 360 });
  await page.goto('/');
  await enterGame(page);
  await expect(page.locator('.control-hints')).toBeHidden();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await expect(page.getByLabel('Notices and story text during play')).not.toBeChecked();
  await expect(page.getByRole('checkbox', { name: 'Control hints' })).not.toBeChecked();
  await expect(page.getByLabel('Captions for sounds')).not.toBeChecked();
  await page.getByLabel('Captions for sounds').check();
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  const pause = page.locator('.pause-open');
  const saves = page.locator('.save-controls summary');
  // The mouse looks about from the start, with no click on the view.
  await page.waitForFunction(() => document.pointerLockElement !== null);
  await expect(pause).toBeHidden();
  await expect(saves).toBeHidden();
  await page.keyboard.press('t');
  await expect(page.locator('.hud-notifications')).toContainText('You whistle');
  await page.evaluate(() => {
    document.exitPointerLock();
  });
  const menu = page.getByRole('dialog', { name: 'Paused' });
  await expect(menu.getByRole('button', { name: 'Resume' })).toBeFocused();
  await expect(menu.locator('.pause-context')).not.toContainText('Click the view');
  const whole = () => page.evaluate(() => !!document.fullscreenElement);
  await menu.getByRole('button', { name: 'Full screen' }).click();
  await expect.poll(whole).toBe(true);
  await menu.getByRole('button', { name: 'Leave full screen' }).click();
  await expect.poll(whole).toBe(false);
  // From the pause menu they are a page of it.
  await menu.getByRole('button', { name: 'Saves', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Saves' }).getByText('Save now')).toBeVisible();
});

test('a failed checkpoint keeps a visible warning during mouse look', async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 360 });
  await page.goto('/?debug');
  await expect(page.locator('.save-controls')).toContainText('Autosaves');
  await page.locator('#game-canvas').click();
  await expect(page.locator('.pause-open')).toBeHidden();
  await page.evaluate(() => {
    const game = (window as Window & { __BTK__?: GameServices }).__BTK__;
    if (!game) throw new Error('Missing game');
    game.persistence.save = () => Promise.reject(new Error('Storage unavailable'));
    game.bus.emit('save:requested', { reason: 'checkpoint' });
  });
  await expect(page.locator('.save-controls summary')).toHaveText('Saves · Attention');
  await expect(page.locator('.save-controls summary')).toBeVisible();
  await expect(page.locator('.pause-open')).toBeHidden();
});

test('graphics presets explain and resize the scene, then persist on Continue', async ({
  page,
}) => {
  await page.setViewportSize({ width: 800, height: 500 });
  await page.goto('/');
  await enterGame(page);
  const settings = async () => {
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
  };
  await settings();
  const preset = page.getByLabel('Graphics preset');
  const canvas = page.locator('#game-canvas');
  await expect(preset).toHaveValue('medium');
  await preset.selectOption('high');
  await expect(preset).toHaveAccessibleDescription(/100%.*3,?000 m/);
  await preset.selectOption('low');
  await expect(preset).toHaveAccessibleDescription(/75%.*600 m/);
  await expect(canvas).toHaveAttribute('width', '600');
  await expect(page.locator('.save-controls')).toContainText('Saved on this device');
  await page.reload();
  await enterGame(page, true);
  await settings();
  await expect(preset).toHaveValue('low');
  await expect(canvas).toHaveAttribute('width', '600');
  // It asks first, and whoever thinks better of it has lost nothing.
  await page.getByRole('button', { name: 'Reset settings' }).click();
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(preset).toHaveValue('low');
  await page.getByRole('button', { name: 'Reset settings' }).click();
  await page.getByRole('button', { name: 'Reset them all' }).click();
  await expect(preset).toHaveValue('medium');
  await expect(canvas).toHaveAttribute('width', '800');
});
