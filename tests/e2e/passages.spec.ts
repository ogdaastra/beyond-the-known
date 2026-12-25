import { expect, test } from './play';
import type { Vec3 } from '../../src/contracts';
import { streams, plumes } from '../../src/world/passages/plan';
import { drawLess, enter, face, pass, type Host } from './field';

test('the water carries somebody through under the land, and up out of the deep', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.setViewportSize({ width: 640, height: 360 });
  await enter(page);
  await drawLess(page);
  // Air and depth are for other tests.
  await page.evaluate(() => {
    const game = (window as Host).__BTK__;
    if (game?.survival) Object.assign(game.survival, { step: () => undefined });
  });
  const here = () =>
    page.evaluate(() => (window as Host).__BTK__?.render.camera.position.toArray() ?? [0, 0, 0]);
  const drifted = async (from: Vec3, to: Vec3, seconds: number) => {
    await face(page, from, to);
    await pass(page, seconds);
    return await here();
  };

  // Nobody touches a key: from the last hall it is all the water's doing.
  const river = streams.find(({ under }) => under);
  if (!river) throw new Error('No river');
  const [x, y, z] = river.line.at(-7) ?? [0, 0, 0];
  const out = await drifted([x, y, z], [x, y, z + 20], 46);
  const [, , end] = river.line.at(-1) ?? [0, 0, 0];
  expect(out[2]).toBeGreaterThan(end - 14);

  const [gas] = plumes.filter(({ lift }) => lift);
  if (!gas) throw new Error('No gas');
  const up = await drifted([gas.at[0], -60, gas.at[2]], [gas.at[0] + 20, -58, gas.at[2]], 26);
  expect(up[1]).toBeGreaterThan(-9);
  expect(errors).toEqual([]);
});
