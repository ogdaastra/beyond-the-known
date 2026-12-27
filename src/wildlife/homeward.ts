import type { Vec3 } from '../contracts';
import { HOARD } from '../core/hoard';
import { ways } from './homeward-ways';
import type { Point } from './round';

const { floor, hypot, max, min } = Math;

/** Metres across one square of the map, squares along a side of it, and where it begins. */
export const CELL = 8;
export const SIDE = 192;
export const EDGE = -768;
/** The eight ways on from a square. */
export const STEPS = [
  ...([[1, 0], [1, 1], [0, 1], [-1, 1]] as const), // prettier-ignore
  ...([[-1, 0], [-1, -1], [0, -1], [1, -1]] as const), // prettier-ignore
] as const;
/** Squares round a place in which one is looked for that a way leads out of. */
const LOOKS = 4;

export const middle = (i: number) => EDGE + (i + 0.5) * CELL;
export const cellOf = (x: number, z: number) =>
  floor((z - EDGE) / CELL) * SIDE + floor((x - EDGE) / CELL);
export const GOAL = cellOf(HOARD.at[0], HOARD.at[1]);

/**
 * For every square of the sea bed, which of the eight next to it is nearer to the hoard on foot:
 * 0 is none, and 1 to 8 are `STEPS`. Written as a letter for each, and how many there are in a row.
 */
export function readWays(text: string): Uint8Array {
  const out = new Uint8Array(SIDE * SIDE);
  let at = 0;
  for (const [, letter = 'a', many] of text.matchAll(/([a-i])(\d*)/g)) {
    const end = at + (many ? Number(many) : 1);
    out.fill(letter.charCodeAt(0) - 97, at, end);
    at = end;
  }
  return out;
}

export function writeWays(steps: ArrayLike<number>): string {
  let out = '';
  let from = 0;
  for (let i = 1; i <= steps.length; i++) {
    if (i < steps.length && steps[i] === steps[from]) continue;
    out += String.fromCharCode(97 + (steps[from] ?? 0)) + (i - from > 1 ? String(i - from) : '');
    from = i;
  }
  return out;
}

let known: Uint8Array | null = null;
const map = () => (known ??= readWays(ways));

/** A way on foot along the sea bed, by the metres that are gone. It says nothing of how deep it is. */
export class Way {
  readonly length: number;
  private readonly gone: number[] = [0];

  constructor(private readonly points: readonly (readonly [x: number, z: number])[]) {
    let length = 0;
    for (let i = 1; i < points.length; i++) {
      const [[ax, az], [bx, bz]] = [points[i - 1] ?? [0, 0], points[i] ?? [0, 0]];
      this.gone.push((length += hypot(bx - ax, bz - az)));
    }
    this.length = length;
  }

  /** Puts x and z of the place `s` metres along it into `out`. */
  at(s: number, out: Point): Point {
    const { gone, points } = this;
    const on = min(this.length, max(0, s));
    let [low, high] = [0, gone.length - 1];
    while (high - low > 1) {
      const half = (low + high) >> 1;
      if ((gone[half] ?? 0) <= on) low = half;
      else high = half;
    }
    const [[ax, az], [bx, bz]] = [points[low] ?? [0, 0], points[high] ?? [0, 0]];
    const [from, to] = [gone[low] ?? 0, gone[high] ?? 0];
    const t = to > from ? (on - from) / (to - from) : 0;
    out[0] = ax + (bx - ax) * t;
    out[2] = az + (bz - az) * t;
    return out;
  }

  /** The same, with its corners cut as anybody would who knows the way. */
  smooth(s: number, out: Point): Point {
    let [x, z] = [0, 0];
    for (const by of AHEAD) {
      this.at(s + by, out);
      x += out[0] / AHEAD.length;
      z += out[2] / AHEAD.length;
    }
    out[0] = x;
    out[2] = z;
    return out;
  }
}
const AHEAD = [-7, -4, -1.5, 0, 1.5, 4, 7];

/** The way home from a place on the sea bed, or null where nothing on foot gets out of there. */
export function wayHome(
  [x, , z]: Vec3,
  to: readonly [x: number, z: number] = HOARD.at,
): Way | null {
  const steps = map();
  const [i, j] = [floor((x - EDGE) / CELL), floor((z - EDGE) / CELL)];
  let [cell, least] = [-1, Infinity];
  for (let v = max(0, j - LOOKS); v <= min(SIDE - 1, j + LOOKS); v++)
    for (let u = max(0, i - LOOKS); u <= min(SIDE - 1, i + LOOKS); u++) {
      const at = v * SIDE + u;
      if (!steps[at] && at !== GOAL) continue;
      const far = hypot(middle(u) - x, middle(v) - z);
      if (far < least) [cell, least] = [at, far];
    }
  if (cell < 0) return null;
  const points: [number, number][] = [[x, z]];
  // Everybody that lives as near as this goes straight there.
  if (hypot(x - to[0], z - to[1]) > CELL * 1.5)
    for (let n = 0; cell !== GOAL && n < SIDE * 8; n++) {
      points.push([middle(cell % SIDE), middle(floor(cell / SIDE))]);
      const step = STEPS[(steps[cell] ?? 0) - 1];
      if (!step) return null;
      cell += step[1] * SIDE + step[0];
    }
  // The square it is in already need not be crossed to its middle first.
  if (points.length > 2) points.splice(1, 1);
  points.push([to[0], to[1]]);
  return new Way(points);
}
