import type { Vec3 } from '../contracts';
import type { Point } from './round';
import { clamp, ease } from './sea';
import { uneven } from '../core/uneven';

const { abs, cos, exp, floor: down, hypot, max, min, PI, sin } = Math;

/** Joints of the old one, and metres from one to the next. The flukes reach past the last of its bones. */
export const LINKS = 21;
export const SPACING = 2;
/** From its lips to its tail. */
export const LENGTH = 36;
/** Where its fore fins are rooted: how far out, how far up, and how far back. */
export const SHOULDER = [2.5, -1.1, -9.6] as const;
/** Metres round which it goes while it sings, and seconds that one round takes. */
export const RADIUS = 23;
export const ROUND = 170;

/** The joint over its heart, which is the heaviest part of it. */
const HEART = 7;
/** Seconds over which it loses its way. */
const GLIDES = 6;

/** Half as wide as its trunk is so far back, the lowest it goes, and the highest. */
export const GIRTHS: readonly (readonly [back: number, half: number, low: number, high: number])[] =
  [
    [0, 0.03, -0.36, -0.3],
    [0.06, 0.62, -0.62, -0.04],
    [0.25, 1.1, -0.86, 0.16],
    [0.7, 1.75, -1.15, 0.45],
    [2, 2.35, -1.5, 0.85],
    [4, 2.6, -1.85, 1.35],
    [6, 2.7, -2.25, 1.8],
    [8, 3.05, -2.65, 2.35],
    [10.5, 3.55, -3.05, 2.85],
    [13.5, 3.8, -3.25, 3.1],
    [16.5, 3.65, -3.1, 3.0],
    [19.5, 3.05, -2.55, 2.6],
    [22.5, 2.2, -1.85, 2.0],
    [25.5, 1.45, -1.25, 1.4],
    [28.5, 0.92, -0.82, 0.95],
    [31.5, 0.6, -0.52, 0.6],
    [34, 0.42, -0.32, 0.36],
    [36, 0.2, -0.12, 0.14],
  ];

/** Half its width, its lowest and its highest, this far back from its lips. */
export function girthAt(back: number): readonly [half: number, low: number, high: number] {
  for (let i = 1; i < GIRTHS.length; i++) {
    const [a, b] = [GIRTHS[i - 1], GIRTHS[i]];
    if (!a || !b || back > b[0]) continue;
    const t = clamp((back - a[0]) / (b[0] - a[0]));
    const s = t * t * (3 - 2 * t) * 0.5 + t * 0.5;
    const at = (k: 1 | 2 | 3) => a[k] + (b[k] - a[k]) * s;
    return [at(1), at(2), at(3)];
  }
  return [0.2, -0.12, 0.14];
}

const point = (): Point => [0, 0, 0];
const unit = (v: Point): Point => {
  const long = max(1e-6, hypot(v[0], v[1], v[2]));
  for (const k of [0, 1, 2] as const) v[k] /= long;
  return v;
};
const cross = (a: Vec3, b: Vec3, out: Point): Point => {
  const [x, y, z] = [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
  [out[0], out[1], out[2]] = [x, y, z];
  return out;
};

type Floor = (x: number, z: number, below?: number) => number | null;

/** Where it lies in the end, and with its head which way. */
export interface Berth {
  readonly at: Vec3;
  readonly heading: number;
}

/** From where it falls, and past whom. */
export interface Fall extends Berth {
  /** The middle of the round that it was on, and how far round that it had got. */
  readonly from: Vec3;
  readonly turn: number;
  /** A place to go by on the way down, a little to one side of somebody. */
  readonly past: Vec3 | null;
  /** Seconds from the end of the song until it is on the bed. */
  readonly takes: number;
}

/** Seconds after its chest is on the bed until its head and its tail are. */
export const SETTLES = 7;

/**
 * How it lies in the water: a line along its back, which way is left at each joint, and how far its
 * fins are raised. The graphics card lays its skin along this (`elder-body.ts`), and `lay` does the
 * same sums for whoever has to know where a part of it is.
 */
export class Pose {
  readonly spine: readonly Point[] = Array.from({ length: LINKS }, point);
  readonly sides: readonly Point[] = Array.from({ length: LINKS }, point);
  /** Angles of its fore fins at the root and at the tip, first on its left. Up is more. */
  readonly fins: [number, number, number, number] = [0, 0, 0, 0];
  /** How far the ends of its tail hang behind the rest of it, up or down. */
  tail = 0;
  /** How it hung there when the water let go of it. */
  private held: {
    readonly high: readonly number[];
    readonly sides: readonly Vec3[];
    readonly fins: readonly number[];
    readonly tail: number;
  } | null = null;
  private readonly fore = point();
  private readonly mid = point();
  private readonly flank = point();
  private readonly top = point();

  /** Alive, and on its round. `turn` is how far round, in radians, and `beat` its long slow stroke. */
  swims([x, y, z]: Vec3, turn: number, beat: number, tired: number): void {
    for (let i = 0; i < LINKS; i++) {
      const back = i * SPACING;
      const at = turn - back / RADIUS;
      const joint = this.spine[i];
      const side = this.sides[i];
      if (!joint || !side) continue;
      const wave = (0.9 - 0.45 * tired) * (back / LENGTH) ** 2 * sin(beat - back * 0.13);
      joint[0] = x + RADIUS * sin(at);
      joint[1] = y + wave - tired * 1.1 * (back / LENGTH - 0.4) ** 2 * 4;
      joint[2] = z + RADIUS * cos(at);
      // Banked into the turn, and more the more tired it is.
      const lean = 0.2 + 0.12 * tired * (1 + 0.6 * sin(beat * 0.31));
      side[0] = -sin(at) * cos(lean);
      side[1] = -sin(lean);
      side[2] = -cos(at) * cos(lean);
    }
    const row = (0.5 - 0.2 * tired) * sin(beat * 0.5);
    const late = (0.55 - 0.2 * tired) * sin(beat * 0.5 - 0.9);
    this.fins[0] = this.fins[2] = row - 0.05 - 0.12 * tired;
    this.fins[1] = this.fins[3] = late - 0.1 - 0.2 * tired;
    this.tail = (0.7 - 0.35 * tired) * cos(beat - LENGTH * 0.13);
  }

  /** Its last stroke is over, and it falls from how it is now. */
  lets(): void {
    const heart = this.spine[HEART]?.[1] ?? 0;
    this.held = {
      high: this.spine.map(([, y]) => y - heart),
      sides: this.sides.map((side): Vec3 => [...side]),
      fins: [...this.fins],
      tail: this.tail,
    };
  }

  /** On its way down, so many seconds after its last note. */
  falls(fall: Fall, seconds: number, floor: Floor): void {
    const { from, turn, past, takes, at, heading } = fall;
    const { held } = this;
    const t = clamp(seconds / takes);
    // It hangs there for a moment before the water lets it go, and then goes down at one pace.
    const drop = clamp((t * t) / (t + 0.055) / (1 / 1.055));
    const round = turn - (HEART * SPACING) / RADIUS;
    // The way that it was going, and by the shorter way round to the way that it will lie.
    const facing = round + PI / 2;
    // It glides on for as long as there is any way left on it.
    const glide = GLIDES * ((RADIUS * 2 * PI) / ROUND) * (1 - exp(-seconds / GLIDES));
    const start = [
      from[0] + RADIUS * sin(round) + glide * sin(facing),
      from[1],
      from[2] + RADIUS * cos(round) + glide * cos(facing),
    ] as const;
    const veers = Math.atan2(sin(heading - facing), cos(heading - facing));
    const way = facing + veers * ease(t, 0.02, 0.96);
    const [fx, fz] = [sin(way), cos(way)];
    // Its chest is the heaviest part of it, so all of it is told from there.
    let cx = start[0] + (at[0] - start[0]) * ease(drop, 0, 0.94);
    let cz = start[2] + (at[2] - start[2]) * ease(drop, 0, 0.94);
    const bed = this.rests(floor, at, heading, HEART);
    const cy = start[1] + (bed - start[1]) * drop;
    if (past) {
      const near = clamp((past[1] - start[1]) / min(-1, bed - start[1]), 0.12, 0.8);
      // As near to them as this at their depth, and on its own way again well before the bed.
      const by = exp(-(((drop - near) / 0.24) ** 2)) * ease(drop, 0, 0.1) * (1 - ease(drop, 0.8, 0.97)); // prettier-ignore
      cx += (past[0] - cx) * by;
      cz += (past[2] - cz) * by;
    }
    const limp = ease(t, 0, 0.16);
    const lands = max(0, seconds - takes);
    // It goes over onto its side, further than one would think, and most of the way back again.
    const over = 1.15 * ease(t, 0.05, 0.42) * (1 - 0.86 * ease(t, 0.55, 0.98)) + 0.05;
    for (let i = 0; i < LINKS; i++) {
      const joint = this.spine[i];
      const side = this.sides[i];
      if (!joint || !side) continue;
      const back = (i - HEART) * SPACING;
      const share = back / LENGTH;
      // From the bow of its round to a limp one: what is light trails behind, which is up.
      const bent = 1 - limp;
      const curl = back / RADIUS;
      const [ax, az] = [RADIUS * (1 - cos(curl)) * bent, RADIUS * sin(curl) * bent + back * (1 - bent)]; // prettier-ignore
      const sway =
        limp * (1 - ease(t, 0.86, 1)) * 1.6 * share * uneven(seconds * 0.21 + share * 2.4);
      const x = cx - fx * az - fz * (sway - ax);
      const z = cz - fz * az + fx * (sway - ax);
      const trail = limp * (11 * share * share + 1.2 * share) + (held?.high[i] ?? 0) * (1 - limp);
      const rest = this.rests(floor, [x, at[1], z], heading, i, true);
      // The chest is down first. Its head and its tail come after, and neither of them bounces.
      const later = SETTLES * min(1, abs(share) * 1.9);
      const lie = ease(lands, 0.15 * later, max(0.6, later));
      const y = cy + trail;
      joint[0] = x;
      joint[1] = max(rest, y + (rest - y) * lie);
      joint[2] = z;
      const [wx, wy, wz] = held?.sides[i] ?? [fz, 0, -fx];
      side[0] = wx + (fz * cos(over) - wx) * limp;
      side[1] = wy + (-sin(over) - wy) * limp;
      side[2] = wz + (-fx * cos(over) - wz) * limp;
    }
    // Its fins stream up behind it, and come down over the bed last of all.
    const laid = ease(lands, 1, SETTLES * 1.1);
    const up = limp * (1 - laid);
    const flutter = 0.1 * up * uneven(seconds * 0.5);
    const set = (k: 0 | 1 | 2 | 3, high: number, low: number) => {
      this.fins[k] = (held?.fins[k] ?? 0) * (1 - limp) + high * up + low * laid * limp;
    };
    set(0, 0.75 + flutter, LAID[0] + over);
    set(1, 1.25 + 1.6 * flutter, LAID[1] + over);
    set(2, 0.5 - flutter, LAID[0] - over);
    set(3, 1.0 - 1.6 * flutter, LAID[1] - over);
    this.tail = (held?.tail ?? 0) * (1 - limp) + 0.9 * up - 0.25 * laid;
  }

  /** On the bed, for good. */
  lies(berth: Berth, floor: Floor): void {
    this.falls({ ...berth, from: [0, 0, 0], turn: 0, past: null, takes: 1 }, 1e6, floor);
  }

  /** How high its back is over the bed there, so that its belly has sunk in a little. */
  private rests(floor: Floor, at: Vec3, heading: number, i: number, here = false): number {
    const back = here ? 0 : (i - HEART) * SPACING;
    const [x, z] = [at[0] - sin(heading) * back, at[2] - cos(heading) * back];
    const [half, low] = girthAt(i * SPACING);
    const [sx, sz] = [cos(heading) * half * 0.5, -sin(heading) * half * 0.5];
    const deep = at[1] + 12;
    const [a, b, c] = [
      floor(x, z, deep) ?? at[1],
      floor(x + sx, z + sz, deep) ?? at[1],
      floor(x - sx, z - sz, deep) ?? at[1],
    ];
    return max(a, (a + b + c) / 3) - low - 0.12 - 0.08 * half;
  }

  /**
   * Where a point of its body at rest is now. `along` is how far out on a fore fin it is, or 0 for the
   * trunk. The same sums as in `elderFrame`.
   */
  lay(at: Vec3, along: number, out: Point): Point {
    const { spine, fore, mid, flank, top, fins } = this;
    let [x, y] = at;
    if (along > 0) {
      const left = x >= 0;
      const [root, tip] = left ? [fins[0], fins[1]] : [fins[2], fins[3]];
      const lean = root + (tip - root) * along;
      const part = 0.5 * (lean - root);
      const px = abs(x) - SHOULDER[0];
      const py = y - SHOULDER[1];
      const far = px * (1 - (part * part) / 6);
      x = (left ? 1 : -1) * (SHOULDER[0] + far * cos(root + part) - py * sin(lean));
      y = SHOULDER[1] + far * sin(root + part) + py * cos(lean);
    }
    const s = max(0, -at[2] / SPACING);
    const i = down(s);
    const t = s - i;
    const joint = (n: number) => spine[clamp(n, 0, LINKS - 1)] ?? mid;
    const [a, b, c, d] = [joint(i - 1), joint(i), joint(i + 1), joint(i + 2)];
    const beside = (n: number) => this.sides[clamp(n, 0, LINKS - 1)] ?? mid;
    const [l, r] = [beside(i), beside(i + 1)];
    for (const k of [0, 1, 2] as const) {
      const p = 2 * a[k] - 5 * b[k] + 4 * c[k] - d[k];
      const q = 3 * b[k] - a[k] - 3 * c[k] + d[k];
      mid[k] = 0.5 * (2 * b[k] + (c[k] - a[k]) * t + p * t * t + q * t * t * t);
      fore[k] = -(c[k] - a[k] + 2 * p * t + 3 * q * t * t);
      flank[k] = l[k] + (r[k] - l[k]) * t;
    }
    unit(fore);
    unit(cross(fore, flank, top));
    cross(top, fore, flank);
    const ahead = max(0, at[2]);
    for (const k of [0, 1, 2] as const)
      out[k] = mid[k] + flank[k] * x + top[k] * y + fore[k] * ahead;
    return out;
  }
}

/** The fins of one that lies on the bed: down from the shoulder, and then flat. */
const LAID = [-0.42, 0.16] as const;
