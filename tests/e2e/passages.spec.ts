import { expect, test } from './play';
import type { Vec3 } from '../../src/contracts';
import { streams, plumes } from '../../src/world/passages/plan';
import { drawLess, enter, look, pass, type Host } from './field';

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
  // Water as fast as this has carried somebody on before a slow frame is over, so near is good enough.
  const enterAt = async (position: Vec3, towards: Vec3) => {
    await page.evaluate(async (position) => {
      const game = (window as Host).__BTK__;
      if (!game) throw new Error('No game');
      game.bus.emit('debug:teleport-requested', { position });
      const { position: eye } = game.render.camera;
      while (Math.hypot(eye.x - position[0], eye.z - position[2]) > 6)
        await new Promise(requestAnimationFrame);
    }, position);
    await look(page, towards);
  };
  const drifted = async (from: Vec3, to: Vec3, seconds: number) => {
    await enterAt(from, to);
    await pass(page, seconds);
    return await here();
  };

  // Nobody touches a key where it is level: it is all the water's doing.
  const line = streams.find(({ under }) => under)?.line ?? [];
  const [x, y, z] = line[3] ?? [0, 0, 0];
  expect((await drifted([x, y, z], [x + 13, y, z + 38], 20))[2]).toBeGreaterThan(z + 85);
  // Where it climbs, somebody swims along, and is out in the open far sooner than by themselves.
  const [end, from] = [line.at(-1) ?? [0, 0, 0], line.at(-5) ?? [0, 0, 0]];
  await enterAt([from[0], from[1], from[2]], [end[0], end[1], end[2]]);
  await page.keyboard.down('w');
  await pass(page, 18);
  await page.keyboard.up('w');
  expect((await here())[2]).toBeGreaterThan(end[2] - 14);

  const [gas] = plumes.filter(({ lift }) => lift);
  if (!gas) throw new Error('No gas');
  const up = await drifted([gas.at[0], -60, gas.at[2]], [gas.at[0] + 20, -58, gas.at[2]], 26);
  expect(up[1]).toBeGreaterThan(-9);
  expect(errors).toEqual([]);
});
