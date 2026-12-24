import type { Vec3 } from '../../contracts';
import { tone, type Mason } from '../city/mason';
import { bar, block8, slab, strip, type Frame } from './shape';

const { abs, cos, hypot, max, min, PI, sign, sin } = Math;

/** Stone that was cut for deep water, and the metal that holds it. */
export const cold = { mass: 0x2d4354, dark: 0x22333f, face: 0x3a5665, worn: 0x57757c } as const;
export const metal = [tone.alloy, 0xa57b57] as const;

/** The shape of a hull that is pointed at both ends. All of it is in metres. */
export interface Lines {
  /** Half of its length, half of its width, and how high its side is in the middle. */
  readonly half: number;
  readonly beam: number;
  readonly deep: number;
  /** How far its side rises towards the ends. */
  readonly sheer: number;
  /** How far its foot is drawn in under the ends. */
  readonly rake: number;
  /** How high the blades at the ends stand. */
  readonly stem: number;
}

/**
 * A point of the shell. `s` is how far along it is from the middle, and `t` goes from the keel, 0,
 * round to the top edge, 1.
 */
export function shell({ half, beam, deep, sheer, rake }: Lines, s: number, t: number): Vec3 {
  const n = min(1, abs(s) / half);
  const up = 1 - cos((t * PI) / 2);
  const wide = max(0.05 * beam, beam * (1 - n ** 2.6) ** 0.8);
  return [
    s - sign(s) * rake * n ** 3 * (1 - up) ** 1.6,
    up * (deep + sheer * n ** 2.2),
    wide * sin((t * PI) / 2) ** 0.55,
  ];
}
/** The same point of one side or the other, `deep` metres in from the outer face. */
function lining(lines: Lines, s: number, t: number, side: number, into: number): Vec3 {
  const p = shell(lines, s, t);
  if (into === 0) return [p[0], p[1], side * p[2]];
  const [a, b] = [shell(lines, s, max(0.02, t - 0.04)), shell(lines, s, min(1, t + 0.04))];
  const [dy, dz] = [b[1] - a[1], b[2] - a[2]];
  const size = hypot(dy, dz) || 1;
  return [p[0], p[1] + (dz / size) * into, side * max(0, p[2] - (dy / size) * into)];
}

export interface Shell {
  readonly lines: Lines;
  /** The part of it that is there, in metres from the middle. */
  readonly from?: number;
  readonly to?: number;
  /** Metres from one rib to the next. */
  readonly bay: number;
  /** Where one course of plates ends and the next begins, from the keel, 0, to the top, 1. */
  readonly courses: readonly number[];
  /** Plates that have come off, as `side:course:number`. The sides are p and s. */
  readonly gone?: readonly string[];
  /** Metres of stone in the shell. */
  readonly thick: number;
  readonly colours: readonly number[];
  readonly trim: readonly number[];
  /** Straight pieces in half of a rib. */
  readonly folds?: number;
}

/** Metal ribs with long plates of stone hung on them, joints staggered from course to course. */
export function buildShell(m: Mason, f: Frame, hull: Shell): void {
  const { lines, bay, courses, thick, colours, trim } = hull;
  const { half } = lines;
  const [from, to] = [hull.from ?? -half, hull.to ?? half];
  const gone = new Set(hull.gone);
  const joint = 0.03;
  for (const side of [-1, 1]) {
    const name = side < 0 ? 'p' : 's';
    for (let j = 1; j < courses.length; j++) {
      const [low = 0, high = 1] = [courses[j - 1], courses[j]];
      const top = j === courses.length - 1;
      // Each plate runs over two bays, and half of the courses start one bay later.
      const long = bay * 2;
      const start = -half - (j % 2 ? 0 : bay);
      for (let i = 0; start + i * long < to; i++) {
        const [a, b] = [max(from, start + i * long), min(to, start + (i + 1) * long)];
        if (b - a < 0.4 || gone.has(`${name}:${String(j)}:${String(i)}`)) continue;
        const [ga, gb] = [a === from ? 0 : joint, b === to ? 0 : joint];
        const colour = colours[(i * 3 + j * 5 + (side + 1)) % colours.length] ?? cold.mass;
        const parts = 2;
        for (let k = 0; k < parts; k++) {
          const cut = (part: number): Vec3[] => {
            const s = a + ga + ((b - gb - a - ga) * part) / parts;
            const [lo, hi] = [low + 0.0012, high - 0.0012];
            return [
              f(...lining(lines, s, lo, side, 0)),
              f(...lining(lines, s, hi, side, 0)),
              f(...lining(lines, s, hi, side, thick)),
              f(...lining(lines, s, lo, side, thick)),
            ];
          };
          block8(m, [cut(k), cut(k + 1)], top ? (colours[0] ?? colour) : colour, {
            light: 0.94 + 0.05 * ((i * 7 + j * 3) % 4),
          });
        }
      }
    }
    // The rail along the top.
    const rail: Vec3[] = [];
    for (let s = from; s < to + bay / 2; s += bay) {
      const p = lining(lines, min(s, to), 1, side, thick / 2);
      rail.push([p[0], p[1] + thick * 0.55, p[2]]);
    }
    strip(m, f, rail, [thick * 2.6, thick * 1.5], trim[0] ?? tone.alloy);
  }
  const last = courses[0] ?? 0;
  for (let s = -half + bay; s < half - bay / 2; s += bay) {
    if (s < from + 0.2 || s > to - 0.2) continue;
    rib(m, f, hull, s, last);
  }
}

/** One rib, from the sand on one side to the rail, and the same on the other. */
function rib(
  m: Mason,
  f: Frame,
  { lines, thick, trim, bay, folds: steps = 6 }: Shell,
  s: number,
  low: number,
) {
  const deep = bay * 0.1;
  for (const side of [-1, 1])
    for (let i = 0; i < steps; i++) {
      const cut = (part: number): Vec3[] => {
        const t = low + ((0.995 - low) * part) / steps;
        const w = bay * 0.045;
        const [out, back] = [
          lining(lines, s, t, side, thick * 1.02),
          lining(lines, s, t, side, thick + deep),
        ];
        return [
          f(out[0] - w, out[1], out[2]),
          f(out[0] + w, out[1], out[2]),
          f(back[0] + w, back[1], back[2]),
          f(back[0] - w, back[1], back[2]),
        ];
      };
      block8(m, [cut(i), cut(i + 1)], trim[(i + 1) % 2] ?? tone.alloy, { light: 0.9 });
    }
}

/** Short lights under the rail, one to every second bay. They follow the hull all the way round. */
export function railLights(lights: Mason, f: Frame, { lines, bay, ...hull }: Shell) {
  const [from, to] = [hull.from ?? -lines.half, hull.to ?? lines.half];
  for (let s = -lines.half + bay * 1.5; s < lines.half - bay; s += bay * 2) {
    if (s - 0.6 < from || s + 0.6 > to) continue;
    for (const side of [-1, 1]) {
      // On the outer face of the rail, so that it holds where the plate under it has gone.
      const at = (u: number): Vec3 => {
        const [x, y, z] = shell(lines, u, 1);
        return [x, y + hull.thick * 0.55, side * (z + hull.thick * 0.82)];
      };
      bar(lights, f, at(s - 0.5), at(s + 0.5), [0.06, 0.13], 0xb6c78e, { loose: true });
    }
  }
}

/** Beams from one side to the other, a little under the rail. */
export function beams(
  m: Mason,
  f: Frame,
  { lines, thick, trim }: Shell,
  at: readonly number[],
  down: number,
) {
  for (const s of at) {
    const [, y, z] = shell(lines, s, 1);
    const size = lines.deep * 0.075;
    bar(m, f, [s, y - down, -z + thick], [s, y - down, z - thick], [size, size * 1.2], cold.dark);
    for (const side of [-1, 1])
      slab(
        m,
        f,
        [s, y - down, side * (z - thick - size * 0.7)],
        [size * 0.85, size * 1.1, size * 0.5],
        trim[1] ?? tone.alloy,
        { bevel: size * 0.18 },
      );
  }
}

/** The line that an end is built on, from the sand up to its tip. */
function prow({ half, deep, sheer, rake, stem }: Lines): Vec3[] {
  const top = deep + sheer;
  return [0.03, 0.13, 0.25, 0.38, 0.52, 0.66, 0.78, 0.89, 1].map((q): Vec3 => {
    const y = q * stem;
    // Past the rail it leans back in.
    const over = max(0, (y - top) / (stem - top));
    return [
      half - 0.04 * deep - rake * (1 - min(1, y / top)) ** 1.6 - rake * 0.42 * over ** 1.6,
      y,
      0,
    ];
  });
}
/** Two blades side by side with a gap between them, and a light in the gap. */
export function buildStem(
  m: Mason,
  lights: Mason | null,
  f: Frame,
  { lines, thick, colours }: Shell,
  end: 1 | -1,
) {
  const line = prow(lines);
  const n = line.length - 1;
  const half = 0.6 + thick * 0.5;
  const cut = (i: number, side: number): Vec3[] => {
    const p = line[i] ?? [0, 0, 0];
    const [a, b] = [line[max(0, i - 1)] ?? p, line[min(n, i + 1)] ?? p];
    const size = hypot(b[0] - a[0], b[1] - a[1]) || 1;
    // Square to the line, outwards.
    const [ox, oy] = [(b[1] - a[1]) / size, -(b[0] - a[0]) / size];
    const k = lines.deep / 7;
    const taper = 1 - 0.72 * (i / n) ** 1.5;
    const [front, back] = [0.5 * k * taper, -1.05 * k * taper];
    const near = side * (0.1 + 0.06 * (1 - i / n)) * k;
    const far = side * (0.1 + (half - 0.1) * 0.62 * taper) * k;
    return [
      f(end * (p[0] + ox * front), p[1] + oy * front, near),
      f(end * (p[0] + ox * front * 0.7), p[1] + oy * front * 0.7, far),
      f(end * (p[0] + ox * back), p[1] + oy * back, far),
      f(end * (p[0] + ox * back), p[1] + oy * back, near),
    ];
  };
  for (const side of [-1, 1])
    for (let i = 0; i < n; i++)
      block8(m, [cut(i, side), cut(i + 1, side)], colours[i % 2] ?? cold.mass, {
        light: 1 + 0.03 * i,
      });
  // Metal pins hold the two together.
  for (const i of [1, 4, 6]) {
    const p = line[i] ?? [0, 0, 0];
    const k = lines.deep / 7;
    slab(m, f, [end * (p[0] - 0.2 * k), p[1], 0], [0.16 * k, 0.16 * k, 0.62 * k], tone.alloy, {
      bevel: 0.03 * k,
    });
  }
  if (lights)
    strip(
      lights,
      f,
      line.slice(3).map(([x, y]): Vec3 => [end * (x + 0.4 * (lines.deep / 7)), y, 0]),
      [0.16 * (lines.deep / 7), 0.3 * (lines.deep / 7)],
      0xb6c78e,
      { up: [1, 0, 0], loose: true },
    );
}
