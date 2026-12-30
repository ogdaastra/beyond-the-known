import type { Vec3 } from '../../contracts';
import type { Row, Surface } from './laid';
import { roll, tone, type Mason } from './mason';
import type { Fin } from './plan';
import { outline, oval, upright } from './upright';

const { abs, cos, exp, floor, max, min, sign, sin } = Math;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (from: number, to: number, x: number) => {
  const t = max(0, min(1, (x - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/** Metres of its outline round an end, and along a side. What stands on it is measured by this. */
const [END, LONG] = [1.6, 9];
const HALF = 2 * END + LONG;
const half = oval(END, LONG, 3, 3);

/** How far the flat of the foot stands out before the blade, and between which heights it is flat. */
export const FOOT = 0.42;
const flat = [0.4, 3.2] as const;

/** What sets one apart from the others. */
interface Shape {
  /** Metres that its head has been drawn back by, and that it has turned by, as an angle. */
  readonly swept: number;
  readonly turned: number;
  /** How much of its length is left at its head. */
  readonly tip: number;
  /** How high its back is over its brow. */
  readonly crest: number;
}
const shapeOf = ([x, z, long, , high, , lean]: Fin): Shape => {
  const chance = (k: number) => roll(x, z, k);
  return {
    swept: high * (0.05 + 0.03 * abs(lean) + 0.03 * chance(1)),
    turned: (chance(2) - 0.35) * 0.34,
    tip: mix(0.56, 0.8, chance(3)),
    crest: long * mix(0.7, 1.25, chance(4)),
  };
};

/**
 * Where a place on a fin lies: `s` round its outline from the brow, metres up it, and out of it. In
 * plan it is a fish: blunt in front, thickest behind that, and drawn out to its tail. Its foot is
 * flat on both sides, and swells where it goes into the court.
 */
function surface(fin: Fin, base: number): Surface {
  const [x, z, long, deep, high, yaw] = fin;
  const { swept, turned, tip, crest } = shapeOf(fin);
  return (s, up, out) => {
    const around = ((s % (2 * HALF)) + 2 * HALF) % (2 * HALF);
    const { t, side, nose } = outline(around, END, LONG);
    const part = max(0, up) / high;
    // Square at its foot, and a blade higher up.
    const free = ease(flat[1], flat[1] + 7, up);
    const wide = long * mix(1, tip, part ** 1.35);
    const thick = deep * mix(1, 0.46, part ** 0.9);
    const body = mix(1, 1.04 - 0.72 * max(0, t - 0.22) ** 1.5 - 0.5 * max(0, 0.22 - t), free);
    const skirt =
      FOOT * (1 - ease(flat[1], flat[1] + 1.6, up)) + 0.5 * exp(-max(0, up + 0.2) / 0.35);
    const ends = [mix(0.5, 0.9, free) * thick, mix(0.5, 0.42, free) * thick] as const;
    const reach = wide - (t < 0.5 ? ends[0] : ends[1]);
    const v = (thick * body + skirt) * side;
    let u = (2 * t - 1) * reach + nose * (nose < 0 ? ends[0] + skirt : ends[1] + skirt);
    const [nu, nv] = [nose + 0.4 * free * abs(side) * (t - 0.22), side];
    const much = out / (Math.hypot(nu, nv) || 1);
    // The brow falls back further than the tail.
    u += swept * part ** 1.9 + 0.12 * long * part ** 3 * (1 - t);
    // The head climbs from the brow to the crest, and comes down a little to the tail.
    const along = max(-1, min(1, (2 * t - 1) * 0.86 + 0.14 * nose));
    const rise = crest * (sin(1.15 * along + 0.1) * 0.62 - 0.35 * max(0, along - 0.45) ** 1.5);
    const y = up + rise * ease(high * 0.72, high, up);
    const a = yaw + turned * part ** 1.4;
    const [p, q] = [u + nu * much, v + nv * much];
    return [x + p * cos(a) + q * sin(a), base + y, z - p * sin(a) + q * cos(a)];
  };
}

/** Courses are a stride high where somebody stands, and far higher where nobody can get to. */
function courses(high: number, foot: number): Row[] {
  const levels = [foot, 0.42, 3.2, 4.7, 6.4, 8.2, 10.2, 12.5];
  let step = 3;
  while ((levels.at(-1) ?? high) < high - 1.9 * step) {
    levels.push((levels.at(-1) ?? 0) + step);
    step = min(8, step * 1.22);
  }
  const last = levels.at(-1) ?? 0;
  levels.push(mix(last, high, 0.55), high);
  return levels.slice(1).map((top, i) => {
    const low = levels[i] ?? 0;
    const tall = top - low;
    return { low, high: top, wide: [max(2, 1.05 * tall), max(3.6, 1.9 * tall)] };
  });
}

const paints = [0x4f4a62, tone.slate, 0x5f5a74, 0x69637d];

/**
 * A solid fin of stone. One line of metal runs up each side of it, from the foot to the crest. It
 * goes down to `foot` under its base.
 */
export function raiseFin(m: Mason, fin: Fin, base: number, foot = -1.8) {
  const [x, z, , , high] = fin;
  const face = surface(fin, base);
  const seed = x + 2 * z;
  upright(m, face, {
    ...{ half, rows: courses(high, foot), seed, shift: 1.9 },
    ...{ joint: 0.016, edge: 0.06, deep: 0.09, proud: 0.07, wear: 0.05 },
    colour: (row, chance) => {
      const pale = 0.45 * chance + 0.35 * roll(row, seed, 2) + 0.04 * row;
      return row === 0 ? tone.deep : (paints[floor(min(0.99, pale) * 4)] ?? tone.slate);
    },
    head: () => tone.pale,
  });
  const steps = max(10, floor(high / 4));
  for (const hand of [0, 1]) {
    // It leans from the shoulder to the crest, the way the weight comes down.
    const place = (n: number, across: number, out: number) => {
      const t = n / steps;
      const s = END + LONG * mix(0.2, 0.6, t ** 1.3) + across;
      return face(hand ? 2 * HALF - s : s, mix(3.3, high + 0.02, t), out);
    };
    for (let n = 1; n <= steps; n++)
      m.within([x, z], () => {
        const w = 0.13;
        const ring = (k: number) =>
          [
            [-w, -0.02],
            [-w * 0.75, 0.075],
            [w * 0.75, 0.075],
            [w, -0.02],
          ].map(([a = 0, b = 0]) => place(k, a, b));
        const [p, q] = [ring(n - 1), ring(n)];
        for (let i = 1; i < 4; i++) {
          const quad = [p[i - 1], p[i], q[i], q[i - 1]].filter((c) => c !== undefined);
          m.outward(quad, place(n - 0.5, 0, -1), sign(i - 2) ? tone.alloy : tone.bright, 1, true);
        }
      });
  }
}
/** The place on the flat of its foot, for what is written there. */
export const footOf = ([x, z, , deep, , yaw]: Fin, side: 1 | -1) => ({
  at: (u: number, v: number, base: number, out = 0): Vec3 => {
    const [p, q] = [side * u, side * (deep + FOOT + out)];
    return [x + p * cos(yaw) + q * sin(yaw), base + v, z - p * sin(yaw) + q * cos(yaw)];
  },
});
