import type { Vec2, Vec3 } from '../../contracts';
import type { Mason } from '../city/mason';
import { layStair, traced, type Look } from '../city/stair';

/** The oldest stonework: blue-grey slate and a warm metal, under salt and a great deal of time. */
export const old = {
  slate: 0x4c5963,
  deep: 0x36414b,
  mid: 0x5b6870,
  pale: 0x8a9490,
  floor: 0x5f6a6c,
  salt: 0xb9b3a4,
  alloy: 0xb78962,
  bright: 0xe0b78a,
} as const;

/** The stones of the floors, and the mortar under them. */
export const flags = { colours: [old.floor, 0x566164, 0x6a7575], bed: 0x39434b };

/** The same number for the same place every time. */
export const pick = (x: number, y: number, z: number) => {
  const n = Math.sin(x * 12.9898 + y * 47.233 + z * 78.233) * 43758.5453;
  return n - Math.floor(n);
};

/** Steps between two levels, with the look of the oldest stonework. */
export function steps(m: Mason, at: readonly Vec3[], half: number, look: Look = {}) {
  layStair(m, traced({ at, half }), {
    ...{ lift: 0, marked: false, wall: old.slate, crown: old.mid },
    treads: [old.floor, 0x566164, 0x6a7575],
    ...look,
  });
}

/** A trough with a floor worn like glass, between two raised kerbs that meet at its corners. */
export function channel(m: Mason, line: readonly Vec3[], half = 0.34) {
  /** A point beside the line, on the bisector where the line turns. */
  const beside = (i: number, off: number, up: number): Vec3 => {
    const [a, b] = [line[i - 1], line[i + 1]];
    const p: Vec3 = line[i] ?? [0, 0, 0];
    const way = (from: Vec3 | undefined, to: Vec3 | undefined) => {
      if (!from || !to) return null;
      const long = Math.hypot(to[0] - from[0], to[2] - from[2]) || 1;
      return [(to[0] - from[0]) / long, (to[2] - from[2]) / long] as const;
    };
    const into = way(a, p) ?? way(p, b) ?? [1, 0];
    const out = way(p, b) ?? into;
    const [nx, nz] = [-(into[1] + out[1]), into[0] + out[0]];
    // Longer at a corner, so that the width stays the same.
    const k = off / Math.max(0.2, nx * -into[1] + nz * into[0]);
    return [p[0] + nx * k, p[1] + up, p[2] + nz * k];
  };
  line.forEach((_, i) => {
    if (!i) return;
    const bar = (o0: number, o1: number, low: number, high: number, colour: number) => {
      const end = (n: number): Vec3[] => [
        beside(n, o0, low),
        beside(n, o1, low),
        beside(n, o1, high),
        beside(n, o0, high),
      ];
      const [near, far] = [end(i - 1), end(i)];
      const all = [...near, ...far];
      const middle = [0, 1, 2].map(
        (k) => all.reduce((sum, at) => sum + (at[k] ?? 0), 0) / 8,
      ) as unknown as Vec3;
      m.within([middle[0], middle[2]], () => {
        for (let k = 0; k < 4; k++) {
          const next = (k + 1) % 4;
          const quad = [near[k], near[next], far[next], far[k]].filter((at) => at !== undefined);
          m.outward(quad, middle, colour, [0.66, 0.9, 1.08, 0.9][k]);
        }
        m.outward(near, middle, colour, 0.85);
        m.outward(far, middle, colour, 0.85);
      });
    };
    for (const s of [-1, 1]) {
      bar(s * half, s * (half + 0.24), -0.4, 0.19, old.deep);
      bar(s * (half - 0.01), s * (half + 0.25), 0.19, 0.23, old.salt);
    }
    bar(-half - 0.02, half + 0.02, -0.38, -0.07, 0x222d38);
  });
}

/** Bars cut in stone in ones, twos and threes, and points under them that all aim down. */
export function marks(
  m: Mason,
  [x, y, z]: Vec3,
  turn: number,
  size = 1,
  colour: number = old.bright,
) {
  const cos = Math.cos(turn);
  const sin = Math.sin(turn);
  const put = (u: number, v: number, w: number, h: number) => {
    m.block(
      [x + u * size * cos, y + v * size, z - u * size * sin],
      [(w * size) / 2, (h * size) / 2, 0.02],
      colour,
      { turn, bevel: 0.006, loose: true },
    );
  };
  [1, 2, 3].forEach((n, i) => {
    const u = (i - 1) * 0.3;
    for (let k = 0; k < n; k++) put(u, 0.36 - ((k + 0.5) * 0.44) / n, 0.07, 0.44 / n - 0.04);
  });
  for (let k = 0; k < 3; k++)
    for (const s of [-1, 1]) {
      const from: Vec2 = [s * 0.24, -0.2 - k * 0.13];
      const tip: Vec2 = [0, -0.3 - k * 0.13];
      for (let i = 0; i < 4; i++) {
        const t = (i + 0.5) / 4;
        put(from[0] + (tip[0] - from[0]) * t, from[1] + (tip[1] - from[1]) * t, 0.065, 0.034);
      }
    }
}
