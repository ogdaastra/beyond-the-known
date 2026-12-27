import { expect, test, type Page } from './play';
import type { GameServices } from '../../src/contracts';
import type { LivingSea } from '../../src/wildlife';
import { drawLess, enter, face, outfit } from './field';

type Host = Window & { __BTK__?: GameServices & { livingSea?: LivingSea } };

/** What the three of them are doing. Nothing here tells them what to do. */
interface Flown {
  throttle: { rest: () => void };
}
const look = (page: Page) =>
  page.evaluate(() => {
    const game = (window as Host).__BTK__;
    const pod = game?.livingSea?.pod;
    if (!pod) throw new Error('No pod');
    const eye = game.render.camera.position;
    return {
      awake: pod.awake,
      drawn: game.render.scene.getObjectByName(pod.site)?.visible,
      each: pod.members.map(({ mood, light, rover: { position: p } }) => ({
        mood,
        light,
        far: Math.hypot(p[0] - eye.x, p[1] - eye.y, p[2] - eye.z),
      })),
    };
  });
const moods = async (page: Page) => (await look(page)).each.map(({ mood }) => mood);

test('one comes to look at somebody still, and a motor shuts all three until it stops', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.setViewportSize({ width: 480, height: 270 });
  await enter(page);
  await drawLess(page);
  expect((await look(page)).awake).toBe(false);

  // Hang there and watch.
  await face(page, [0, -17, -198], [0, -19, -206]);
  await expect.poll(async () => (await look(page)).drawn, { timeout: 60000 }).toBe(true);
  await expect
    .poll(
      async () =>
        Math.min(
          ...(await look(page)).each.map(({ mood, far }) => (mood === 'visiting' ? far : 99)),
        ),
      { timeout: 180000 },
    )
    .toBeLessThan(3.4);
  expect(Math.min(...(await look(page)).each.map(({ far }) => far))).toBeGreaterThan(1.2);

  const cell = { id: 1, vehicle: 'veh_manta', hull: 1, charge: 100, cargo: [], bays: [] };
  const lies = { position: [1, -19, -217], heading: 0, piloted: true };
  await outfit(page, { pack: [], fleet: [{ ...cell, ...lies }] });
  await expect(page.locator('.helm-prompt:not([hidden])')).toContainText('Leave the Manta', {
    timeout: 90000,
  });
  await expect.poll(async () => (await look(page)).drawn, { timeout: 90000 }).toBe(true);
  expect(await moods(page)).not.toContain('hushed');

  await page.keyboard.down('Shift');
  await page.keyboard.down('w');
  await expect
    .poll(() => moods(page), { timeout: 60000, intervals: [100] })
    .toEqual(['hushed', 'hushed', 'hushed']);
  await page.keyboard.up('w');
  await page.keyboard.up('Shift');
  // The throttle stays where it was left, and pulled back it goes on past nothing into astern. A
  // slow machine lets go of the key too late to stop there, so this puts it there itself.
  await page.evaluate(() => {
    const { vehicles } = (window as Window & { __BTK__?: { vehicles?: Flown } }).__BTK__ ?? {};
    vehicles?.throttle.rest();
  });
  const lights = async () => (await look(page)).each.map(({ light }) => light);
  await expect
    .poll(async () => Math.max(...(await lights())), { timeout: 60000, intervals: [100] })
    .toBeLessThan(0.4);
  await expect
    .poll(async () => Math.min(...(await lights())), { timeout: 180000 })
    .toBeGreaterThan(0.8);
  expect(await moods(page)).not.toContain('hushed');
  expect(errors).toEqual([]);
});
