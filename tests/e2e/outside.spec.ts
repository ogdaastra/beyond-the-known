import { expect, test, type Page } from './play';
import type { Vec3 } from '../../src/contracts';
import { enter, outfit, prompt, type Host } from './field';

const helm = (page: Page) => page.locator('.helm-prompt:not([hidden])');

/**
 * Where the picture was last drawn from, in metres to the right of the pilot's eyes, above them
 * and behind them. The game itself goes on from the eyes, so the place is noted while it draws.
 */
const drawn = (page: Page) =>
  page.evaluate(async () => {
    const render = (window as Host).__BTK__?.render;
    if (!render) throw new Error('No picture');
    const { scene, camera } = render;
    let seen: number[] = [];
    scene.onBeforeRender = (_renderer, _scene, by) => {
      if (by === camera) seen = [...camera.matrixWorld.elements];
    };
    for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame);
    Reflect.deleteProperty(scene, 'onBeforeRender');
    const { x, y, z } = camera.position;
    const [dx, dy, dz] = [(seen[12] ?? x) - x, (seen[13] ?? y) - y, (seen[14] ?? z) - z];
    const { y: yaw } = camera.rotation;
    const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
    return [dx * cos - dz * sin, dy, dx * sin + dz * cos] as Vec3;
  });
const back = async (page: Page) => (await drawn(page))[2];

test('a driver sees their rover from outside, and goes on driving it from the seat', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.setViewportSize({ width: 640, height: 360 });
  await enter(page);
  const rover = { id: 1, vehicle: 'veh_strider', position: [60, 6.5, 10], heading: 0.1, hull: 1 };
  await outfit(page, { fleet: [{ ...rover, charge: 160, cargo: [], bays: [], piloted: true }] });
  await expect(helm(page)).toContainText('T outside');
  expect(await back(page)).toBeCloseTo(0, 1);

  await page.keyboard.press('t');
  await expect(helm(page)).toContainText('T inside');
  await expect.poll(() => back(page)).toBeGreaterThan(4);
  const [aside, above] = await drawn(page);
  expect(Math.abs(aside)).toBeLessThan(1.5);
  expect(above).toBeGreaterThan(0.5);

  // The wheel still answers, and so do the things beside the seat.
  await page.keyboard.press('f');
  await expect(helm(page)).toContainText('drop the course');
  await page.keyboard.press('f');

  await page.keyboard.press('t');
  await expect(helm(page)).toContainText('T outside');
  await expect.poll(() => back(page)).toBeLessThan(0.1);

  // On their feet they see with their own eyes again, and back at the wheel it is as they left it.
  await page.keyboard.press('t');
  await expect.poll(() => back(page)).toBeGreaterThan(4);
  await page.keyboard.press('e');
  await expect(helm(page)).toHaveCount(0);
  await expect.poll(() => back(page)).toBeLessThan(0.1);
  await expect(async () => {
    await page.evaluate(() =>
      document.dispatchEvent(new MouseEvent('mousemove', { movementY: 60 })),
    );
    await expect(prompt(page)).toContainText('Take the wheel', { timeout: 400 });
  }).toPass();
  await page.keyboard.press('e');
  await expect.poll(() => back(page)).toBeGreaterThan(4);
  expect(errors).toEqual([]);
});
