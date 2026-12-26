import { beforeAll, describe, expect, it } from 'vitest';
import type { Vec3 } from '../../src/contracts';
import { stepsEast, stepsNorth } from '../../src/world/basin/plan';
import { archiveStair, backWay, quayStair, ways } from '../../src/world/city/plan';
import { flights, traced, type Look } from '../../src/world/city/stair';
import { landRound, stones } from './check';
import { Rays } from './rays';

const stairs: readonly [
  ruin: 'basin' | 'city',
  name: string,
  line: { readonly at: readonly Vec3[]; readonly half: number },
  look?: Look,
][] = [
  ...ways
    .filter(({ stepped }) => stepped)
    .map((way): (typeof stairs)[number] => ['city', way.id, way]),
  ['city', 'quay', quayStair, { foot: 6 }],
  ['city', 'back way', backWay],
  ['city', 'archive', archiveStair, { walls: false }],
  ['basin', 'north', stepsNorth, { lift: 0 }],
  ['basin', 'east', stepsEast, { lift: 0 }],
];
const DOWN: Vec3 = [0, -1, 0];
const show = (at: readonly number[]) => at.map((v) => v.toFixed(1)).join(', ');

describe.each(['basin', 'city'] as const)('the stairs of the %s', (ruin) => {
  let stone: Rays;
  let land: Rays;
  beforeAll(async () => {
    const all = stones(ruin);
    stone = new Rays(all.corners);
    land = new Rays(await landRound(all, 0));
  }, 60_000);

  it.each(stairs.filter(([where]) => where === ruin).map(([, ...rest]) => rest))(
    'are whole: %s',
    (_, way, look = {}) => {
      const line = traced(way);
      const { treads, each } = flights(line, look);
      const wrong: string[] = [];
      treads.forEach(({ s, level }, k) => {
        const deep = (treads[k + 1]?.s ?? line.long) - s;
        for (const along of [0.45, 0.8])
          for (const across of [-0.8, -0.45, 0, 0.45, 0.8]) {
            const { at, way: to } = line.spot(s + deep * along);
            const off = across * (line.half - 0.4);
            const [x, z] = [at[0] - to[1] * off, at[2] + to[0] * off];
            const eye: Vec3 = [x, level + 1.2, z];
            const step = level + 1.2 - (stone.cast(eye, DOWN, 9)?.far ?? 9);
            const rock = level + 1.2 - (land.cast(eye, DOWN, 9)?.far ?? 9);
            if (rock > step - 0.01) wrong.push(`land lies on it at ${show([x, rock, z])}`);
            // The nose of a step may be broken off, but nothing lies over another one.
            else if (step > level + 0.03) wrong.push(`something juts out at ${show([x, step, z])}`);
            else if (step < level - 0.12) wrong.push(`there is a gap at ${show([x, step, z])}`);
          }
      });
      // Nobody can look in under the side of it.
      if (look.walls !== false)
        for (let s = 0.4; s < line.long; s += 0.8)
          for (const side of [-1, 1]) {
            const { at, way: to } = line.spot(s);
            const off = side * (line.half + 0.08);
            const [x, z] = [at[0] - to[1] * off, at[2] + to[0] * off];
            const foot = at[1] - (look.foot ?? 2.6);
            const eye: Vec3 = [x, at[1] + each, z];
            const below = Math.min(
              land.cast(eye, DOWN, 99)?.far ?? 99,
              // Or it stands on other stone.
              stone.cast([x, at[1] - 0.2, z], DOWN, 99)?.far ?? 99,
            );
            if (at[1] + each - below < foot && !land.cast(eye, [0, 1, 0], 99)?.behind)
              wrong.push(`it hangs in the air at ${show([x, foot, z])}`);
          }
      expect(wrong).toEqual([]);
    },
  );
});
