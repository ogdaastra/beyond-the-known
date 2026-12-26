import type { Vec2, Vec3 } from '../../contracts';
import type { Mason } from '../city/mason';
import { layStair, traced, type Look } from '../city/stair';
import type { Room } from './plan';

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

/** The same number for the same place every time. */
export const pick = (x: number, y: number, z: number) => {
  const n = Math.sin(x * 12.9898 + y * 47.233 + z * 78.233) * 43758.5453;
  return n - Math.floor(n);
};

type Side = 'north' | 'south' | 'east' | 'west';
/** An opening in a wall: which wall, how far along it from and to, and between which levels. */
export interface Door {
  readonly in: Side;
  readonly from: number;
  readonly to: number;
  readonly low: number;
  readonly high: number;
  /** No jambs and no lintel. */
  readonly plain?: boolean;
}

/**
 * Lines a room with courses of cut stone. The blocks stand a little in front of each other here and
 * there, and where one has a door in the way it is cut short.
 */
export function wall(
  m: Mason,
  { min, max }: Room,
  side: Side,
  doors: readonly Door[] = [],
  { low = min[1], thick = 0.36 }: { low?: number; thick?: number } = {},
) {
  const flat = side === 'north' || side === 'south';
  const [a, b] = flat ? [min[0], max[0]] : [min[2], max[2]];
  const face =
    side === 'north' ? min[2] : side === 'south' ? max[2] : side === 'west' ? min[0] : max[0];
  const out = side === 'north' || side === 'west' ? -1 : 1;
  const own = doors.filter((door) => door.in === side);
  const courses = Math.max(1, Math.round((max[1] - low) / 1.15));
  const tall = (max[1] - low) / courses;
  const lay = (u0: number, u1: number, y0: number, y1: number, row: number) => {
    if (u1 - u0 < 0.08 || y1 - y0 < 0.08) return;
    const u = (u0 + u1) / 2;
    const y = (y0 + y1) / 2;
    const chance = pick(u, y, face);
    const proud = (chance - 0.5) * 0.09;
    const v = face + out * (thick - proud - 0.14);
    const colour =
      row === 0 ? old.deep : chance > 0.8 ? old.mid : chance < 0.12 ? old.deep : old.slate;
    const half: Vec3 = flat
      ? [(u1 - u0) / 2 - 0.012, (y1 - y0) / 2 - 0.012, thick]
      : [thick, (y1 - y0) / 2 - 0.012, (u1 - u0) / 2 - 0.012];
    m.block(flat ? [u, y, v] : [v, y, u], half, colour, { bevel: 0.035 });
  };
  for (let row = 0; row < courses; row++) {
    const y0 = low + row * tall;
    const y1 = y0 + tall;
    const wide = 2.3 + 0.7 * pick(row, face, 3);
    for (let u = a - (row % 2) * wide * 0.5; u < b; u += wide) {
      // Cut out whatever a door takes, from the side and from above.
      let spans: [number, number, number, number][] = [
        [Math.max(a, u), Math.min(b, u + wide), y0, y1],
      ];
      for (const door of own)
        spans = spans.flatMap(([p, q, r, s]): [number, number, number, number][] => {
          if (door.to <= p || door.from >= q || door.high <= r || door.low >= s)
            return [[p, q, r, s]];
          const left: [number, number, number, number] = [p, Math.min(q, door.from), r, s];
          const right: [number, number, number, number] = [Math.max(p, door.to), q, r, s];
          const mid = [Math.max(p, door.from), Math.min(q, door.to)] as const;
          return [
            left,
            right,
            [...mid, Math.max(r, door.high), s],
            [...mid, r, Math.min(s, door.low)],
          ];
        });
      for (const [p, q, r, s] of spans) lay(p, q, r, s, row);
    }
  }
  // Two leaning jambs and a lintel, with a thin line of metal let into it.
  for (const { from, to, low: sill, high, plain } of own) {
    if (plain) continue;
    const v = face - out * 0.06;
    const put = (u: number, y: number, half: number, up: number, colour: number, deep = 0.3) => {
      m.block(flat ? [u, y, v] : [v, y, u], flat ? [half, up, deep] : [deep, up, half], colour, {
        bevel: 0.05,
      });
    };
    if (high < max[1] + 0.2) {
      put((from + to) / 2, high + 0.24, (to - from) / 2 + 0.55, 0.24, old.pale);
      put((from + to) / 2, high + 0.24, (to - from) / 2 + 0.3, 0.03, old.alloy, 0.32);
    }
    for (const u of [from - 0.2, to + 0.2])
      put(u, (sill + high) / 2, 0.2, (high - sill) / 2, old.mid);
  }
}

/** Long slabs across the top of a room, carried on beams. `open` says where there are none. */
export function ceiling(
  m: Mason,
  { min, max }: Room,
  open: (x: number, z: number) => boolean = () => false,
) {
  const [x0, z0, x1, z1] = [min[0], min[2], max[0], max[2]];
  const y = max[1];
  const across = x1 - x0 < z1 - z0;
  const [a0, a1, b0, b1] = across ? [z0, z1, x0, x1] : [x0, x1, z0, z1];
  const n = Math.round((a1 - a0) / 2);
  const wide = (a1 - a0) / n;
  for (let i = 0; i < n; i++) {
    const a = a0 + (i + 0.5) * wide;
    const parts = Math.max(1, Math.round((b1 - b0) / 4));
    for (let j = 0; j < parts; j++) {
      const b = b0 + ((j + 0.5) * (b1 - b0)) / parts;
      const [x, z] = across ? [b, a] : [a, b];
      if (open(x, z)) continue;
      const chance = pick(x, y, z);
      const half = [wide / 2 - 0.02, (b1 - b0) / parts / 2 - 0.02] as const;
      m.block(
        [x, y + 0.18 + 0.04 * chance, z],
        across ? [half[1], 0.22, half[0]] : [half[0], 0.22, half[1]],
        chance > 0.6 ? old.deep : old.slate,
        { bevel: 0.03 },
      );
    }
  }
  for (let a = a0 + 3; a < a1 - 2; a += 4) {
    const [x, z] = across ? [(b0 + b1) / 2, a] : [a, (b0 + b1) / 2];
    if (open(x, z)) continue;
    const long = (b1 - b0) / 2;
    m.block([x, y - 0.24, z], across ? [long, 0.26, 0.32] : [0.32, 0.26, long], old.mid);
  }
}

/** Steps between two levels, with the look of the oldest stonework. */
export function steps(m: Mason, at: readonly Vec3[], half: number, look: Look = {}) {
  layStair(m, traced({ at, half }), {
    ...{ lift: 0, marked: false, wall: old.slate, crown: old.mid },
    treads: [old.floor, 0x566164, 0x6a7575],
    ...look,
  });
}

/**
 * A pier split at the crown into two unequal blades. It leans, and its height, its cleft and its
 * distance from the next one go as one to two to three.
 */
export function pier(
  m: Mason,
  [x, y, z]: Vec3,
  {
    high,
    half = 0.8,
    deep = 0.42,
    turn,
    lean,
  }: {
    high: number;
    half?: number;
    deep?: number;
    /** Which way it faces and leans, as an angle about the middle of the ring. */
    turn: number;
    /** Metres that the crown leans over. */
    lean: number;
  },
) {
  const cos = Math.cos(turn);
  const sin = Math.sin(turn);
  const at = (u: number, t: number, v: number): Vec3 => [
    x + v * cos - u * sin + lean * t * t * cos,
    y + high * t,
    z + v * sin + u * cos + lean * t * t * sin,
  ];
  const ring = (t: number, u0: number, u1: number, d: number, slant = 0): Vec3[] => [
    at(u0, t, -d),
    at(u0, t, d),
    at(u1, t + slant, d),
    at(u1, t + slant, -d),
  ];
  m.loft(
    [
      ring(-0.12, -half * 1.2, half * 1.2, deep * 1.25),
      ring(0.05, -half * 1.2, half * 1.2, deep * 1.25),
      ring(0.07, -half, half, deep),
      ring(0.36, -half * 0.95, half * 0.95, deep * 0.94),
      ring(0.375, -half * 1.02, half * 1.02, deep * 1.04),
      ring(0.4, -half * 1.02, half * 1.02, deep * 1.04),
      ring(0.415, -half * 0.94, half * 0.94, deep * 0.92),
      ring(0.5, -half * 0.92, half * 0.92, deep * 0.9),
    ],
    [old.deep, old.deep, old.slate, old.alloy, old.alloy, old.alloy, old.mid, old.mid],
  );
  // One blade goes to the full height, and the other to two thirds of what is left.
  const split = half * 0.12;
  m.loft(
    [
      ring(0.5, -half * 0.92, -split, deep * 0.9),
      ring(0.75, -half * 0.8, -split * 1.6, deep * 0.74),
      ring(1, -half * 0.6, -split * 2.6, deep * 0.42, -0.04),
    ],
    [old.mid, old.slate, old.pale],
  );
  m.loft(
    [
      ring(0.5, split * 0.6, half * 0.92, deep * 0.9),
      ring(0.68, split * 1.4, half * 0.8, deep * 0.76),
      ring(0.83, split * 2.4, half * 0.62, deep * 0.5, -0.03),
    ],
    [old.mid, old.slate, old.pale],
  );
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
