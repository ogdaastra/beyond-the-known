import { test, expect } from '@playwright/test';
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
  const resume = menu.getByText('Resume');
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
  await page.keyboard.press('Enter');
  await expect(menu).toHaveAccessibleName('Settings');
  await expect(menu.getByLabel('Reduce motion')).toBeChecked();
  await menu.getByLabel('Field of view').press('ArrowRight');
  await menu.getByLabel('Text size').press('End');
  await expect(page.locator('#ui-root')).toHaveCSS('--text-scale', '1.5');
  await menu.getByLabel('Sound captions').uncheck();
  expect(await read()).toEqual({ ...before, fov: 71 });
  await page.keyboard.press('Escape');
  await expect(menu.getByRole('button', { name: 'Settings', exact: true })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
  await expect(pause).toBeFocused();
  expect((await read()).paused).toBe(false);
});

test('key capture cancels, changes alternate bindings and honours a rebound pause', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Pause' }).click();
  const menu = page.getByRole('dialog');
  await menu.getByRole('button', { name: 'Key bindings', exact: true }).click();
  const forward = menu.getByRole('button', { name: 'Move forward: KeyW' });
  await forward.click();
  await page.keyboard.press('Escape');
  await expect(forward).toHaveText('KeyW');
  await menu.getByRole('button', { name: 'Move forward: ArrowUp' }).click();
  await page.keyboard.press('KeyT');
  await expect(menu.getByRole('button', { name: 'Move forward: KeyT' })).toBeVisible();
  await expect(forward).toBeVisible();
  await menu.getByRole('button', { name: 'Pause: Escape' }).click();
  await page.keyboard.press('KeyP');
  await page.keyboard.press('Escape');
  await menu.getByText('Resume').click();
  await page.keyboard.press('KeyP');
  await expect(menu).toBeVisible();
  await menu.getByRole('button', { name: 'Key bindings', exact: true }).click();
  await menu.getByText('Reset bindings').click();
  await expect(menu.getByRole('button', { name: 'Move forward: ArrowUp' })).toBeVisible();
  await expect(menu.getByRole('button', { name: 'Pause: Escape' })).toBeVisible();
});

test('settings and keys use the active IndexedDB slot across reloads', async ({ page }) => {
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
  await menu.getByRole('button', { name: 'Key bindings', exact: true }).click();
  await menu.getByRole('button', { name: 'Move forward: KeyW' }).click();
  await page.keyboard.press('KeyT');
  await page.keyboard.press('Escape');
  await expect(menu.locator('.save-controls')).toBeVisible();
  // A queued read waits for the last automatic write before navigating away.
  await page.evaluate(async () => {
    await (window as Window & { __BTK__?: GameServices }).__BTK__?.persistence.list();
  });
  await page.reload();
  await expect(page.locator('.save-controls')).toContainText('Local save restored');
  await page.keyboard.press('Escape');
  await menu.getByRole('button', { name: 'Settings', exact: true }).click();
  await expect(menu.getByLabel('Field of view')).toHaveValue('71');
  await expect(menu.getByLabel('Invert vertical look')).toBeChecked();
  await page.keyboard.press('Escape');
  await menu.getByRole('button', { name: 'Key bindings', exact: true }).click();
  await expect(menu.getByRole('button', { name: 'Move forward: KeyT' })).toBeVisible();
});
