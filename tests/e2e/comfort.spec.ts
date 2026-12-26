import { enterGame } from '../enter-game';
import { expect, test } from './play';
import type { Host } from './field';

test('it can be set up before it starts, and played with keys alone or one press at a time', async ({
  page,
}) => {
  await page.setViewportSize({ width: 640, height: 360 });
  await page.goto('/?debug&title');
  // On the title there is no pointer, no journey and no menu to go back to.
  const button = page.getByRole('button', { name: 'Settings', exact: true });
  await button.focus();
  await page.keyboard.press('Enter');
  const settings = page.getByRole('dialog', { name: 'Settings' });
  await expect(settings).toBeVisible();
  await expect(settings.getByRole('button', { name: 'Resume' })).toBeHidden();
  await settings.getByLabel('Text size').press('End');
  for (const name of ['Reduce motion', 'Captions for sounds', 'Press once to crouch'])
    await settings.getByLabel(name).check();
  await page.keyboard.press('Escape');
  await expect(settings).toBeHidden();
  await expect(button).toBeFocused();
  // The view behind the title stands still again, and stays there.
  await expect(page.locator('.title-landscape')).toBeVisible();
  await expect(page.locator('.title-film[data-shown]')).toHaveCount(0);

  await enterGame(page);
  await expect(page.locator('#ui-root')).toHaveCSS('--text-scale', '1.5');
  await expect(page.locator('#ui-root')).toHaveAttribute('data-motion', 'reduced');
  const eyes = () =>
    page.evaluate(() => {
      const game = (window as Host).__BTK__;
      if (!game) throw new Error('No game');
      const { position, rotation } = game.render.camera;
      return { height: position.y, yaw: rotation.y, pitch: rotation.x };
    });
  const before = await eyes();
  await page.keyboard.down('Numpad4');
  await expect.poll(async () => (await eyes()).yaw).toBeGreaterThan(before.yaw + 0.2);
  await page.keyboard.up('Numpad4');
  await page.keyboard.down('Numpad2');
  await expect.poll(async () => (await eyes()).pitch).toBeLessThan(before.pitch - 0.1);
  await page.keyboard.up('Numpad2');

  await page.keyboard.press('Escape');
  const menu = page.getByRole('dialog');
  await menu.getByRole('button', { name: 'Settings', exact: true }).click();
  await expect(menu.getByLabel('Captions for sounds')).toBeChecked();
  await page.keyboard.press('Escape');
  await menu.getByRole('button', { name: 'Keybinds', exact: true }).click();
  // A key can move to the mouse. The box that waits for it is not pressed again by that.
  await menu.getByRole('button', { name: 'Crouch: ' }).first().click();
  await page.mouse.click(300, 200, { button: 'right' });
  const crouch = menu.getByRole('button', { name: 'Crouch: Mouse2' });
  await expect(crouch).toHaveText('Right click');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
  // Whoever pauses with a key can jump after it, and does not pause again.
  await page.keyboard.press('Space');
  await expect(menu).toBeHidden();

  await page.locator('#game-canvas').click();
  await page.waitForFunction(() => document.pointerLockElement !== null);
  await page.waitForTimeout(500);
  const tall = (await eyes()).height;
  await page.mouse.click(300, 200, { button: 'right' });
  await expect.poll(async () => (await eyes()).height).toBeLessThan(tall - 0.3);
  await page.waitForTimeout(300);
  expect((await eyes()).height).toBeLessThan(tall - 0.3);
});
