import { enableOverlay, enterGame } from '../enter-game';
import { expect, test } from './play';

test('opt-in control hints follow settings, bindings and keyboard dismissal', async ({ page }) => {
  await page.setViewportSize({ width: 960, height: 600 });
  // Somewhere that the page may not take the pointer, so there is one to press the cross with.
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.requestPointerLock = () => Promise.reject(new Error('Refused'));
  });
  await page.goto('/');
  await enterGame(page);
  const hints = page.getByRole('complementary', { name: 'Control hints' });
  const dismiss = page.getByRole('button', { name: 'Dismiss control hints' });
  const save = page.locator('.save-controls');
  await expect(save).toContainText('Autosaves', { timeout: 60000 });
  await expect(hints).toBeHidden();
  await enableOverlay(page, 'Control hints');
  await expect(hints.getByRole('listitem')).toHaveText([
    'W A S D Move',
    'Q Hold to scan',
    'F Hold to listen',
    'Ctrl / C Dive',
    'Space Climb or rise',
    'Z Bracelet',
  ]);
  await expect(hints).toContainText('Click the view to look around');
  await expect(hints).toContainText('E to interact');
  await expect(hints).toContainText('V for pack, materials and findings');
  await expect(hints.locator('.control-guide')).toBeVisible();
  await page.setViewportSize({ width: 640, height: 360 });
  await expect(hints.locator('.control-guide')).toBeHidden();
  await dismiss.press('Enter');
  await expect(hints).toBeHidden();
  await expect(save).toContainText('Saved on this device');
  await page.reload();
  await enterGame(page, true);
  await expect(save).toContainText('Local save restored', { timeout: 60000 });
  await expect(hints).toBeHidden();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  const option = page.getByRole('checkbox', { name: 'Control hints' });
  await expect(option).not.toBeChecked();
  await option.check();
  await expect(page.getByRole('heading', { name: 'Audio', exact: true })).toBeAttached();
  await page.getByLabel('Text size').press('End');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Keybinds', exact: true }).click();
  await page.getByRole('button', { name: 'Scan: KeyQ' }).click();
  await page.keyboard.press('KeyU');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await expect(hints).toContainText('U Hold to scan');
  await expect(dismiss).toBeInViewport();
  const bounds = await hints.boundingBox();
  const corner = await save.boundingBox();
  if (!bounds || !corner) throw new Error('Missing controls');
  expect(bounds.x + bounds.width).toBeLessThan(corner.x);
  expect(bounds.y + bounds.height).toBeLessThan(180);

  // They are asked for, so they stay while somebody looks about. Then nothing can press the cross.
  await page.evaluate(() => {
    Reflect.deleteProperty(HTMLCanvasElement.prototype, 'requestPointerLock');
  });
  await page.locator('#game-canvas').click();
  await page.waitForFunction(() => !!document.pointerLockElement);
  await expect(hints).toBeVisible();
  await expect(dismiss).toBeHidden();
});
