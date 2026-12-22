import type { Vec3 } from '../contracts';

export type Point = [number, number, number];

/** A closed course through the sea, measured along its length. */
export class Round {
  readonly length: number;
  private readonly at: Float32Array;
  private readonly count: number;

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

  /** The point `s` metres along. Runs round for ever in both directions. */
  sample(s: number, out: Point): Point {
    const { at, count, length } = this;
    const n = ((((s % length) + length) % length) / length) * count;
    const i = Math.floor(n) % count;
    const j = (i + 1) % count;
    const t = n - Math.floor(n);
    for (const k of [0, 1, 2] as const) {
      const a = at[i * 3 + k] ?? 0;
      out[k] = a + ((at[j * 3 + k] ?? 0) - a) * t;
    }
    return out;
  }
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
