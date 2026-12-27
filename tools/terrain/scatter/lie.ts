import { roll, type Spot } from './survey';

/**
 * How a kind lies. A `vein` follows one level along a slope and thins out towards its ends, a `bed`
 * lies round its middle, and a `stand` is one large one with one or two at its foot.
 */
export type Lie = 'vein' | 'bed' | 'stand';

/** Where the others of a patch may lie, the nearest first. */
export function* seats(
  lie: Lie,
  { x, z }: Pick<Spot, 'x' | 'z'>,
  seed: number,
  floor: (x: number, z: number) => number,
): Generator<[number, number]> {
  if (lie === 'vein') {
    // Along the slope, and as crooked as the crack that it came up through.
    const slope = [floor(x + 1, z) - floor(x - 1, z), floor(x, z + 1) - floor(x, z - 1)] as const;
    const level =
      Math.hypot(...slope) < 0.08 ? 6.28 * roll(x, z, 9) : Math.atan2(-slope[0], slope[1]);
    const ends = [1, -1].map((way) => ({ way, x, z, turn: level }));
    for (let i = 0; i < 14; i++) {
      const end = ends[roll(seed, i, 1) < 0.64 ? 0 : 1];
      if (!end) return;
      const step = 1.7 + 2.6 * roll(seed, i, 2) ** 2 + 0.16 * i;
      end.turn += 0.9 * (roll(seed, i, 3) - 0.5);
      end.x += end.way * step * Math.cos(end.turn);
      end.z += end.way * step * Math.sin(end.turn);
      yield [end.x, end.z];
    }
    return;
  }
  const wide = lie === 'bed' ? 7.5 : 3.6;
  const pull = 6.28 * roll(seed, 4);
  for (let i = 0; i < 26; i++) {
    const [a, r] = [6.28 * roll(seed, i, 5), wide * roll(seed, i, 6) ** 0.8 * (0.5 + 0.05 * i)];
    // Longer one way than the other, as whatever the current gathers is.
    const [u, v] = [r * Math.cos(a), 0.55 * r * Math.sin(a)];
    yield [
      x + u * Math.cos(pull) - v * Math.sin(pull),
      z + u * Math.sin(pull) + v * Math.cos(pull),
    ];
  }
}
