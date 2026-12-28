import { expect, test } from './play';
import { enterGame } from '../enter-game';

interface BootStatus {
  ready: boolean;
  error: string | null;
  contentSet: string | null;
  frames: number;
}

// Reads the picture, so it needs one.
test.use({ picture: true });

test('the production build boots, renders frames and logs no errors', async ({ page }) => {
  await page.setViewportSize({ width: 480, height: 270 });
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('pageerror', (error) => errors.push(error.message));

  await page.goto('/');
  await enterGame(page);
  await expect(page.locator('#game-canvas')).toBeVisible();

  await page.waitForFunction(() => {
    const status = (window as unknown as { __BTK_STATUS__?: BootStatus }).__BTK_STATUS__;
    if (!status) return false;
    return status.error !== null || (status.ready && status.frames > 5);
  });

  const status = await page.evaluate(
    () => (window as unknown as { __BTK_STATUS__?: BootStatus }).__BTK_STATUS__,
  );
  expect(status?.error).toBeNull();
  expect(status?.ready).toBe(true);
  expect(status?.frames).toBeGreaterThan(5);
  await expect(page.locator('#boot-error')).toBeHidden();
  expect(errors).toEqual([]);
});

test.describe('with the real pointer', () => {
  // The other tests only pretend to hold it (tests/e2e/play.ts).
  test.use({ realPointer: true, picture: false });
  test('a click on the game holds the pointer, and pausing lets go of it', async ({ page }) => {
    await page.setViewportSize({ width: 480, height: 270 });
    await page.goto('/?debug');
    await expect(page.locator('.hud-debug')).toContainText('fps', { timeout: 60000 });
    await page.locator('#game-canvas').click();
    await page.waitForFunction(() => document.pointerLockElement?.id === 'game-canvas');
    await page.evaluate(() => {
      document.exitPointerLock();
    });
    await expect(page.getByRole('dialog', { name: 'Paused' })).toBeVisible();
  });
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
  await page.goto('/?debug', { waitUntil: 'commit' });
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
  await expect(page.locator('#loading')).toHaveCount(0, { timeout: 60000 });
  await expect(page.locator('html')).toHaveAttribute('data-loading-at-draw', 'true');
});

test('a failed entry download offers a recovery message', async ({ page }) => {
  await page.route('**/assets/index-*.js', (route) => route.abort());
  await page.goto('/');
  await expect(page.locator('#loading')).toHaveCount(0);
  await expect(page.getByRole('alert')).toContainText('reload');
});

test('without the game the title still opens, and says that it could not download', async ({
  page,
}) => {
  await page.route('**/assets/main-*.js', (route) => route.abort());
  await page.goto('/');
  await page.getByRole('button', { name: 'New game' }).click();
  await expect(page.getByRole('alert')).toContainText('could not download');
  await page.getByRole('button', { name: 'Back to the title' }).click();
  await expect(page.getByRole('button', { name: 'New game' })).toBeFocused();
});
