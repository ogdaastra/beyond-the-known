import { expect, it } from 'vitest';
import type { Vec2 } from '../../src/contracts';
import { basin, dock, hall, loggia } from '../../src/world/basin/plan';
import { archive, poolCourt } from '../../src/world/city/plan';
import { landRound, stones } from './check';
import { Rays } from './rays';

interface Room {
  readonly name: string;
  readonly min: Vec2;
  readonly max: Vec2;
  readonly level: number;
  /** Where there is no floor. */
  readonly open?: (x: number, z: number) => boolean;
}
const flat = ({ min, max }: typeof hall) => ({
  min: [min[0], min[2]] as Vec2,
  max: [max[0], max[2]] as Vec2,
  level: min[1],
});
const rooms: Readonly<Record<'basin' | 'city', readonly Room[]>> = {
  basin: [
    { name: 'hall', ...flat(hall) },
    { name: 'room without a wall', ...flat(loggia) },
    {
      name: 'dock',
      ...flat(dock),
      open: (x, z) => x > basin.min[0] - 0.2 && x < basin.max[0] + 0.2 && z < basin.min[1] + 0.2,
    },
  ],
  city: [
    { name: 'archive', min: archive.min, max: archive.max, level: archive.floor },
    { name: 'pool court', min: poolCourt.min, max: poolCourt.max, level: poolCourt.floor },
  ],
};

it.each(['basin', 'city'] as const)(
  'has whole floors in the rooms of the %s',
  async (ruin) => {
    const all = stones(ruin);
    const stone = new Rays(all.corners);
    const land = new Rays(await landRound(all, 0));
    const bare: string[] = [];
    for (const { name, min, max, level, open } of rooms[ruin])
      for (let x = min[0] + 0.3; x < max[0] - 0.2; x += 0.23)
        for (let z = min[1] + 0.3; z < max[1] - 0.2; z += 0.23) {
          if (open?.(x, z)) continue;
          const eye = [x, level + 1.3, z] as const;
          const step = stone.cast(eye, [0, -1, 0], 9)?.far ?? 9;
          const rock = land.cast(eye, [0, -1, 0], 9)?.far ?? 9;
          // The joints are a hand deep, the dry channels a little more.
          if (step > 1.3 + 0.35 || rock < step)
            bare.push(`${name} at ${x.toFixed(1)}, ${z.toFixed(1)}`);
        }
    expect(bare).toEqual([]);
  },
  60_000,
);
