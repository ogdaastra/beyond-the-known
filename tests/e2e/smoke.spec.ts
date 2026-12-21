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

test('loading is visible before the bundle and clears after the first draw', async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 360 });
  let release = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route('**/assets/index-*.js', async (route) => {
    await gate;
    await route.continue();
  });
  await page.goto('/', { waitUntil: 'commit' });
  const progress = page.getByRole('progressbar', { name: 'Loading progress' });
  try {
    await expect(progress).toBeVisible();
    await expect(progress).toHaveAttribute('value', '1');
    await page.evaluate(() => {
      const gl = WebGL2RenderingContext.prototype;
      const draw: unknown = Object.getOwnPropertyDescriptor(gl, 'drawElements')?.value;
      if (typeof draw !== 'function') throw new Error('Missing draw call');
      gl.drawElements = function (...args) {
        Object.defineProperty(gl, 'drawElements', { value: draw });
        document.documentElement.dataset['loadingAtDraw'] = String(
          !!document.getElementById('loading'),
        );
        Reflect.apply(draw, this, args);
      };
    });
  } finally {
    release();
  }
  await expect(page.locator('#loading')).toHaveCount(0, { timeout: 20000 });
  await expect(page.locator('html')).toHaveAttribute('data-loading-at-draw', 'true');
  await expect(page.getByRole('button', { name: 'New game' })).toBeFocused();
});

test('a failed entry download offers a recovery message', async ({ page }) => {
  await page.route('**/assets/index-*.js', (route) => route.abort());
  await page.goto('/');
  await expect(page.locator('#loading')).toHaveCount(0);
  await expect(page.getByRole('alert')).toContainText('reload');
});
