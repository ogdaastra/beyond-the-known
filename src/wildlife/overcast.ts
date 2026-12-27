import type { Vec3 } from '../contracts';
import type { Room } from '../core/walls';
import type { Ball } from './bulk';
import { WING } from './giant-bodies';
import { settle } from './land';
import { lift, swims, type Point, type Round } from './round';
import { apart, clamp, ease, type Sea } from './sea';

const { cos, hypot, max, min, PI, sin } = Math;
/** Metres a second along its round. */
export const PACE = 2.6;
const FAR = 150;
/** Where it finds something to eat it turns over and over: how many times, over how many metres. */
const TURNS = 2;
const SPAN = 96;
const RADIUS = 6.5;

/**
 * Twenty-two metres wide, and it flies its round close under the surface, so what somebody notices is
 * that it gets dark. Where a bloom hangs in its way it goes head over heels through the top of it. It
 * takes no notice of anybody.
 */
export class Overcast {
  readonly position: Point = [0, 0, 0];
  readonly nose: Point = [0, 0, 1];
  readonly top: Point = [0, 1, 0];
  /** Where its voice comes out. */
  readonly mouth: Point = [0, 0, 0];
  beat = 0;
  far = Infinity;
  /** 1 while it feeds. */
  feeds = 0;
  /** From one wing to the other, for the shadow. */
  readonly across: readonly [Point, Point, Point] = [
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
  ];
  readonly balls: readonly Ball[] = [0, 0.32, -0.32, 0.62, -0.62].map((_, i) => ({
    at: [0, 0, 0] as Point,
    girth: [2, 1.5, 1.5, 1, 1][i] ?? 1,
  }));
  flare = 0;
  /** It has its part in something, and no other call to make. */
  sings = false;
  private room: Room | null = null;
  /** In the middle of its turns, or on its way past them. */
  private turning = false;
  private passes = false;
  private readonly spot: Point = [0, 0, 0];
  private readonly meals: readonly number[];
  private readonly ahead: Point = [0, 0, 0];

  constructor(
    private readonly round: Round,
    private readonly start: number,
    blooms: readonly Vec3[] = [],
  ) {
    const spot: Point = [0, 0, 0];
    this.meals = blooms.flatMap((bloom) => {
      let [best, least] = [0, 45];
      for (let s = 0; s < round.length; s += 2) {
        round.sample(s, spot);
        const far = hypot(spot[0] - bloom[0], spot[2] - bloom[2]);
        if (far < least) [best, least] = [s, far];
      }
      return least < 45 ? [best] : [];
    });
  }

  /** Where it is, however far off. */
  get whereabouts(): Vec3 {
    return this.position;
  }

  /** How far through its turns it is at `s`: 0 before them, 1 after, and null anywhere else. */
  meal(s: number): number | null {
    const { length } = this.round;
    for (const at of this.meals) {
      const off = ((((s - at + SPAN / 2) % length) + length) % length) / SPAN;
      if (off < 1) return off;
    }
    return null;
  }

  update(sea: Sea, dt: number, hour: number, eye: Vec3): void {
    const { position: p, nose, top, round, ahead, across, balls, spot } = this;
    const s = this.start + hour * PACE;
    round.heed(sea.walls, (this.room ??= swims(sea, WING + 0.6, -3, 3)), dt);
    round.sample(s, p);
    lift(sea, round, s, p, 4);
    if (hypot(p[0] - eye[0], p[2] - eye[2]) > FAR) {
      this.far = Infinity;
      return;
    }
    round.sample(s + 6, ahead);
    const long = max(0.01, apart(ahead, p));
    for (const k of [0, 1, 2] as const) nose[k] = (ahead[k] - p[k]) / long;
    top[0] = top[2] = 0;
    top[1] = 1;
    let meal = this.meal(s);
    // No room to turn over in above somebody's roof. Once it has begun it goes on with it.
    if (meal === null) this.passes = false;
    else {
      if (!this.turning) {
        spot[0] = p[0];
        spot[1] = p[1] - RADIUS;
        spot[2] = p[2];
        this.passes = sea.walls.holds(spot, RADIUS + WING);
      }
      if (this.passes) meal = null;
    }
    this.turning = meal !== null;
    this.feeds = settle(this.feeds, meal === null ? 0 : 1, 0.8, dt);
    if (meal !== null) {
      const a = ease(meal, 0, 1) * TURNS * PI * 2;
      const [c, d] = [cos(a), sin(a)];
      const [x, , z] = nose;
      const flat = max(0.01, hypot(x, z));
      const [ux, uz] = [x / flat, z / flat];
      // Down and round, because there is no room for it above.
      p[0] += ux * RADIUS * d;
      p[1] -= RADIUS * (1 - c);
      p[2] += uz * RADIUS * d;
      nose[0] = ux * c;
      nose[1] = -d;
      nose[2] = uz * c;
      top[0] = ux * d;
      top[1] = c;
      top[2] = uz * d;
    }
    if (!sea.still) this.beat = (this.beat + dt * (0.95 + 0.5 * this.feeds)) % (PI * 2000);
    const side: Vec3 = [
      top[1] * nose[2] - top[2] * nose[1],
      top[2] * nose[0] - top[0] * nose[2],
      top[0] * nose[1] - top[1] * nose[0],
    ];
    across.forEach((spot, i) => {
      for (const k of [0, 1, 2] as const) spot[k] = p[k] + side[k] * (i - 1) * WING * 0.62;
    });
    for (const k of [0, 1, 2] as const) this.mouth[k] = p[k] + nose[k] * 3;
    let least = Infinity;
    balls.forEach(({ at }, i) => {
      const out = [0, 0.32, -0.32, 0.62, -0.62][i] ?? 0;
      const spot = at as Point;
      for (const k of [0, 1, 2] as const) spot[k] = p[k] + side[k] * out * WING;
      least = min(least, apart(spot, eye));
    });
    this.far = least;
  }

  /** How much of the day it takes away from somebody at `at`, from 0 to 1. */
  shades(at: Vec3): number {
    const { position: p } = this;
    return at[1] > p[1]
      ? 0
      : clamp(1 - (hypot(at[0] - p[0], at[2] - p[2]) - 5) / 8) * (1 - ease(p[1] - at[1], 12, 40));
  }
}

/** Write a matrix for something that may be the wrong way up. */
export function lay(
  out: Float32Array,
  slot: number,
  [x, y, z]: Vec3,
  nose: Vec3,
  top: Vec3,
  size = 1,
): void {
  const o = slot * 16;
  const side = [
    top[1] * nose[2] - top[2] * nose[1],
    top[2] * nose[0] - top[0] * nose[2],
    top[0] * nose[1] - top[1] * nose[0],
  ] as const;
  const long = max(1e-4, hypot(...side));
  const [a, b, c] = [side[0] / long, side[1] / long, side[2] / long];
  // Square to both of the others, however it was given.
  const up = [
    nose[1] * c - nose[2] * b,
    nose[2] * a - nose[0] * c,
    nose[0] * b - nose[1] * a,
  ] as const;
  out.set([a * size, b * size, c * size, 0], o);
  out.set([up[0] * size, up[1] * size, up[2] * size, 0], o + 4);
  out.set([nose[0] * size, nose[1] * size, nose[2] * size, 0], o + 8);
  out.set([x, y, z, 1], o + 12);
}
