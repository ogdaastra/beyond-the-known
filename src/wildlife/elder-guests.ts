import { DoubleSide, type BufferGeometry } from 'three';
import type { Vec3 } from '../contracts';
import { girthAt, type Pose } from './elder-pose';
import { bump, dye, Flesh, flowing, soft } from './flesh';
import type { Herd, Look } from './herd';
import type { Point } from './round';
import { apart, ease } from './sea';
import { furl, hide, swim } from './skin';

type Triple = readonly [number, number, number];
const { cos, exp, hypot, max, min, PI, sin } = Math;
const TURN = PI * 2;
/** The same scatter for the same number, from 0 to 1. */
const chance = (n: number) => (((sin(n * 12.9898) * 43758.5453) % 1) + 1) % 1;

/** An eel as long as somebody is tall, blind, with a round mouth and a skin that is too large for it. */
function clearer(): BufferGeometry {
  const rings = flowing(
    [
      { z: 0.9, half: 0.03, low: -0.035, high: 0.02 },
      { z: 0.885, half: 0.062, low: -0.066, high: 0.046 },
      { z: 0.82, half: 0.078, low: -0.08, high: 0.066 },
      { z: 0.6, half: 0.088, low: -0.09, high: 0.082 },
      { z: 0.2, half: 0.094, low: -0.096, high: 0.092 },
      { z: -0.25, half: 0.08, low: -0.086, high: 0.084 },
      { z: -0.6, half: 0.05, low: -0.08, high: 0.082 },
      { z: -0.85, half: 0.022, low: -0.06, high: 0.066 },
      { z: -0.98, half: 0.004, low: -0.012, high: 0.014 },
    ],
    0.036,
  );
  const flesh = new Flesh().loft(rings, 14, (_x, _y, z, around) => {
    // Loose folds, a mouth like a wound, and a row of pores where its slime comes from.
    const fold = 0.5 + 0.5 * sin(z * 74 + 2 * sin(around * 3));
    const back = dye(0xf2d3cc, 0xb893a0, soft(around, -0.3, 0.8));
    const mouth = soft(z, 0.86, 0.895);
    const pore = bump(around, -0.55, 0.12) * (0.5 + 0.5 * cos(z * 90));
    return [dye(dye(dye(back, 0x7a5a66, 0.3 * fold), 0x7c1f2c, mouth), 0xf0e4dc, 0.7 * pore), 0.05];
  });
  // Six short feelers round its mouth.
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TURN + 0.3;
    const [c, s] = [cos(a), sin(a)];
    flesh.tube(
      [0, 1, 2, 3].map((n): Triple => {
        const t = n / 3;
        return [
          c * (0.045 + 0.06 * t),
          s * (0.045 + 0.05 * t) - 0.01,
          0.87 + 0.075 * t - 0.03 * t * t,
        ];
      }),
      (t) => 0.0125 * (1 - 0.75 * t),
      ...[5, 0],
      (t) => [dye(0xb08e94, 0xf2dfd6, t)],
    );
  }
  return flesh.build();
}

/** A tuft of arms on a stalk, like a paintbrush that somebody has dipped in light. */
function tenant(): BufferGeometry {
  const flesh = new Flesh().turned(
    [
      [0.17, 0.034],
      [0.13, 0.027],
      [0.05, 0.022],
      [0, 0.033],
      [-0.03, 0.05],
    ],
    7,
    (_x, y) => [dye(0x6a4038, 0xd9b79a, soft(y, 0, 0.16)), 0.12 * soft(y, 0.08, 0.17)],
  );
  const arms = 13;
  for (let i = 0; i < arms; i++) {
    const a = i * 2.39996;
    const out = 0.05 + 0.15 * ((i + 0.5) / arms) ** 0.7;
    const high = 0.44 - 0.6 * out + 0.03 * sin(i * 5.1);
    const [c, s] = [cos(a), sin(a)];
    flesh.tube(
      Array.from({ length: 6 }, (_, n): Triple => {
        const t = n / 5;
        const r = 0.016 + out * t ** 1.5;
        return [c * r, 0.15 + high * sin(t * PI * 0.5), s * r];
      }),
      (t) => 0.0135 * (1 - 0.55 * t) + 0.012 * soft(t, 0.8, 0.98),
      ...[4, i],
      (t) => [dye(0xa8492f, 0xffdf9c, soft(t, 0.35, 0.95)), 0.1 + 1.5 * soft(t, 0.62, 1)],
    );
  }
  return flesh.build();
}

export const guestLooks = {
  empties_rooms: {
    name: 'elder-clearer',
    body: clearer,
    hide: {
      name: 'clearer',
      frame: swim(0.9, 1.88, 0.15, 5.2, { head: 0.42 }),
      ...{ marks: 17, depth: 0.3, glow: 0xffd9c0 },
    },
    material: () => hide(0.36),
  },
  sits_on_bones: {
    name: 'elder-tenant',
    body: tenant,
    hide: { name: 'tenant', frame: furl, marks: 22, depth: 0.2, glow: 0xffc476 },
    material: () => {
      const material = hide(0.7);
      material.side = DoubleSide;
      return material;
    },
  },
} as const satisfies Record<string, Look>;

/** The most there are of them. */
export const CLEARERS = 18;
export const TENANTS = 230;

interface Hole {
  readonly at: Point;
  readonly out: Point;
}
interface Eel {
  hole: number;
  next: number;
  /** How far it is on its way from one to the next, from 0 to 1, or -1 while it is at work. */
  way: number;
  waits: number;
  /** How far in it is: 0 with only its mouth on it, 1 with nothing left to see. */
  deep: number;
  beat: number;
  readonly size: number;
  readonly at: Point;
  readonly nose: Point;
}

/**
 * Those that clear it out. Each has its head in a hole, and now and then goes and finds another one.
 * All of them are gone into it at once when somebody makes a sudden movement.
 */
export class Clearers {
  readonly all: readonly Eel[] = Array.from({ length: CLEARERS }, (_, i) => ({
    ...{ hole: i, next: i, way: -1, waits: 4 + 16 * chance(i), deep: 0.2, beat: i * 1.7 },
    ...{ size: 1.1 + 0.4 * chance(i * 5), at: [0, 0, 0] as Point, nose: [0, 0, 1] as Point },
  }));
  /** One of them is pulling at something just now. */
  tugs: Vec3 | null = null;
  private readonly holes: Hole[] = [];
  private scared = 0;
  private quiet = 3;

  /** Where they can get in: low on its flanks and along its belly, all the way back to its tail. */
  settle(pose: Pose): void {
    this.holes.length = 0;
    const [skin, over]: [Point, Point] = [
      [0, 0, 0],
      [0, 0, 0],
    ];
    for (let i = 0; i < CLEARERS + 14; i++) {
      const back = 5 + 23 * ((i * 0.618034) % 1);
      const side = i % 2 ? 1 : -1;
      const turn = -0.42 + 1.25 * chance(i * 3.3);
      const [half, low, high] = girthAt(back);
      const [x, y] = [side * cos(turn), sin(turn)];
      const [mid, tall] = [(low + high) / 2, (high - low) / 2];
      pose.lay([x * half * 0.97, mid + y * tall * 0.97, -back], 0, skin);
      pose.lay([x * (half + 1), mid + y * (tall + 1), -back], 0, over);
      const out: Point = [over[0] - skin[0], over[1] - skin[1], over[2] - skin[2]];
      const long = max(1e-4, hypot(...out));
      this.holes.push({ at: [...skin], out: [out[0] / long, out[1] / long, out[2] / long] });
    }
  }

  /** `share` of them are there. `fright` is where somebody just moved in a hurry. */
  update(dt: number, share: number, fright: Vec3 | null): number {
    const { holes, all } = this;
    this.tugs = null;
    if (!holes.length) return 0;
    const count = Math.round(CLEARERS * share);
    this.scared = max(0, this.scared - dt);
    if (fright) this.scared = 5;
    this.quiet -= dt;
    for (const [i, eel] of all.entries()) {
      if (i >= count) break;
      const from = holes[eel.hole];
      const to = holes[eel.next];
      if (!from || !to) continue;
      const hides = this.scared > 0.3 * chance(i * 7);
      if (eel.way < 0) {
        eel.deep +=
          ((hides ? 1.15 : 0.16 + 0.12 * sin(eel.beat * 0.37)) - eel.deep) *
          min(1, dt * (hides ? 7 : 0.8));
        eel.beat = (eel.beat + dt * (hides ? 9 : 3.4)) % 6283;
        eel.waits -= dt * (hides ? 0 : 1);
        const into = (0.9 - 1.8 * eel.deep) * eel.size;
        for (const k of [0, 1, 2] as const) {
          eel.at[k] = from.at[k] + from.out[k] * into;
          eel.nose[k] = -from.out[k];
        }
        if (this.quiet <= 0 && !hides) {
          this.tugs = eel.at;
          this.quiet = 3.5 + 5 * chance(eel.beat);
        }
        if (eel.waits > 0) continue;
        eel.next = Math.floor(chance(eel.beat) * holes.length);
        eel.waits = 9 + 17 * chance(eel.beat + 1);
        // Nobody goes where somebody else is, or right through to the other side.
        const there = holes[eel.next];
        const taken = all.some((one, n) => n !== i && n < count && one.next === eel.next);
        if (taken || !there || dot(there.out, from.out) < 0.1 || apart(there.at, from.at) < 0.8)
          eel.next = eel.hole;
        else eel.way = 0;
        continue;
      }
      const long = apart(from.at, to.at) + 2.4;
      eel.way = min(1, eel.way + (dt * (hides ? 2.2 : 0.9)) / long);
      eel.beat = (eel.beat + dt * (hides ? 14 : 8)) % 6283;
      arc(from, to, eel.way, eel.at);
      arc(from, to, min(1, eel.way + 0.02), eel.nose);
      const on = eel.way < 0.98 ? 1 : 0;
      for (const k of [0, 1, 2] as const) eel.nose[k] = on ? eel.nose[k] - eel.at[k] : -to.out[k];
      // Out backwards, round in the open, and in again head first.
      const back = 1 - ease(eel.way, 0, 0.16);
      for (const k of [0, 1, 2] as const) {
        const far = max(1e-5, on ? 0.02 * long : 1);
        const in1 = ease(eel.way, 0.8, 1);
        const way = (eel.nose[k] / far) * (1 - back) - from.out[k] * back * 1.4;
        eel.nose[k] = way * (1 - in1) - to.out[k] * in1;
      }
      const wide = max(1e-4, hypot(...eel.nose));
      for (const k of [0, 1, 2] as const) eel.nose[k] /= wide;
      if (eel.way < 1) continue;
      eel.hole = eel.next;
      eel.way = -1;
      eel.deep = 0;
    }
    return count;
  }

  draw(herd: Herd, count: number, eye: Vec3, look: (at: Vec3, nose: Vec3) => void): void {
    for (let i = 0; i < count; i++) {
      const eel = this.all[i];
      if (!eel) continue;
      const { at: position, nose, beat, way, deep, size } = eel;
      // Whatever is still outside hangs down from there, and swings.
      const hangs = way < 0 ? 1 - Math.abs(nose[1]) : 0;
      herd.put(
        i,
        {
          ...{ position, nose, beat, roll: 0, push: way < 0 ? 0.6 + 0.3 * deep : 0.9 },
          bend: hangs * 0.7 * sin(beat * 0.23 + i),
          rise: -0.95 * hangs,
        },
        1,
        0,
        size,
      );
      if (deep < 0.8) look(position, nose);
    }
    herd.show(count, eye);
  }
}

const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** Out of one hole, round over the skin, and to the next. */
function arc(from: Hole, to: Hole, t: number, out: Point): void {
  const s = t * t * (3 - 2 * t);
  const off = 0.9 + 1.1 * sin(t * PI) - 0.4 * ease(t, 0.8, 1);
  for (const k of [0, 1, 2] as const)
    out[k] =
      from.at[k] + (to.at[k] - from.at[k]) * s + (from.out[k] * (1 - s) + to.out[k] * s) * off;
}

/** A place on its bones, and which way is out of them there. */
export interface Seat {
  readonly at: Vec3;
  readonly out: Vec3;
  /** How far back along it that is: 0 at its lips and 1 at its tail. */
  readonly along: number;
}

/** Those that settle on the bones. They burn with the light that it had. */
export class SittingTenants {
  private seats: readonly Seat[] = [];
  private readonly open = new Float32Array(TENANTS);
  private readonly shut = new Float32Array(TENANTS);
  private readonly sizes = new Float32Array(TENANTS);

  settle(seats: readonly Seat[]): void {
    this.seats = seats.slice(0, TENANTS);
    this.open.fill(1);
    this.sizes.fill(-1);
  }

  /**
   * `share` of them have come by now. A slow swell of light goes from its tail to its head, as its
   * own did, and comes again after as long as there was between two phrases.
   */
  draw(
    herd: Herd,
    dt: number,
    time: number,
    share: number,
    dark: number,
    hand: Vec3 | null,
    eye: Vec3,
    look: (at: Vec3, size: number) => void,
  ): void {
    const { seats, open, shut, sizes } = this;
    let count = 0;
    const pass = 1.5 - ((time / 26) % 1) * 2.4;
    for (const [i, { at, out, along }] of seats.entries()) {
      const grown = ease(share * 1.25 - i / TENANTS, 0, 0.25);
      if (grown <= 0) break;
      if (hand && apart(at, hand) < 1.25) shut[i] = 2.5 + 2 * chance(i);
      const left = (shut[i] = max(0, (shut[i] ?? 0) - dt));
      const was = open[i] ?? 1;
      const now = (open[i] =
        was + ((left > 0 ? 0.05 : 1) - was) * (1 - exp(-dt * (left > 0 ? 9 : 0.8))));
      const size = grown * (0.6 + 0.75 * chance(i * 2.9));
      if (sizes[i] !== size) {
        sizes[i] = size;
        stand(herd.matrices, i, at, out, size, i * 2.4);
      }
      const swell = exp(-(((along - pass) / 0.13) ** 2));
      herd.live.setXYZ(
        i,
        i * 1.9,
        (0.12 + 0.6 * dark + 1.5 * dark * swell) * (0.2 + 0.8 * now),
        now,
      );
      if (apart(at, eye) < 7) look(at, size);
      count = i + 1;
    }
    herd.show(count, eye);
  }
}

/** Writes a matrix for something that stands on a slope, `out` from it, turned by `turn`. */
function stand(to: Float32Array, slot: number, at: Vec3, out: Vec3, size: number, turn: number) {
  const [x, y, z] = out;
  // Any line square to that will do to begin with.
  const [ax, ay, az] = Math.abs(y) < 0.9 ? [z, 0, -x] : [0, -z, y];
  const long = max(1e-4, hypot(ax, ay, az));
  const [ux, uy, uz] = [ax / long, ay / long, az / long];
  const [vx, vy, vz] = [uy * z - uz * y, uz * x - ux * z, ux * y - uy * x];
  const [c, s] = [cos(turn) * size, sin(turn) * size];
  to.set(
    [
      ...[ux * c + vx * s, uy * c + vy * s, uz * c + vz * s, 0],
      ...[x * size, y * size, z * size, 0],
      ...[vx * c - ux * s, vy * c - uy * s, vz * c - uz * s, 0],
      ...[at[0], at[1], at[2], 1],
    ],
    slot * 16,
  );
}

/**
 * So many places all over what has been laid out on the bed, in the order in which they are taken.
 * `points` are its corners, three to a face, and `along` says how far back each of those is.
 */
export function seatsOn(
  points: ArrayLike<number>,
  faces: ArrayLike<number>,
  along: (corner: number) => number,
  from: Vec3,
  low: (x: number, z: number) => number,
): Seat[] {
  const corner = (i: number): Triple => [
    points[i * 3] ?? 0,
    points[i * 3 + 1] ?? 0,
    points[i * 3 + 2] ?? 0,
  ];
  const all: (Seat & { readonly luck: number })[] = [];
  let owed = 0;
  for (let i = 0; i + 2 < faces.length; i += 3) {
    const [ia, ib, ic] = [faces[i] ?? 0, faces[i + 1] ?? 0, faces[i + 2] ?? 0];
    const [a, b, c] = [corner(ia), corner(ib), corner(ic)];
    const [ux, uy, uz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const [vx, vy, vz] = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const out: Triple = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    const wide = hypot(...out);
    if (wide < 1e-6 || out[1] / wide < -0.55) continue;
    for (owed += wide * 2.4; owed >= 1; owed--) {
      let [s, t] = [chance(i + owed), chance(i * 1.7 + owed)];
      if (s + t > 1) [s, t] = [1 - s, 1 - t];
      const at: Triple = [
        from[0] + a[0] + ux * s + vx * t,
        from[1] + a[1] + uy * s + vy * t,
        from[2] + a[2] + uz * s + vz * t,
      ];
      if (at[1] < low(at[0], at[2]) + 0.35) continue;
      all.push({
        at,
        out: [out[0] / wide, out[1] / wide, out[2] / wide],
        along: along(ia),
        luck: chance(i * 0.37 + owed),
      });
    }
  }
  return all.sort((a, b) => a.luck - b.luck).slice(0, TENANTS);
}
