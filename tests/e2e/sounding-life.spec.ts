import { expect, test, type Page } from './play';
import type { GameServices, PuzzleId, Vec3 } from '../../src/contracts';
import type { DeepLife } from '../../src/wildlife';
import { drawLess, enter as open, face, grounds, prompt } from './field';

type Host = Window & {
  __BTK__?: GameServices & { deepLife?: DeepLife };
  __CUES__?: string[];
};

/** A suit for this depth is somebody else's test, so nothing here presses on anybody. */
async function enter(page: Page) {
  await page.setViewportSize({ width: 640, height: 360 });
  await open(page);
  await drawLess(page);
  await page.evaluate(() => {
    const host = window as Host;
    const game = host.__BTK__;
    if (!game?.survival) throw new Error('No game');
    Object.assign(game.survival, { step: () => undefined });
    const cues: string[] = (host.__CUES__ = []);
    game.bus.on('audio:cue', ({ cue }) => cues.push(cue));
  });
}

const cues = (page: Page, cue: string) =>
  page.evaluate((cue) => (window as Host).__CUES__?.filter((one) => one === cue).length ?? 0, cue);

/** What is going on, as far as a test wants to know. Nothing here tells an animal what to do. */
const look = (page: Page) =>
  page.evaluate(() => {
    const game = (window as Host).__BTK__;
    const deep = game?.deepLife;
    if (!deep) throw new Error('Nothing lives here');
    const count = (name: string) => {
      const mesh = game.render.scene.getObjectByName(`deep-${name}`);
      return mesh?.visible && 'count' in mesh ? Number(mesh.count) : 0;
    };
    const names = ['skein', 'comber', 'hangback', 'latelight', 'cinder', 'saltskate', 'listener'];
    const [snare] = deep.latelights;
    return {
      shown: names.filter((name) => count(name) > 0),
      snare: snare?.temper.mood,
      menace: deep.menace,
      great: deep.great && { mood: deep.great.mood, far: deep.great.far },
      condition: game.survival?.condition ?? NaN,
    };
  });

test('each room has its own animals, and one of them can be scanned', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await enter(page);
  const rooms = [
    ['sounding_skein', [9, 3, -9], ['skein', 'comber']],
    ['sounding_hangback', [14, -6, 14], ['hangback', 'latelight']],
    ['sounding_cinderback', [-5, 3.5, -7], ['cinder', 'saltskate']],
  ] as const;
  for (const [creature, [dx, dy, dz], shown] of rooms) {
    const [x, y, z] = await grounds(page, creature);
    await face(page, [x + dx, y + dy, z + dz], [x, y, z]);
    await expect.poll(async () => (await look(page)).shown, { timeout: 60000 }).toEqual([...shown]);
  }

  const [x, y, z] = await grounds(page, 'sounding_listener');
  await face(page, [x, y, z + 12], [x, y, z]);
  await expect.poll(async () => (await look(page)).shown, { timeout: 60000 }).toEqual(['listener']);
  const spot = await page.evaluate(() => {
    const [one] = (window as Host).__BTK__?.deepLife?.listeners ?? [];
    if (!one?.seated) throw new Error('Nobody stands there');
    return [...one.position] as Vec3;
  });
  await face(page, [spot[0] + 3.4, spot[1] + 0.6, spot[2] + 2.4], [spot[0], spot[1] + 2, spot[2]]);
  await expect(prompt(page)).toContainText('scan', { timeout: 60000 });
  await page.keyboard.down('q');
  await expect
    .poll(
      () =>
        page.evaluate(() => {
          const journal = (window as Host).__BTK__?.discovery;
          return journal?.isRecorded(
            'sounding_listeners' as Parameters<typeof journal.isRecorded>[0],
          );
        }),
      { timeout: 60000 },
    )
    .toBe(true);
  await page.keyboard.up('q');
  expect(errors).toEqual([]);
});

test('it warns first, strikes once, and lets go', async ({ page }) => {
  await enter(page);
  const [x, y, z] = await grounds(page, 'sounding_latelight');
  const inside: Vec3 = [x + 2.6, y - 1.2, z + 2.2];
  const mood = async () => (await look(page)).snare;
  await face(page, inside, [x, y, z]);
  await expect.poll(mood, { timeout: 60000, intervals: [100] }).toBe('warning');
  expect(await cues(page, 'latelight_warn')).toBeGreaterThan(0);
  expect((await look(page)).menace).toBeGreaterThan(0.5);
  // Away in time, and nothing comes of it.
  await face(page, [x + 9, y + 1, z + 9], [x, y, z]);
  await expect.poll(mood, { timeout: 60000 }).toMatch(/calm|wary/);
  expect(await cues(page, 'latelight_strike')).toBe(0);
  expect((await look(page)).condition).toBe(1);

  await face(page, inside, [x, y, z]);
  await expect.poll(mood, { timeout: 60000, intervals: [100] }).toBe('spent');
  expect(await cues(page, 'latelight_strike')).toBe(1);
  const { condition } = await look(page);
  expect(condition).toBeLessThan(0.95);
  expect(condition).toBeGreaterThan(0.7);
  // It has let go, and does not start again with somebody who is still there.
  await face(page, inside, [x, y, z]);
  await page.evaluate(async () => {
    const clock = (window as Host).__BTK__?.clock;
    const until = (clock?.elapsed ?? 0) + 7;
    while ((clock?.elapsed ?? until) < until) await new Promise(requestAnimationFrame);
  });
  expect(await mood()).toBe('spent');
  expect((await look(page)).condition).toBe(condition);
});

test('something answers, and it comes to see what that is', async ({ page }) => {
  await enter(page);
  await face(page, [-89, -506.5, -604.5], [-110, -498, -602]);
  await expect.poll(async () => (await look(page)).great?.mood, { timeout: 60000 }).toBe('round');
  await page.evaluate(() => {
    const puzzle = 'puz_sounding_answer' as PuzzleId;
    (window as Host).__BTK__?.bus.emit('puzzle:state-changed', { puzzle, state: 'solved' });
  });
  await expect
    .poll(async () => (await look(page)).great?.mood, { timeout: 90000 })
    .toBe('answering');
  expect((await look(page)).great?.far).toBeLessThan(24);
  await expect.poll(() => cues(page, 'sounding_answer'), { timeout: 60000 }).toBeGreaterThan(0);
  const seen = await page.evaluate(
    () => (window as Host).__BTK__?.render.scene.getObjectByName('deep-great-one')?.visible,
  );
  expect(seen).toBe(true);
});
