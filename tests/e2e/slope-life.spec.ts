import { expect, test } from './play';
import type { Vec3 } from '../../src/contracts';
import type { SlopeLife } from '../../src/wildlife';
import { drawLess, enter, face, type Host as Plain } from './field';

type Host = Plain & { __BTK__?: { slopeLife?: SlopeLife }; heard?: string[] };

test('the way down has animals of its own, and each of them minds a visitor', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.setViewportSize({ width: 640, height: 360 });
  await enter(page);
  await drawLess(page);
  await page.evaluate(() => {
    const game = (window as Host).__BTK__;
    if (game?.survival) Object.assign(game.survival, { step: () => undefined });
    const heard: string[] = [];
    Object.assign(window, { heard });
    game?.bus.on('audio:cue', ({ cue }) => heard.push(cue));
  });
  const heard = () => page.evaluate(() => (window as Host).heard ?? []);
  const drawn = (name: string) =>
    page.evaluate((name) => {
      const mesh = (window as Host).__BTK__?.render.scene.getObjectByName(`slope-${name}`);
      return !!mesh?.visible && 'count' in mesh && Number(mesh.count) > 0;
    }, name);

  // The line on the plain. Nobody can say beforehand where on its round it is.
  const start = await page.evaluate(() => {
    const game = (window as Host).__BTK__;
    const marks = game?.content.bundle.creatures.find(({ habit }) => habit === 'walks_in_line');
    return marks?.rounds?.[1]?.[0] as Vec3;
  });
  await face(page, [start[0], start[1] + 9, start[2]], start);
  const walker = () =>
    page.evaluate(() => {
      const one = (window as Host).__BTK__?.slopeLife?.trudges[1];
      const p = one?.walkers[5]?.position;
      return one && Number.isFinite(one.far) && p ? ([...p] as Vec3) : null;
    });
  await expect.poll(walker, { timeout: 30000 }).not.toBeNull();
  const at = (await walker()) ?? start;
  await face(page, [at[0], at[1] + 2.2, at[2]], [at[0] + 1, at[1] + 0.3, at[2] + 1]);
  await expect.poll(heard, { timeout: 30000, intervals: [100] }).toContain('trudge_halt');
  await expect.poll(() => drawn('trudge'), { timeout: 20000 }).toBe(true);

  // The one with the cloak says so first, and is gone before anybody can touch it.
  const home = await page.evaluate(
    () => [...((window as Host).__BTK__?.slopeLife?.turncoats[2]?.home ?? [0, 0, 0])] as Vec3,
  );
  await face(page, [home[0] + 3, home[1] + 0.5, home[2] + 3], home);
  await expect.poll(() => drawn('turncoat'), { timeout: 20000 }).toBe(true);
  await expect.poll(heard, { timeout: 40000, intervals: [100] }).toContain('turncoat_gone');
  const cues = await heard();
  expect(cues.indexOf('turncoat_turn')).toBeGreaterThan(-1);
  expect(cues.indexOf('turncoat_turn')).toBeLessThan(cues.indexOf('turncoat_gone'));

  // The lights of a hall hang from real rock.
  const hall = await page.evaluate(
    () => [...((window as Host).__BTK__?.slopeLife?.hangfires[2]?.at ?? [0, 0, 0])] as Vec3,
  );
  await face(page, hall, [hall[0] + 3, hall[1] + 12, hall[2] + 3]);
  await expect
    .poll(
      () =>
        page.evaluate(() => (window as Host).__BTK__?.slopeLife?.hangfires[2]?.clumps.length ?? 0),
      { timeout: 30000 },
    )
    .toBeGreaterThan(20);
  await expect.poll(() => drawn('hangfire'), { timeout: 20000 }).toBe(true);
  expect(errors).toEqual([]);
});
