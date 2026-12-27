import type { Vec3 } from '../contracts';
import { settle } from './land';
import type { Point } from './round';
import { apart, type Sea } from './sea';

const { cos, sin } = Math;
const AXES = [0, 1, 2] as const;
/** Metres a second that it sinks, and that it lies above the bed. */
const SINKS = 0.34;
const RESTS = 0.02;
/** Metres from which nobody is coming back for it. */
const LOST = 60;

/** What there is to be given, who draws it, and where it goes when it is taken. */
export interface Presents {
  /** The last of them is the animal's own. */
  readonly all: readonly string[];
  /** Draw it here in this frame. Nothing is drawn when it is null. */
  show(item: string | null, at: Vec3, nose: Vec3): void;
  /** False if they have no room for it. */
  take(item: string): boolean;
  dispose?(): void;
}

/** The one thing that an animal is bringing to somebody, or has put down for them. */
export class Present {
  item: string | null = null;
  /** The number of whoever brought it. */
  by = 0;
  readonly position: Point = [0, 0, 0];
  readonly nose: Point = [0, 0, 1];
  /** It has been let go. */
  loose = false;
  /** Told of one that nobody came for, once they are far away. */
  left: ((item: string, at: Vec3) => void) | null = null;
  private lies = false;
  private age = 0;

  /** Somebody has it, and says where it is in every frame. */
  carry(item: string, by: number, [x, y, z]: Vec3, nose: Vec3): void {
    Object.assign(this, { item, by, loose: false, lies: false, age: 0 });
    [this.position[0], this.position[1], this.position[2]] = [x, y, z];
    for (const k of AXES) this.nose[k] = nose[k];
  }

  drop(): void {
    this.loose = !!this.item;
  }

  clear(): void {
    this.item = null;
    this.loose = this.lies = false;
  }

  /** It comes down as slowly as anything so small, and waits where it lands. */
  update(sea: Sea, dt: number, eye: Vec3): void {
    if (!this.loose) return;
    const { position: p, nose } = this;
    if (apart(p, eye) > LOST) {
      if (this.item) this.left?.(this.item, p);
      this.clear();
      return;
    }
    if (this.lies) {
      nose[1] = settle(nose[1], 0, 6, dt);
      return;
    }
    this.age += dt;
    p[0] += 0.07 * sin(this.age * 2.1) * dt;
    p[1] -= SINKS * dt;
    p[2] += 0.07 * cos(this.age * 1.7) * dt;
    nose[1] = settle(nose[1], 0.5 * sin(this.age * 1.9), 3, dt);
    const bed = sea.floor(p[0], p[2], p[1] + 1);
    if (sea.walls.holds(p)) this.lies = true;
    if (bed === null || p[1] > bed + RESTS) return;
    p[1] = bed + RESTS;
    this.lies = true;
  }
}
