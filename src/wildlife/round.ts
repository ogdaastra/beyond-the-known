import type { Vec3 } from '../contracts';
import type { Room, Walls } from '../core/walls';

import type { Sea } from './sea';

export type Point = [number, number, number];

/** A closed course through the sea, measured along its length. */
export class Round {
  readonly length: number;
  private readonly at: Float32Array;
  private readonly count: number;
  /** How far each mark is led aside now, and how far it will be. */
  private led: Float32Array | null = null;
  private want: Float32Array | null = null;
  private told = 0;

  /** `step` is the spacing of the lookup in metres. */
  constructor(marks: readonly Vec3[], step = 1) {
    if (marks.length < 4) throw new Error('A round needs at least four marks');
    const fine: Point[] = [];
    const each = 24;
    const mark = (i: number) => marks[(i + marks.length) % marks.length] ?? marks[0] ?? [0, 0, 0];
    for (let i = 0; i < marks.length; i++) {
      const [a, b, c, d] = [mark(i - 1), mark(i), mark(i + 1), mark(i + 2)];
      for (let n = 0; n < each; n++) {
        const t = n / each;
        fine.push([0, 1, 2].map((k) => curve(a, b, c, d, k as 0 | 1 | 2, t)) as Point);
      }
    }
    const far: number[] = [0];
    for (let i = 0; i < fine.length; i++) {
      const p = fine[i] ?? [0, 0, 0];
      const q = fine[(i + 1) % fine.length] ?? p;
      far.push((far[i] ?? 0) + Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]));
    }
    this.length = far[fine.length] ?? 0;
    this.count = Math.max(8, Math.round(this.length / step));
    this.at = new Float32Array(this.count * 3);
    let i = 0;
    for (let n = 0; n < this.count; n++) {
      const s = (n / this.count) * this.length;
      while ((far[i + 1] ?? Infinity) < s) i++;
      const from = far[i] ?? 0;
      const t = (s - from) / Math.max(1e-6, (far[i + 1] ?? from) - from);
      const p = fine[i] ?? [0, 0, 0];
      const q = fine[(i + 1) % fine.length] ?? p;
      for (const k of [0, 1, 2] as const) this.at[n * 3 + k] = p[k] + (q[k] - p[k]) * t;
    }
  }

  /**
   * Go round whatever has been built on it. Nobody who goes this way swerves for a wall that was not
   * there a moment ago: all of it bends, over some seconds. Said again in every frame.
   */
  heed(walls: Walls, room: Room, dt: number): void {
    if (this.told !== walls.version) {
      this.told = walls.version;
      this.want = walls.bend(this.at, room);
      if (walls.unseen === walls.version) this.led = this.want.slice();
      else this.led ??= new Float32Array(this.count * 2);
    }
    const { led, want } = this;
    if (!led || !want) return;
    const share = 1 - Math.exp(-0.5 * dt);
    let most = 0;
    for (let i = 0; i < led.length; i++) {
      const off = (want[i] ?? 0) - (led[i] ?? 0);
      if (off === 0) continue;
      most = Math.max(most, Math.abs(off));
      led[i] = (led[i] ?? 0) + off * share;
    }
    if (most > 0.01) return;
    this.want = null;
    // Straight again, all the way.
    if (led.every((off) => Math.abs(off) < 0.02)) this.led = null;
  }

  /** How far it is led aside at `s`, in metres. */
  aside(s: number): number {
    const { led, count, length } = this;
    if (!led) return 0;
    const i = Math.floor(((((s % length) + length) % length) / length) * count) % count;
    return Math.hypot(led[i * 2] ?? 0, led[i * 2 + 1] ?? 0);
  }

  /** The same thing as a way to go: how far it is led along x and along z. */
  swerve(s: number, out: [x: number, z: number]): [x: number, z: number] {
    const { led, count, length } = this;
    const n = ((((s % length) + length) % length) / length) * count;
    const i = Math.floor(n) % count;
    const [j, t] = [(i + 1) % count, n - Math.floor(n)];
    for (const k of [0, 1] as const)
      out[k] = led ? (led[i * 2 + k] ?? 0) * (1 - t) + (led[j * 2 + k] ?? 0) * t : 0;
    return out;
  }

  /** The point `s` metres along. Runs round for ever in both directions. */
  sample(s: number, out: Point): Point {
    const { at, count, length, led } = this;
    const n = ((((s % length) + length) % length) / length) * count;
    const i = Math.floor(n) % count;
    const j = (i + 1) % count;
    const t = n - Math.floor(n);
    for (const k of [0, 1, 2] as const) {
      const a = at[i * 3 + k] ?? 0;
      out[k] = a + ((at[j * 3 + k] ?? 0) - a) * t;
    }
    if (led) {
      out[0] += (led[i * 2] ?? 0) * (1 - t) + (led[j * 2] ?? 0) * t;
      out[2] += (led[i * 2 + 1] ?? 0) * (1 - t) + (led[j * 2 + 1] ?? 0) * t;
    }
    return out;
  }
}

/** Room for a swimmer, which can be anywhere that is not under the bed. */
export const swims = (sea: Pick<Sea, 'floor'>, girth: number, low: number, high: number): Room => ({
  ...{ girth, low, high },
  fits: (x, y, z) => (sea.floor(x, z, y + 12) ?? -Infinity) < y + low,
});

/** Room for a walker, for whom the bed must not rise or fall too much either. */
export const walks = (sea: Pick<Sea, 'floor'>, girth: number, high: number): Room => ({
  ...{ girth, high, low: 0 },
  fits: (x, y, z) => Math.abs((sea.floor(x, z, y + 5) ?? y) - y) < 2.5,
});

/** Where the way is led aside, the bed may be higher than it was. */
export function lift(sea: Sea, round: Round, s: number, at: Point, clear: number): void {
  if (round.aside(s) < 0.2) return;
  const bed = sea.floor(at[0], at[2], at[1] + 12);
  if (bed !== null) at[1] = Math.max(at[1], bed + clear);
}

function curve(a: Vec3, b: Vec3, c: Vec3, d: Vec3, k: 0 | 1 | 2, t: number): number {
  return (
    0.5 *
    (2 * b[k] +
      (c[k] - a[k]) * t +
      (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t +
      (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t)
  );
}
