import { expect, it } from 'vitest';
import type { Land } from '../../src/wildlife/land';
import { flat } from '../../src/wildlife/land';
import { havens } from '../../src/wildlife/havens';
import { felt, nobody } from '../../src/wildlife/neighbours';
import type { Shoal } from '../../src/wildlife/shoal';
import { Colony } from '../../src/wildlife/skirl';
import { creatures, stage } from './sea-stage';
import { layLand } from './standing-land';
import { chunkIndex } from '../../src/world/chunk-grid';

/** Seconds of the sky: a calm spell, the last of the lull before a storm, its middle, and after. */
const [CALM, LULL, MIDDLE, AFTER] = [2150, 2215, 2380, 2700];
const SHALLOW = [100, -4, 560] as const;

const spread = ({ body, middle, count }: Shoal) => {
  let sum = 0;
  for (let i = 0; i < count; i++)
    sum += Math.hypot(...([0, 1, 2] as const).map((k) => (body[i * 6 + k] ?? 0) - middle[k]));
  return sum / count;
};
async function watch(eye: readonly [number, number, number], from: number, to: number) {
  const here = await stage([...eye], from, 130, () => [], true);
  while (here.hour < to) here.step(0.05);
  return here;
}
const shallow = ({ living }: Awaited<ReturnType<typeof stage>>) =>
  living.shoals.find(({ home }) => flat(home, SHALLOW) < 60);

it('sends shoals down and close together before the first drop, and up to eat afterwards', async () => {
  const eye = [130, -6, 555] as const;
  const before = await watch(eye, CALM - 20, CALM);
  const calm = shallow(before);
  if (!calm) throw new Error('Nobody lives there');
  const [high, wide] = [calm.middle[1], spread(calm)];
  while (before.hour < LULL) before.step(0.05);
  expect(calm.middle[1]).toBeLessThan(high - 4);
  while (before.hour < LULL + 25) before.step(0.05);
  expect(spread(calm)).toBeLessThan(wide * 0.75);

  const after = shallow(await watch(eye, AFTER - 20, AFTER));
  expect(after?.middle[1]).toBeGreaterThan(high - 1.5);
  expect(after && spread(after)).toBeGreaterThan(wide);
}, 40_000);

it('leaves the deep as it is, and hardly notices ordinary rain', async () => {
  expect(felt(-42)).toBe(0);
  const deep = await watch([330, -60, -560], MIDDLE - 10, MIDDLE);
  const low = deep.living.shoals.filter(({ home }) => home[1] < -44);
  expect(low.length).toBeGreaterThan(0);
  for (const { huddle, fear } of low) expect([huddle, fear]).toEqual([0, 0]);

  const wet = await watch([130, -6, 555], 690, 700);
  expect(wet.living.sea.around.storm).toBeGreaterThan(0.4);
  for (const { huddle } of wet.living.shoals) expect(huddle).toBe(0);
  expect(wet.open.pickers.some(({ mood }) => mood === 'buried')).toBe(false);
}, 40_000);

it('leads some of each colony to real rock overhead, and home again', async () => {
  const [w, e, n, s] = [-290, 110, 0, 340].map(chunkIndex) as [number, number, number, number];
  const { ground } = await layLand((x, z) => x >= w && x <= e && z >= n && z <= s);
  const homes = creatures.find(({ habit }) => habit === 'burrows')?.grounds ?? [];
  for (const way of havens) {
    const home = homes.find(({ at }) => way[0] && flat(at, way[0]) < 1);
    if (!home) throw new Error('Nobody starts out from there');
    const visitor = {
      ...{ position: [0, 300, 0], velocity: [0, 0, 0], speed: 0, near: false, under: false },
      ...{ craft: false, noise: 0, cover: 0, quiet: 1 },
    };
    const land = {
      ...{ visitor, around: nobody, lamps: [], dark: 0, wet: 0, mist: 0, morning: 0, gale: 0 },
      ...{ omen: 0, wind: [0, 0, 0], time: 0, pulse: 0, still: false, overhead: [] },
      floor: (x: number, z: number, below?: number) => ground.heightAt(x, z, below),
      ...{ clear: () => true, stir: () => undefined },
    } as unknown as { -readonly [K in keyof Land]: Land[K] };
    const colony = new Colony(home, 0.4, land, way);
    const live = (seconds: number) => {
      for (let t = 0; t < seconds; t += 1 / 30) {
        land.time += 1 / 30;
        colony.update(land, 1 / 30);
      }
    };
    live(30);
    // Thunder a long way off sends them down their burrows, and does not keep them there.
    land.around = { ...nobody, clap: 1 };
    live(2);
    land.around = nobody;
    // The lull, and the first of the storm. They set out in time to be there before the rain is.
    for (let t = 0; t < 28; t++) {
      land.omen = t / 28;
      live(1);
    }
    land.omen = land.gale = 1;
    live(20);
    const dry = colony.each.filter(({ mood }) => mood === 'huddled');
    expect(dry.length).toBeGreaterThan(2);
    for (const { walker } of dry) {
      const [x, y, z] = walker.position;
      expect(ground.heightAt(x, z)).toBeGreaterThan(y + 1.5);
    }
    // Nobody else is out in it.
    expect(colony.each.every(({ mood }) => mood === 'huddled' || mood === 'below')).toBe(true);
    land.omen = land.gale = 0;
    live(80);
    expect(colony.each.some(({ away }) => away)).toBe(false);
    for (const { walker } of colony.each)
      expect(flat(walker.position, home.at)).toBeLessThan(home.radius + 4);
  }
}, 60_000);
