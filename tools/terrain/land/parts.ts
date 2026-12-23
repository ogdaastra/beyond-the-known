import { roll } from '../noise';
import { boulder, mesa, type P2, type Piece } from '../shapes';

/** Shapes that more than one region is made of. */

/** Broken blocks that came off a cliff, along a line at the foot of it. */
export function fallen(
  height: (x: number, z: number) => number,
  line: readonly P2[],
  count: number,
  [least, most]: readonly [number, number],
  seed: number,
  spread = 5,
): Piece[] {
  return Array.from({ length: count }, (_, i) => {
    const at = roll(i, seed) * (line.length - 1);
    const n = Math.min(line.length - 2, Math.floor(at));
    const [ax, az] = line[n] ?? [0, 0],
      [bx, bz] = line[n + 1] ?? [0, 0];
    const x = ax + (bx - ax) * (at - n) + (roll(i, seed, 1) - 0.5) * 2 * spread,
      z = az + (bz - az) * (at - n) + (roll(i, seed, 2) - 0.5) * 2 * spread;
    const size = least + (most - least) * roll(i, seed, 3) ** 2.2;
    return boulder([x, height(x, z) + size * 0.2, z], size, seed * 100 + i);
  });
}

/** A tall thin rock: middle, half length, half width, its level, and which way it is turned. */
export type Fin = readonly [
  x: number,
  z: number,
  long: number,
  half: number,
  top: number,
  turn: number,
];
export function finShape([x, z, long, half, , turn]: Fin): P2[] {
  const c = Math.cos(turn),
    s = Math.sin(turn);
  return (
    [
      [-half * 0.3, -long],
      [half, -long * 0.7],
      [half * 1.1, long * 0.2],
      [half * 0.6, long * 0.9],
      [-half * 0.2, long],
      [-half, long * 0.6],
      [-half * 1.15, -long * 0.1],
      [-half * 0.8, -long * 0.8],
    ] as const
  ).map(([a, b]) => [x + a * c + b * s, z - a * s + b * c]);
}

/** A round rock standing by itself. */
export function stack(
  [x, z]: P2,
  r: number,
  {
    top,
    foot,
    steep = 0.14,
    soft = [[0.4, 2.2, 1.8]],
  }: {
    top: number;
    foot: number;
    steep?: number;
    soft?: readonly (readonly [number, number, number])[];
  },
): Piece {
  return mesa(
    Array.from({ length: 8 }, (_, i): P2 => {
      const a = (i * Math.PI) / 4,
        far = r * (0.75 + 0.5 * roll(i, x));
      return [x + far * Math.cos(a), z + far * Math.sin(a)];
    }),
    { top, foot, soft, wander: 0.7, steep, paint: 'rock' },
  );
}
