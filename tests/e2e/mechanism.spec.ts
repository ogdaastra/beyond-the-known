import { expect, test } from '@playwright/test';
import type { GameServices } from '../../src/contracts';

type DebugWindow = Window & { __BTK__?: GameServices };

test('using a basin control restores its visible position after reload', async ({ page }) => {
  test.slow();
  await page.setViewportSize({ width: 640, height: 360 });
  await page.goto('/?debug');
  await page.waitForFunction(() => Boolean((window as DebugWindow).__BTK__));
  await expect(page.locator('.save-controls')).toContainText('Autosaves');
  const marker = () =>
    page.evaluate(
      () =>
        (window as DebugWindow).__BTK__?.render.scene
          .getObjectByName('basin-mechanism')
          ?.getObjectByName('basin_control_2')?.position.y,
    );
  const dial = page.locator('.field-bearing');
  await page.keyboard.down('f');
  await expect(page.locator('.hud-notifications')).toContainText('A pulse sounds.', {
    timeout: 15000,
  });
  await expect(dial).toBeHidden();
  await page.keyboard.up('f');
  const initial = await marker();
  expect(initial).toBeDefined();
  await page.evaluate(() => {
    (window as DebugWindow).__BTK__?.bus.emit('debug:teleport-requested', {
      position: [-26, 2, -54],
    });
  });
  await page.waitForFunction(() => {
    const game = (window as DebugWindow).__BTK__;
    if (!game) return false;
    const { x, y, z } = game.render.camera.position;
    const ground = game.world.heightAt(x, z);
    return x < -25 && ground !== null && Math.abs(y - ground - 1.62) < 0.04;
  });
  // Track the actual target. Several nearby controls have the same prompt.
  await page.evaluate(() => {
    (window as DebugWindow).__BTK__?.bus.on('interaction:focus-changed', ({ target }) => {
      document.body.dataset['testFocus'] = target ?? '';
    });
  });
  await page.locator('#game-canvas').click();
  await page.waitForFunction(() => document.pointerLockElement !== null);
  await page.evaluate(async () => {
    // Chromium can deliver a lock warp after pointerlockchange. Let the
    // controller sample it before aiming from the resulting orientation.
    for (let frame = 0; frame < 3; frame++)
      await new Promise<number>((resolve) => requestAnimationFrame(resolve));
    const camera = (window as DebugWindow).__BTK__?.render.camera;
    if (!camera) throw new Error('Missing player camera');
    document.dispatchEvent(
      new MouseEvent('mousemove', {
        movementX: Math.round(camera.rotation.y / 0.002),
        movementY: Math.round((camera.rotation.x + 0.49) / 0.002),
      }),
    );
  });
  await expect(page.locator('body')).toHaveAttribute('data-test-focus', 'basin_control_2');
  await expect(page.locator('.interaction-prompt')).toHaveText('E · use');
  expect(
    await page.evaluate(
      () => (window as DebugWindow).__BTK__?.discovery.recordedDiscoveries().length,
    ),
  ).toBe(0);
  await page.keyboard.press('e');
  await expect(page.locator('.save-controls')).toContainText('Saved on this device');
  const changed = await marker();
  expect(changed).toBeDefined();
  expect(changed).not.toEqual(initial);
  await page.reload();
  await page.waitForFunction(() => Boolean((window as DebugWindow).__BTK__));
  await expect(page.locator('.save-controls')).toContainText('Local save restored', {
    timeout: 15000,
  });
  expect(await marker()).toEqual(changed);
  // Resume a partial physical state with no journal prerequisites. Check
  // completion and persistence using only the ordinary interaction input.
  await page.locator('#game-canvas').click();
  await page.waitForFunction(() => document.pointerLockElement !== null);
  await page.evaluate(async () => {
    const game = (window as DebugWindow).__BTK__;
    if (!game) throw new Error('No game');
    game.bus.on('interaction:focus-changed', ({ target }) => {
      document.body.dataset['resumeFocus'] = target ?? '';
    });
    game.bus.on('save:completed', ({ reason }) => {
      if (reason === 'checkpoint')
        document.body.dataset['actions'] = String(
          Number(document.body.dataset['actions'] ?? 0) + 1,
        );
    });
    for (let i = 0; i < 3; i++) await new Promise<number>((r) => requestAnimationFrame(r));
    const { rotation } = game.render.camera;
    document.dispatchEvent(
      new MouseEvent('mousemove', {
        movementX: Math.round((rotation.y + 0.502) / 0.002),
        movementY: Math.round((rotation.x + 0.33) / 0.002),
      }),
    );
  });
  await expect(page.locator('body')).toHaveAttribute('data-resume-focus', 'basin_control_3', {
    timeout: 15000,
  });
  // Observe the rendered confirmation from the moment of use. On software
  // WebGL the checkpoint can finish after the four-second caption expires.
  await page.locator('.hud-notifications').evaluate((hud) => {
    const observer = new MutationObserver(() => {
      if (hud.textContent?.includes('Mechanism engaged.')) {
        hud.setAttribute('data-confirmed', 'true');
        observer.disconnect();
      }
    });
    observer.observe(hud, { childList: true, subtree: true });
  });
  for (let i = 1; i <= 2; i++) {
    await page.keyboard.press('e');
    await expect(page.locator('body')).toHaveAttribute('data-actions', String(i), {
      timeout: 15000,
    });
  }
  await expect(page.locator('.hud-notifications')).toHaveAttribute('data-confirmed', 'true');
  const count = () =>
    page.evaluate(() => (window as DebugWindow).__BTK__?.discovery.recordedDiscoveries().length);
  expect(await count()).toBe(1);
  await page.reload();
  await page.waitForFunction(() => Boolean((window as DebugWindow).__BTK__));
  await expect(page.locator('.save-controls')).toContainText('Local save restored', {
    timeout: 15000,
  });
  expect(await count()).toBe(1);
  await expect(page.locator('.hud-notifications')).not.toContainText('Mechanism engaged.');
  await page.keyboard.down('f');
  expect(
    await page.evaluate(
      () =>
        (window as DebugWindow).__BTK__?.render.scene.getObjectByName('calibration-line')?.visible,
    ),
  ).toBe(true);
  await expect(dial).toBeVisible();
  await expect(dial).toContainText('·');
  await page.keyboard.up('f');
  await expect(dial).toBeHidden();
});
