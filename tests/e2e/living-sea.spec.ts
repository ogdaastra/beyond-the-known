import { expect, test, type Page } from './play';
import type { GameServices, Vec3 } from '../../src/contracts';
import type { LivingSea } from '../../src/wildlife';
import {
  drawLess,
  enter as open,
  face,
  grounds,
  noticed,
  outfit,
  pass,
  prompt,
  watchNotices,
} from './field';

type Host = Window & { __BTK__?: GameServices & { livingSea?: LivingSea } };

const enter = async (page: Page) => {
  await open(page);
  await drawLess(page);
};

const DAY = 200;
/** The day after, when the first shoal has nowhere to go for some minutes. */
const HOME = 1880;
const NIGHT = 1230;

/** Where everything is and what it is doing. Nothing here tells an animal what to do. */
const look = (page: Page) =>
  page.evaluate(() => {
    const game = (window as Host).__BTK__;
    const sea = game?.livingSea;
    if (!sea) throw new Error('No sea');
    const eye = game.render.camera.position;
    const far = ([x, y, z]: Vec3) => Math.hypot(x - eye.x, y - eye.y, z - eye.z);
    const bed = sea.beds[1]?.each ?? [];
    const shoal = sea.shoals[0];
    const warden = sea.wardens[0];
    const giant = sea.giants[0];
    return {
      shoal: shoal && { middle: [...shoal.middle], fear: shoal.fear },
      drawn: sea.wicks
        .filter(({ mood }) => mood === 'drawn')
        .map(({ rover }) => far(rover.position)),
      open: bed.reduce((sum, { out }) => sum + out, 0) / Math.max(1, bed.length),
      warden: warden && { mood: warden.mood, far: far(warden.rover.position) },
      giant: giant && {
        far: giant.far,
        seen: game.render.scene.getObjectByName('sea-colossus')?.visible,
      },
      condition: game.survival?.condition ?? NaN,
    };
  });

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 360 });
});

test('a shoal lives on its own, parts for a swimmer, and can be scanned', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await enter(page);
  await outfit(page, { pack: [] }, HOME);
  await face(page, [6, -3, -20], [6, -2.5, -30]);
  await expect.poll(async () => (await look(page)).shoal?.fear).toBeLessThan(0.1);
  const before = (await look(page)).shoal?.middle ?? [];
  await pass(page, 8);
  const [x = 0, y = 0, z = 0] = (await look(page)).shoal?.middle ?? [];
  expect(Math.hypot(x - (before[0] ?? 0), z - (before[2] ?? 0))).toBeGreaterThan(1);

  await face(page, [x, y - 0.5, z + 5.5], [x, y, z]);
  await expect(prompt(page)).toContainText('Scan', { timeout: 60000 });
  await page.keyboard.down('q');
  await expect
    .poll(
      () =>
        page.evaluate(() => {
          const journal = (window as Host).__BTK__?.discovery;
          return journal?.isRecorded(
            'basin_turning_shoal' as Parameters<typeof journal.isRecorded>[0],
          );
        }),
      { timeout: 90000 },
    )
    .toBe(true);
  await page.keyboard.up('q');

  // Right into the middle of it. It swims on during each approach, so follow it.
  await expect(async () => {
    const [mx = 0, my = 0, mz = 0] = (await look(page)).shoal?.middle ?? [];
    await face(page, [mx, my - 1, mz], [mx, my, mz - 5]);
    expect((await look(page)).shoal?.fear).toBeGreaterThan(0.25);
  }).toPass({ timeout: 120000 });
  expect(errors).toEqual([]);
});

test('a lamp at night gathers one animal and shuts another', async ({ page }) => {
  await enter(page);
  await watchNotices(page);
  await outfit(page, { pack: [], worn: { belt: 'itm_field_lamp' } }, NIGHT);
  const [bx, by, bz] = await grounds(page, 'basin_furling_fan', 1);
  await face(page, [bx + 5, by + 2, bz], [bx, by, bz]);
  await expect.poll(async () => (await look(page)).open, { timeout: 180000 }).toBeGreaterThan(0.8);
  expect((await look(page)).drawn).toEqual([]);
  await page.keyboard.press('l');
  await expect.poll(async () => (await look(page)).open, { timeout: 90000 }).toBeLessThan(0.75);
  await expect
    .poll(async () => Math.min(...(await look(page)).drawn), { timeout: 240000 })
    .toBeLessThan(7);
  await noticed(page, 'A soft trill');

  await page.keyboard.press('l');
  await expect.poll(async () => (await look(page)).drawn.length, { timeout: 90000 }).toBe(0);
});

test('headlights gather them round a vehicle, and its motor sends them off', async ({ page }) => {
  await enter(page);
  await watchNotices(page);
  const cell = { id: 1, vehicle: 'veh_manta', hull: 1, charge: 100, cargo: [], bays: [] };
  const lies = { position: [-38, -7, -70], heading: 0.6, piloted: true };
  await outfit(page, { pack: [], fleet: [{ ...cell, ...lies }] }, NIGHT);
  await expect(page.locator('.helm-prompt:not([hidden])')).toContainText('Leave the Mantis', {
    timeout: 90000,
  });
  // It launches with its lights on.
  await expect
    .poll(async () => Math.min(...(await look(page)).drawn), { timeout: 240000 })
    .toBeLessThan(9);
  await page.keyboard.press('l');
  await expect.poll(async () => (await look(page)).drawn.length, { timeout: 90000 }).toBe(0);
  await page.keyboard.press('l');
  await expect
    .poll(async () => (await look(page)).drawn.length, { timeout: 180000 })
    .toBeGreaterThan(0);

  const startled = () =>
    page.evaluate(
      () => (window as Host).__BTK__?.livingSea?.wicks.filter((w) => w.mood === 'startled').length,
    );
  expect(await startled()).toBe(0);
  await page.keyboard.down('Shift');
  await page.keyboard.down('w');
  await expect.poll(startled, { timeout: 60000, intervals: [100] }).toBeGreaterThan(0);
  await page.keyboard.up('w');
  await page.keyboard.up('Shift');
});

test('an animal warns before it charges, and lets you leave', async ({ page }) => {
  await enter(page);
  await watchNotices(page);
  await outfit(page, { pack: [] }, DAY);
  const [x, y, z] = await grounds(page, 'basin_warden');
  const home: Vec3 = [x, y, z];
  const inside: Vec3 = [x + 1, y + 1.6, z + 5.2];
  const mood = async () => (await look(page)).warden?.mood;
  await face(page, inside, home);
  await expect.poll(mood, { timeout: 180000, intervals: [100] }).toBe('warning');
  await noticed(page, 'A warning');
  await face(page, [x + 3, y + 4, z + 13], home);
  await expect.poll(mood, { timeout: 90000 }).toBe('resting');
  expect((await look(page)).condition).toBe(1);

  // Go back in and stay.
  await face(page, inside, home);
  await expect
    .poll(async () => (await look(page)).condition, { timeout: 240000, intervals: [100] })
    .toBeLessThan(0.9);
  await noticed(page, 'It shoved you out');
  expect((await look(page)).condition).toBeGreaterThan(0.7);
  await expect.poll(mood, { timeout: 180000 }).toMatch(/watching|resting/);
});

test('the largest animal is heard from the shore long before it is in sight', async ({ page }) => {
  await enter(page);
  await watchNotices(page);
  // It is on its way back from the other end of its round, and has just come within earshot.
  await outfit(page, { pack: [] }, 708);
  await pass(page, 1);
  const { giant } = await look(page);
  expect(giant?.far).toBeGreaterThan(60);
  await noticed(page, 'Far off, a long low call', 120000);
  expect((await look(page)).giant?.far).toBeGreaterThan(34);
});
