import { expect, test } from './play';
import { observeStroke } from './hand-motion';
import type { GameServices } from '../../src/contracts';

type Host = Window & { __BTK__?: GameServices };

test('dive, hover in open water and swim back up in the default basin', async ({ page }) => {
  await page.setViewportSize({ width: 480, height: 270 });
  await page.goto('/?debug');
  await page.waitForFunction(() => !!(window as Host).__BTK__);
  await page.evaluate(() =>
    (window as Host).__BTK__?.bus.emit('debug:teleport-requested', { position: [-46, -1.4, -14] }),
  );
  await page.waitForFunction(() => (window as Host).__BTK__?.render.camera.position.x === -46);
  await observeStroke(page, 'diving');
  await page.keyboard.down('c');
  await page.waitForFunction(
    () => ((window as Host).__BTK__?.render.camera.position.y ?? 0) < -1.5,
  );
  await page.keyboard.up('c');
  const drift = await page.evaluate(async () => {
    const game = (window as Host).__BTK__;
    if (!game) throw new Error('Missing game');
    const {
      clock,
      render: { camera },
      world,
    } = game;
    const start = clock.elapsed;
    const frame = () => new Promise<number>((resolve) => requestAnimationFrame(resolve));
    // They glide to a stop.
    while (clock.elapsed - start < 1.2) await frame();
    const { x, y, z } = camera.position;
    const floor = world.heightAt(x, z);
    if (floor === null || y - floor < 2) throw new Error('Expected open water below player');
    let max = 0;
    while (clock.elapsed - start < 3) {
      await frame();
      max = Math.max(max, Math.abs(camera.position.y - y));
    }
    return max;
  });
  // The head floats a little on the swell. The body stays where it is, which is checked below.
  expect(drift).toBeLessThan(0.05);
  await page.keyboard.down('Space');
  await page.waitForFunction(() => ((window as Host).__BTK__?.render.camera.position.y ?? 0) > 0.1);
  await page.keyboard.up('Space');
  await expect(page.locator('body')).toHaveAttribute('data-stroke', 'seen');
});

test('hovering in open water holds its depth', async ({ page }) => {
  await page.setViewportSize({ width: 480, height: 270 });
  // With the sway of the head left out, the eye is exactly where the body is.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/?debug');
  await page.waitForFunction(() => !!(window as Host).__BTK__);
  await page.evaluate(() =>
    (window as Host).__BTK__?.bus.emit('debug:teleport-requested', { position: [-46, -1.4, -14] }),
  );
  await page.waitForFunction(() => (window as Host).__BTK__?.render.camera.position.x === -46);
  await page.keyboard.down('c');
  await page.waitForFunction(
    () => ((window as Host).__BTK__?.render.camera.position.y ?? 0) < -1.5,
  );
  await page.keyboard.up('c');
  const drift = await page.evaluate(async () => {
    const game = (window as Host).__BTK__;
    if (!game) throw new Error('Missing game');
    const {
      clock,
      render: { camera },
      world,
    } = game;
    const start = clock.elapsed;
    const frame = () => new Promise<number>((resolve) => requestAnimationFrame(resolve));
    // They glide to a stop.
    while (clock.elapsed - start < 1.2) await frame();
    const { x, y, z } = camera.position;
    const floor = world.heightAt(x, z);
    if (floor === null || y - floor < 2) throw new Error('Expected open water below player');
    let max = 0;
    while (clock.elapsed - start < 3) {
      await frame();
      max = Math.max(max, Math.abs(camera.position.y - y));
    }
    return max;
  });
  expect(drift).toBeLessThan(0.01);
});

test('streamlined descent covers four metres in a second then brakes', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 180 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/?debug');
  await page.waitForFunction(() => !!(window as Host).__BTK__);
  await page.evaluate(() =>
    (window as Host).__BTK__?.bus.emit('debug:teleport-requested', { position: [0, -6, -224] }),
  );
  await page.waitForFunction(
    () => ((window as Host).__BTK__?.render.camera.position.z ?? 0) < -223,
  );
  await page.keyboard.down('Shift');
  await page.keyboard.down('c');
  const speed = await page.evaluate(async () => {
    const game = (window as Host).__BTK__;
    if (!game) throw new Error('Missing player');
    const {
      clock,
      render: { camera },
    } = game;
    const frame = () => new Promise<number>((r) => requestAnimationFrame(r));
    while (camera.position.y > -5) await frame();
    const start = clock.elapsed;
    const y = camera.position.y;
    while (clock.elapsed - start < 1) await frame();
    return (y - camera.position.y) / (clock.elapsed - start);
  });
  await page.keyboard.up('c');
  await page.keyboard.up('Shift');
  expect(speed).toBeGreaterThan(3.7);
  const drift = await page.evaluate(async () => {
    const game = (window as Host).__BTK__;
    if (!game) throw new Error('Missing player');
    const {
      clock,
      render: { camera },
    } = game;
    const start = clock.elapsed;
    const frame = () => new Promise<number>((r) => requestAnimationFrame(r));
    while (clock.elapsed - start < 1.4) await frame();
    const y = camera.position.y;
    while (clock.elapsed - start < 1.9) await frame();
    return camera.position.y - y;
  });
  expect(Math.abs(drift)).toBeLessThan(0.01);
});
