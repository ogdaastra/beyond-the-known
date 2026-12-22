import { expect, test, type Page } from '@playwright/test';
import type { GameServices, Vec3 } from '../../src/contracts';
import type { LivingLand } from '../../src/wildlife';
import {
  drawLess,
  enter as open,
  face,
  ground,
  noticed,
  outfit,
  pass,
  prompt,
  watchNotices,
} from './field';

type Host = Window & { __BTK__?: GameServices & { livingLand?: LivingLand } };

const DAY = 200;
const RAIN = 640;
const NIGHT = 1230;
/** Middle of the colony in the open ground north of the bay. */
const COLONY = [26, 19] as const;

/** Where everything is and what it is doing. Nothing here tells an animal what to do. */
const look = (page: Page) =>
  page.evaluate(() => {
    const game = (window as Host).__BTK__;
    const land = game?.livingLand;
    if (!land) throw new Error('No land');
    const eye = game.render.camera.position;
    const far = ([x, , z]: Vec3) => Math.hypot(x - eye.x, z - eye.z);
    const colony = land.colonies
      .flatMap(({ colony }) => (colony ? [colony] : []))
      .sort((a, b) => far(a.middle) - far(b.middle))[0];
    return {
      out: (colony?.each ?? [])
        .filter(({ out }) => out > 0.8)
        .map(({ mood, walker }) => ({
          mood,
          at: [...walker.position] as [number, number, number],
          far: far(walker.position),
        })),
      stilts: land.stilts.map(({ mood, position }) => ({
        mood,
        at: [...position] as [number, number, number],
      })),
      open: land.patches.map(({ each }) => each?.map(({ out }) => out) ?? []),
      swarms: land.swarms.map(({ light, drawn, at }) => ({ light, drawn, far: far(at) })),
      kites: land.flock?.each.map(({ mood, position }) => ({ mood, high: position[1] })) ?? [],
    };
  });

const recorded = (page: Page, id: string) =>
  page.evaluate((id) => {
    const journal = (window as Host).__BTK__?.discovery;
    return journal?.isRecorded(id as Parameters<typeof journal.isRecorded>[0]);
  }, id);

const enter = async (page: Page) => {
  await open(page);
  await drawLess(page);
  await watchNotices(page);
};

test.beforeEach(async ({ page }) => {
  test.setTimeout(720000);
  await page.setViewportSize({ width: 640, height: 360 });
});

test('a colony runs from haste, and comes to look at somebody who sits still', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await enter(page);
  await outfit(page, { pack: [] }, DAY);
  const [x, z] = COLONY;
  const stand: Vec3 = [x + 9.5, (await ground(page, x + 9.5, z)) + 0.1, z];
  await face(page, stand, [x, (await ground(page, x, z)) + 0.3, z]);
  const one = async (mood: string) => (await look(page)).out.find((each) => each.mood === mood);
  await expect
    .poll(async () => (await look(page)).out.length, { timeout: 180000 })
    .toBeGreaterThan(4);
  await expect.poll(() => one('asking'), { timeout: 180000 }).toBeTruthy();
  await noticed(page, 'A small rising note', 120000);

  // It holds still a little way off for as long as nobody moves.
  await expect(async () => {
    const bold = await one('asking');
    if (!bold) throw new Error('Nobody came');
    await page.evaluate(([x, y, z]) => {
      const camera = (window as Host).__BTK__?.render.camera;
      if (!camera) throw new Error('No camera');
      const { position: p, rotation: r } = camera;
      document.dispatchEvent(
        new MouseEvent('mousemove', {
          movementX: Math.round((r.y - Math.atan2(p.x - x, p.z - z)) / 0.002),
          movementY: Math.round((r.x - Math.atan2(y - p.y, Math.hypot(x - p.x, z - p.z))) / 0.002),
        }),
      );
    }, bold.at);
    await expect(prompt(page)).toContainText('scan', { timeout: 2000 });
  }).toPass({ timeout: 120000 });
  await page.keyboard.down('q');
  await expect.poll(() => recorded(page, 'basin_quick_colony'), { timeout: 90000 }).toBe(true);
  await page.keyboard.up('q');

  await face(page, stand, [x, stand[1] + 1, z]);
  await expect
    .poll(async () => (await look(page)).out.length, { timeout: 180000 })
    .toBeGreaterThan(3);
  await page.keyboard.down('Shift');
  await page.keyboard.down('w');
  await noticed(page, 'Small feet run for cover', 60000);
  await page.keyboard.up('w');
  await page.keyboard.up('Shift');
  await expect.poll(async () => (await look(page)).out.length, { timeout: 60000 }).toBeLessThan(3);
  expect(errors).toEqual([]);
});

test('rain opens what lies shut on the rock, and clears the sky', async ({ page }) => {
  await enter(page);
  await outfit(page, { pack: [] }, DAY);
  const stand: Vec3 = [7, (await ground(page, 7, 21)) + 0.1, 21];
  await face(page, stand, [3, (await ground(page, 3, 19)) + 0.1, 19]);
  await expect
    .poll(async () => (await look(page)).open[1]?.length, { timeout: 60000 })
    .toBeTruthy();
  let now = await look(page);
  expect(Math.max(...(now.open[1] ?? []))).toBe(0);
  expect(now.kites.every(({ mood }) => mood !== 'roosting')).toBe(true);
  expect(now.stilts.every(({ mood, at }) => mood === 'asleep' && at[1] < 0)).toBe(true);

  await outfit(page, { pack: [] }, RAIN);
  await face(page, stand, [3, (await ground(page, 3, 19)) + 0.1, 19]);
  await expect
    .poll(async () => Math.max(...((await look(page)).open[1] ?? [0])), { timeout: 240000 })
    .toBeGreaterThan(0.7);
  await noticed(page, 'A stone has opened', 120000);
  now = await look(page);
  expect(now.out).toEqual([]);
  expect(now.kites.every(({ mood }) => mood === 'roosting')).toBe(true);
});

test('after dark there are walkers on the shore, and lights that come to a lamp', async ({
  page,
}) => {
  await enter(page);
  await outfit(page, { pack: [], worn: { belt: 'itm_field_lamp' } }, NIGHT);
  const stand: Vec3 = [-14, (await ground(page, -14, 21)) + 0.1, 21];
  await face(page, stand, [-19, (await ground(page, -19, 15)) + 1, 15]);
  const near = async () => (await look(page)).swarms.sort((a, b) => a.far - b.far)[0];
  await expect.poll(async () => (await near())?.light, { timeout: 120000 }).toBeGreaterThan(0.7);
  expect((await near())?.drawn).toBe(false);
  const { stilts, kites } = await look(page);
  expect(stilts.length).toBe(3);
  expect(stilts.every(({ mood }) => mood !== 'asleep')).toBe(true);
  expect(kites.every(({ mood }) => mood === 'roosting')).toBe(true);
  await pass(page, 6);
  const later = (await look(page)).stilts;
  const moved = later.map(({ at }, i) => {
    const was = stilts[i]?.at ?? at;
    return Math.hypot(at[0] - was[0], at[2] - was[2]);
  });
  expect(Math.max(...moved)).toBeGreaterThan(0.5);

  await page.keyboard.press('l');
  await expect.poll(async () => (await near())?.drawn, { timeout: 60000 }).toBe(true);
  await expect.poll(async () => (await near())?.far, { timeout: 180000 }).toBeLessThan(4.5);
  await page.keyboard.press('l');
  await expect.poll(async () => (await near())?.drawn, { timeout: 60000 }).toBe(false);
});
