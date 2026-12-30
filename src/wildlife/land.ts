import type { Vec3 } from '../contracts';
import { flatLength } from '../core/length';
import type { Drawn } from './herd';
import type { Mote } from './motes';
import type { Around } from './neighbours';
import type { Point } from './round';
import { clamp, Swing, veer, type Lamp, type Sea, type Visitor } from './sea';

export { veer };

/** The ways of living that belong on land or in the air. */
export type LandHabit =
  | 'burrows'
  | 'wades'
  | 'comes_with_rain'
  | 'soars'
  | 'swarms'
  | 'drifts'
  | 'stands_ground'
  | 'rings_rock';

/** A place in the content where some of one kind live. */
export interface Ground {
  readonly at: Vec3;
  readonly radius: number;
  readonly count: number;
}

/** What every animal knows about the land and the weather this frame. */
export interface Land {
  /** `near` is out in the open, where an animal can see them. */
  readonly visitor: Visitor;
  /** The weather and the other animals. */
  readonly around: Around;
  readonly lamps: readonly Lamp[];
  /** 0 by day, 1 at night. */
  readonly dark: number;
  /** Rain falling now, from 0 to 1. */
  readonly wet: number;
  readonly mist: number;
  /** 1 while the sun is low and still climbing. */
  readonly morning: number;
  /** How bad it is to be in the air, from 0 to 1. A front counts before it arrives. */
  readonly gale: number;
  /** From 0 to 1 through the lull before a storm, and 1 until the storm is over. */
  readonly omen: number;
  /** Which way the air is going, in metres a second. */
  readonly wind: Point;
  /** Seconds, for anything that sways. */
  readonly time: number;
  /** 1 for a moment on the shared beat. */
  readonly pulse: number;
  readonly still: boolean;
  /** Large fliers close enough to the ground to be afraid of. */
  readonly overhead: readonly Vec3[];
  /** The water beside it, with what has been built there or here, and who is known to whom. */
  readonly sea?: Pick<Sea, 'walls' | 'around' | 'visitor' | 'familiars'>;
  /**
   * Height of the ground, or null where nothing is loaded. In a cave there is more than one, so
   * whoever lives there asks for the highest that is not above `below`.
   */
  floor(x: number, z: number, below?: number): number | null;
  /** False where a rock, a wall or a home stands on the ground. */
  clear(x: number, z: number, below?: number): boolean;
  stir(kind: Mote, at: Vec3, push: Vec3, size: number, life: number): void;
}

/** The same scatter for the same number, from 0 to 1. */
export const chance = (n: number) => (((Math.sin(n * 12.9898) * 43758.5453) % 1) + 1) % 1;

/** Move `from` towards `to`, by a share that does not depend on the length of a frame. */
export const settle = (from: number, to: number, rate: number, dt: number) =>
  from + (to - from) * (1 - Math.exp(-rate * dt));

export const flat = (a: Vec3, b: Vec3) => flatLength(a[0] - b[0], a[2] - b[2]);

/** Small feet want dry ground above the reach of the waves. */
const DRY = 0.35;
const STEEP = 0.8;
/** Ground this far over an animal's feet is a roof to it, and not somewhere to stand. */
export const OVERHEAD = 2.2;
/** Ways round something, nearest to straight on first. */
const WAYS = [0, 0.6, -0.6, 1.2, -1.2, 1.9, -1.9, 2.7, -2.7];

/** All that a walker asks of the ground, on land or at the bottom of the sea. */
export type Footing = Pick<Land, 'floor' | 'clear'>;

export function standable(
  land: Footing,
  x: number,
  z: number,
  from: number,
  far: number,
  dry = DRY,
): boolean {
  const y = land.floor(x, z, from + OVERHEAD);
  return (
    y !== null &&
    y > dry &&
    Math.abs(y - from) <= STEEP * far + 0.06 &&
    land.clear(x, z, from + OVERHEAD)
  );
}

/** One animal on foot. It goes round whatever is in the way, and lies along the slope it is on. */
export class Walker {
  readonly position: Point = [0, 0, 0];
  readonly nose: Point = [0, 0, 1];
  heading = 0;
  speed = 0;
  roll = 0;
  beat = 0;
  /** How much of its longest stride it takes, from 0 to 1. */
  gait = 0;
  /** How far round it is bent into a turn, in radians from end to end. */
  bend = 0;
  /** How far it tips up as it sets off, and down as it pulls up. */
  rise = 0;
  private readonly swing = new Swing();
  private turned = false;
  private side = 1;
  private last = 0;
  private before = 0;

  /** The lowest that it goes. Those that live under water are given a depth instead. */
  constructor(private readonly dry = DRY) {}

  place(at: Vec3, heading = this.heading): void {
    for (const k of [0, 1, 2] as const) this.position[k] = at[k];
    this.heading = this.last = heading;
    this.swing.speed = 0;
    this.speed = this.before = this.gait = this.bend = this.rise = 0;
  }

  /**
   * Take the steps that this frame's way needs, once it has been walked. `reach` is half of its
   * longest stride in metres, which it takes from `full` metres a second. Each foot stands for the
   * share `ground` of a step, and does not slip while it does. It steps round on the spot as well.
   */
  step(dt: number, reach: number, full: number, ground = 0.6): void {
    if (dt <= 0) return;
    this.turned = false;
    const round = veer(this.last, this.heading) / dt;
    this.last = this.heading;
    const going = Math.max(this.speed, Math.min(0.5 * full, Math.abs(round) * reach));
    // In no hurry, its steps are shorter and there are fewer of them.
    this.gait = settle(this.gait, Math.sqrt(clamp(going / full)), 12, dt);
    this.beat += (dt * Math.PI * ground * going) / (reach * Math.max(0.15, this.gait));
    this.beat %= Math.PI * 2000;
    this.bend = settle(this.bend, clamp(round * 0.18, -0.9, 0.9), 9, dt);
    const gain = (this.speed - this.before) / dt / Math.max(0.5, full);
    this.before = this.speed;
    this.rise = settle(this.rise, clamp(0.05 * gain, -0.22, 0.22), 9, dt);
  }

  /** Turn towards a heading, by gathering way. */
  steer(want: number, dt: number, rate: number): void {
    this.heading += this.swing.ease(veer(this.heading, want), rate, dt);
    this.turned = true;
  }

  /** Look that way and no other, whatever turn it was in. */
  keep(heading: number): void {
    this.heading = heading;
    this.swing.speed = 0;
  }

  /** Turn on the spot to look at something. */
  face(at: Vec3, dt: number, rate = 5): void {
    const want = Math.atan2(at[0] - this.position[0], at[2] - this.position[2]);
    this.steer(want, dt, rate);
  }

  /** Go towards `goal`. False when there is no way on from here. */
  walk(land: Footing, dt: number, goal: Vec3, pace: number, turn = 9): boolean {
    const { position: p, dry } = this;
    const far = flat(p, goal);
    const want = Math.atan2(goal[0] - p[0], goal[2] - p[2]);
    const look = Math.min(far + 0.05, 0.3 + 0.12 * pace);
    let way: number | null = null;
    for (const by of WAYS) {
      const course = want + by * this.side;
      const [x, z] = [p[0] + Math.sin(course) * look, p[2] + Math.cos(course) * look];
      if (!standable(land, x, z, p[1], look, dry)) continue;
      way = course;
      // Keep going round the same side of it.
      if (by < 0) this.side = -this.side;
      break;
    }
    if (way === null) {
      this.halt(dt);
      return false;
    }
    const off = veer(this.heading, way);
    this.steer(way, dt, turn);
    // It slows down to turn, and to arrive.
    const goes = Math.min(pace, far * 6) * clamp(1.25 - Math.abs(off), 0.15);
    this.speed = settle(this.speed, goes, 14, dt);
    const step = Math.min(this.speed * dt, far);
    const x = p[0] + Math.sin(this.heading) * step;
    const z = p[2] + Math.cos(this.heading) * step;
    if (standable(land, x, z, p[1], step, dry)) {
      p[0] = x;
      p[2] = z;
    }
    return true;
  }

  /** As it is drawn. It leans with the ground, the other way round from how a swimmer banks. */
  stood(position: Vec3 = this.position): Drawn {
    const { nose, roll, beat, bend, rise } = this;
    return { position, nose, roll: -roll, beat, bend, rise };
  }

  halt(dt: number): void {
    this.speed = settle(this.speed, 0, 18, dt);
    // With nothing more to turn to, it comes out of the turn that it was in.
    if (this.turned) return;
    this.heading += this.swing.speed * dt;
    this.swing.rest(12, dt);
  }

  /** Sit on the ground, pitched and leaning as it is. `rear` lifts the nose, in radians. */
  lie(land: Pick<Land, 'floor'>, half: number, rear = 0): void {
    const { position: p, nose, heading } = this;
    const sin = Math.sin(heading);
    const cos = Math.cos(heading);
    const roof = p[1] + OVERHEAD;
    const here = land.floor(p[0], p[2], roof) ?? p[1];
    const at = (along: number, across: number) =>
      land.floor(p[0] + sin * along + cos * across, p[2] + cos * along - sin * across, roof) ??
      here;
    const climb = Math.atan2(at(half, 0) - at(-half, 0), 2 * half) + rear;
    this.roll = Math.atan2(at(0, half) - at(0, -half), 2 * half);
    p[1] = here;
    nose[0] = sin * Math.cos(climb);
    nose[1] = Math.sin(climb);
    nose[2] = cos * Math.cos(climb);
  }
}
