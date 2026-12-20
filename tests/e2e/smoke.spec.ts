import { expect, test } from '@playwright/test';

interface BootStatus {
  ready: boolean;
  error: string | null;
  contentSet: string | null;
  frames: number;
}

test('the production build boots, renders frames and logs no errors', async ({ page }) => {
  // Software WebGL can take over 30 seconds to render 31 desktop frames.
  test.slow();
  // Match the other software WebGL checks. At desktop size even main can
  // take over 30 seconds to draw 31 frames in SwiftShader.
  await page.setViewportSize({ width: 480, height: 270 });
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('pageerror', (error) => errors.push(error.message));

  await page.goto('/');
  await expect(page.locator('#game-canvas')).toBeVisible();

  await page.waitForFunction(() => {
    const status = (window as unknown as { __BTK_STATUS__?: BootStatus }).__BTK_STATUS__;
    if (!status) return false;
    return status.error !== null || (status.ready && status.frames > 30);
  });

  const status = await page.evaluate(
    () => (window as unknown as { __BTK_STATUS__?: BootStatus }).__BTK_STATUS__,
  );
  expect(status?.error).toBeNull();
  expect(status?.ready).toBe(true);
  expect(status?.frames).toBeGreaterThan(30);
  await expect(page.locator('#boot-error')).toBeHidden();
  expect(errors).toEqual([]);
});

test('debug readout appears with ?debug', async ({ page }) => {
  await page.goto('/?debug');
  await expect(page.locator('.hud-debug')).toContainText('fps', { timeout: 30_000 });
});
