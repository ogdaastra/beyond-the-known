import { noise, roll } from '../noise';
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
    root = foot,
    steep = 0.14,
    soft = [[0.4, 2.2, 1.8]],
  }: {
    top: number;
    foot: number;
    root?: number;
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
    { top, foot, root, soft, wander: 0.7, steep, paint: 'rock' },
  );
}

/**
 * A heap of old rock left standing on open ground, worn in at the bottom all the way round. There
 * is a dry place under one side of it and a look-out on top, with a way up over the broken end.
 */
export function tor(
  [x, z]: P2,
  { r, base, high }: { r: number; base: number; high: number },
): Piece[] {
  const turn = 6.28 * roll(x, z);
  const c = Math.cos(turn),
    s = Math.sin(turn);
  const edge = Array.from({ length: 9 }, (_, i): P2 => {
    const a = (i * Math.PI * 2) / 9,
      far = r * (0.78 + 0.44 * roll(i, x, z));
    const u = 1.35 * far * Math.cos(a),
      v = 0.8 * far * Math.sin(a);
    return [x + u * c - v * s, z + u * s + v * c];
  });
  const along = (px: number, pz: number) => ((px - x) * c + (pz - z) * s) / r;
  return [
    mesa(edge, {
      // Stepped like broken stairs towards one end.
      top: (px, pz) =>
        base +
        high * (0.34 + 0.22 * Math.min(3, Math.max(0, Math.floor(1.9 + 1.7 * along(px, pz))))) +
        0.3 * noise(px / 3, 7, pz / 3),
      foot: base - 3,
      soft: [[base + 0.9, 1.5, 0.3 * r]],
      wander: 0.35,
      steep: -0.04,
      k: 0.6,
      paint: 'rock',
    }),
    ...Array.from({ length: 5 }, (_, i) => {
      const a = turn + Math.PI + (roll(i, x) - 0.5) * 2.4,
        far = r * (1.25 + 0.7 * roll(i, z));
      const size = 0.5 + 1.1 * roll(i, x, z);
      return boulder(
        [x + far * Math.cos(a), base + size * 0.2, z + far * Math.sin(a)],
        size,
        Math.round(x * 7 + z) + i,
      );
    }),
  ];
}
