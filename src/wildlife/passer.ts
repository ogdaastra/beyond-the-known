import type { Vec3 } from '../contracts';
import type { Pane } from '../core/panes';
import type { Ball } from './bulk';
import { REACH } from './giant-bodies';
import { settle } from './land';
import type { Point } from './round';
import { apart, clamp, ease, type Sea } from './sea';
import { JOINTS } from './skin';

const { abs, floor, max, min } = Math;
const AXES = [0, 1, 2] as const;

/** Metres of its way to either side of the window. */
const HALF = 42;
/** From the wall to the middle of it, and the least that any part of it leaves to anything. */
const OFF = 2.05;
const LEAST = 1.35;
/** Metres over the bed, and under the surface. */
const OVER = 1.9;
const UNDER = 2.4;
/** Metres that it climbs along the way at most. */
const CLIMBS = 9;
/** Metres from its nose back to its eye, and from its middle up to it. */
const EYE = { back: 1.25, up: 0.33 } as const;
/** How far it swings out from the wall on either side of the window, for every metre along it. */
const SWINGS = [0.35, 0.7, 1.15] as const;

/** A large body, as far as whoever draws it has to know. */
export interface Lying {
  /** Joints from the nose back. */
  readonly spine: readonly Point[];
  readonly beat: number;
  readonly push: number;
  readonly fold: number;
  readonly gape: number;
  readonly run: number;
  readonly anger: number;
  readonly balls: readonly Ball[];
}

/**
 * Something far too large to look in at a window, that does. It comes along the wall with its lamps
 * out and stops with one eye at the glass. When it has seen who lives there it goes on, and all the
 * rest of it goes by.
 */
export class Passer implements Lying {
  readonly spine: readonly Point[] = Array.from({ length: JOINTS }, (): Point => [0, 0, 0]);
  readonly balls: readonly Ball[] = [1, 3, 5, 7, 9].map((joint, i) => ({
    at: this.spine[joint] ?? [0, 0, 0],
    girth: [0.8, 0.95, 0.9, 0.7, 0.5][i] ?? 0.6,
  }));
  /** Its eye on the side of the window. */
  readonly eye: Point = [0, 0, 0];
  beat = 0;
  push = 0.2;
  readonly fold = 1;
  gape = 0.05;
  run = 0;
  anger = 0;
  gone = false;
  /** Set for the one frame in which it lets go of a look. */
  parts = false;
  /** Seconds that it has looked in, and that somebody has looked back. */
  looked = 0;
  met = 0;
  /** Metres of its way that are behind its nose, and how fast it goes. */
  private along = JOINTS * REACH;
  private speed = 3;
  /** Where along it the window is. */
  private readonly stop: number;
  private readonly marks: readonly number[];

  private constructor(private readonly way: readonly Vec3[]) {
    const marks = [0];
    for (let i = 1; i < way.length; i++) marks.push((marks[i - 1] ?? 0) + gapOf(way, i));
    this.marks = marks;
    this.stop = (marks[(way.length - 1) / 2] ?? 0) + EYE.back;
    this.lie();
  }

  /** The way that it would take past a window, or null if there is no room for it. */
  static at(sea: Sea, pane: Pane, side: number): Passer | null {
    for (const swing of SWINGS) {
      const way = lead(sea, pane, side, swing);
      if (way) return new Passer(way);
    }
    return null;
  }

  /** Whether there is still room for it, once somebody has built something. */
  fits(sea: Sea): boolean {
    return this.way.every((at) => open(sea, at));
  }

  private on(metres: number, out: Point): Point {
    const { way, marks } = this;
    let i = clamp(floor(metres), 0, way.length - 2);
    while (i > 0 && (marks[i] ?? 0) > metres) i--;
    while (i < way.length - 2 && (marks[i + 1] ?? 0) < metres) i++;
    const [a, b] = [way[i], way[i + 1]];
    const [from = 0, to = 1] = [marks[i], marks[i + 1]];
    const t = clamp((metres - from) / max(1e-3, to - from));
    if (a && b) for (const k of AXES) out[k] = a[k] + (b[k] - a[k]) * t;
    return out;
  }

  /** All of it lies along the way that it came. */
  private lie(): void {
    this.spine.forEach((joint, i) => this.on(this.along - i * REACH, joint));
    this.on(this.along - EYE.back, this.eye)[1] += EYE.up;
  }

  /** `seen` is whether somebody looks back at it. `alone` is once there is nobody in the room. */
  update(dt: number, seen: boolean, alone: boolean): void {
    this.parts = false;
    const left = this.stop - this.along;
    let want = 2.6;
    if (this.looked >= 0 && !alone) {
      // Slower and slower, until it is there.
      want = clamp(left * 0.55, 0, 3.4);
      if (left < 0.12) {
        this.looked += dt;
        if (seen) this.met += dt;
        if (this.met > 2.8 || this.looked > 9) {
          this.looked = -1;
          this.parts = true;
        }
      }
    }
    if (alone) want = 7;
    this.speed = settle(this.speed, want, want < this.speed ? 4 : 0.7, dt);
    this.along += this.speed * dt;
    const past = this.looked < 0;
    this.anger = settle(this.anger, past ? 0.75 : 0.1, 0.8, dt);
    this.run = (this.run + dt * (past ? 0.9 : 0.3)) % 1;
    this.push = settle(this.push, clamp(this.speed * 0.16), 2, dt);
    this.gape = settle(this.gape, past ? 0.16 : 0.05, 2, dt);
    this.beat = (this.beat + dt * (0.7 + 0.7 * this.speed)) % 6283.2;
    this.lie();
    if (this.along > (this.marks.at(-1) ?? 0)) this.gone = true;
  }
}

const gapOf = (way: readonly Vec3[], i: number): number => {
  const [a, b] = [way[i - 1], way[i]];
  return a && b ? apart(a, b) : 0;
};

/** Open water on every side of it, with no rock overhead. */
function open(sea: Sea, at: Vec3): boolean {
  const [x, y, z] = at;
  const top = sea.floor(x, z);
  return top !== null && top < y - LEAST && y < -UNDER && sea.walls.gap(at, LEAST) >= LEAST;
}

function lead(sea: Sea, { at, out }: Pane, side: number, swing: number): Vec3[] | null {
  const level = at[1] - EYE.up;
  const spots: Vec3[] = [];
  for (let s = -HALF; s <= HALF; s++) {
    const far = abs(s);
    // Straight past the window, and then away from the wall in a wide curve.
    const bow = max(0, far - 3) ** 2 / (max(0, far - 3) + 7);
    const off = OFF + swing * bow;
    const by = s * side;
    const [x, z] = [at[0] + out[0] * off - out[1] * by, at[2] + out[1] * off + out[0] * by];
    const bed = sea.floor(x, z);
    if (bed === null) return null;
    spots.push([x, far < 4 ? level : max(level, bed + OVER), z]);
  }
  // It rises over whatever is in its way long before it is there.
  const wide = 5;
  const over = spots.map((_, i) => {
    let high = -Infinity;
    for (let k = -wide; k <= wide; k++) high = max(high, spots[i + k]?.[1] ?? -Infinity);
    return high;
  });
  const way = spots.map(([x, y, z], i): Vec3 => {
    let [sum, count] = [0, 0];
    for (let k = max(0, i - wide); k <= min(over.length - 1, i + wide); k++, count++)
      sum += over[k] ?? y;
    const share = ease(abs(i - HALF), 3, 12);
    return [x, level + (sum / count - level) * share, z];
  });
  return way.every((spot) => spot[1] < level + CLIMBS && open(sea, spot)) ? way : null;
}
