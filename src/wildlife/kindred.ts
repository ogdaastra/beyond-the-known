import type { Vec3 } from '../contracts';
import { Countenance } from './countenance';
import { chance } from './land';
import { lengthAt } from './piggyback-body';
import type { Point } from './round';
import { apart, ease, Rover, type Sea } from './sea';
import { uneven } from '../core/uneven';

const { cos, hypot, min, sin } = Math;
const AXES = [0, 1, 2] as const;

/** Metres from somebody at which they stop, and from which they come. */
const STOPS = 24;
const FROM = 62;
/** Seconds between two calls, and how long they wait for an answer. */
const CALLS = 11;
const PATIENCE = 160;
/** How far off they are when nobody can see them any more. */
export const GONE = 78;

/** One that grew up out there. */
class Wild {
  readonly rover: Rover;
  private readonly looks = new Countenance();
  readonly mien = this.looks.mien;
  readonly face = this.looks.face;
  light = 0.5;
  private readonly goal: Point = [0, 0, 0];

  constructor(readonly seed: number) {
    const long = lengthAt(1);
    this.rover = new Rover(0.12 + 0.13 * long, 0.16 + 0.12 * long, {
      ...{ girth: 0.06 + 0.115 * long, fore: 0.38 * long, aft: 0.45 * long },
    });
  }

  update(sea: Sea, dt: number, to: Vec3, pace: number, looks: Vec3): void {
    const { rover, goal } = this;
    for (const k of AXES) goal[k] = to[k];
    rover.swim(sea, dt, goal, pace, 1.1, looks, 0.8);
    rover.stroke(dt, 0.9, 0.5);
    this.looks.hold(sea, dt, rover, looks, {
      ...{ plumes: 0.35, paws: 0, shut: 0, tilt: 0, watches: true, fond: true },
    });
  }
}

/** Two of the same kind that have come for one that somebody raised. The second carries a small one. */
export class Kindred {
  readonly all: readonly Wild[];
  /** Between them. Somewhere to go to. */
  readonly middle: Point = [0, 0, 0];
  private readonly spot: Point = [0, 0, 0];
  private readonly away: Point = [0, 0, 1];
  private since = 0;
  private calls = 3;
  leaves = false;
  /** They are out of sight, and that is the end of it. */
  over = false;
  /** One of them calls now. */
  voice: Wild | null = null;

  private constructor(seed: number) {
    this.all = [new Wild(chance(seed * 3.1 + 1)), new Wild(chance(seed * 5.3 + 2))];
  }

  /** Out of the haze ahead of somebody, or null where there is no room for them. */
  static from(sea: Sea, eye: Vec3, front: Vec3, seed: number): Kindred | null {
    const one = new Kindred(seed);
    for (const by of [0, 0.7, -0.7, 1.5, -1.5]) {
      const [c, s] = [cos(by), sin(by)];
      const [x, z] = [front[0] * c - front[2] * s, front[0] * s + front[2] * c];
      const at = (far: number): Point | null => {
        const [px, pz] = [eye[0] + x * far, eye[2] + z * far];
        const bed = sea.floor(px, pz, eye[1] + 9);
        if (bed === null || bed > -7) return null;
        const y = min(-3.5, Math.max(eye[1] + 0.5, bed + 3.2));
        return Math.abs(y - eye[1]) > 14 ? null : [px, y, pz];
      };
      const [far, half, near] = [at(FROM), at(0.5 * (FROM + STOPS)), at(STOPS)];
      if (!far || !near || !half) continue;
      for (const k of AXES) one.middle[k] = near[k];
      one.away[0] = x;
      one.away[2] = z;
      one.all.forEach(({ rover }, i) => {
        rover.position[0] = far[0] - z * (i ? 4 : -4);
        rover.position[1] = far[1] + (i ? 1.4 : 0);
        rover.position[2] = far[2] + x * (i ? 4 : -4);
        rover.nose[0] = -x;
        rover.nose[1] = 0;
        rover.nose[2] = -z;
      });
      return one;
    }
    return null;
  }

  /** `young` is the one that they have come for, and `eye` whoever is with it. */
  update(sea: Sea, dt: number, eye: Vec3, young: Vec3): void {
    const { all, middle, spot, away } = this;
    this.since += dt;
    this.voice = null;
    this.calls -= dt;
    if (this.since > PATIENCE) this.leaves = true;
    if (this.leaves) for (const k of [0, 2] as const) middle[k] += away[k] * 3.2 * dt;
    if (this.calls < 0 && !this.leaves) {
      this.calls = CALLS + 5 * chance(sea.time);
      this.voice = all[chance(sea.time * 1.7) < 0.5 ? 0 : 1] ?? null;
    }
    let least = Infinity;
    all.forEach((one, i) => {
      const a = this.since * 0.14 + i * Math.PI;
      spot[0] = middle[0] + 4.5 * sin(a);
      spot[1] = middle[1] + 0.9 * sin(this.since * 0.31 + i * 2) + (i ? 1.2 : 0);
      spot[2] = middle[2] + 4.5 * cos(a);
      const off = apart(one.rover.position, spot);
      const pace = this.leaves ? 3.4 : min(4.2, 0.5 + 0.35 * off);
      one.update(sea, dt, spot, pace, young);
      one.light = 0.5 + 0.5 * ease(uneven(sea.time * 0.9 + i), 0.4, 1);
      least = min(least, hypot(...AXES.map((k) => one.rover.position[k] - eye[k])));
    });
    this.over = this.leaves && least > GONE;
  }
}
