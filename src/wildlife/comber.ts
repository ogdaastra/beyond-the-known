import type { Vec3 } from '../contracts';
import { Familiar } from './familiar';
import { chance, flat, settle, veer, Walker, type Footing, type Ground } from './land';
import type { Point } from './round';

const { cos, max, min, PI, sin, sqrt } = Math;
/** Metres from the middle at which it is under the falling sand, and is carried down again. */
const TOP = 11;
const PACE = 0.42;
/** Its place is worked out on every third frame, because it is slow and there are many of them. */
const SHARE = 3;

export type ComberMood = 'climbing' | 'holding' | 'sliding' | 'hiding';

/**
 * Walks up a heap of sand that is always coming down. Whenever the water draws the sand from under
 * it, it lies flat and holds on. None has ever come to the top. It hides from haste, and not from
 * people.
 */
export class Comber {
  readonly walker = new Walker(-Infinity);
  mood: ComberMood = 'climbing';
  /** 0 is up on its feet, and 1 is flat in the sand. */
  dug = 0;
  /** Set for one frame, when somebody sends it under. */
  hid = false;
  seated = false;
  /** What it makes of the explorer. Whoever looks after it may know better. */
  familiar = new Familiar();
  private wait = 0;
  private owed: number;
  private readonly goal: Point = [0, 0, 0];

  constructor(
    readonly ground: Ground,
    readonly index: number,
  ) {
    this.owed = (index % SHARE) / 60;
  }

  private place(land: Footing): boolean {
    const { at, radius } = this.ground;
    const turn = this.index * 2.39996;
    const out = TOP + 3 + (radius - TOP - 3) * sqrt(chance(this.index * 3.3));
    const x = at[0] + sin(turn) * out;
    const z = at[2] + cos(turn) * out;
    const y = land.floor(x, z, at[1] + 4);
    if (y === null) return false;
    this.walker.place([x, y, z], turn + PI);
    return true;
  }

  /** `pull` is how hard the water draws now. `haste` is how fast somebody goes, in metres a second. */
  update(land: Footing, dt: number, pull: number, eye: Vec3, haste: number): void {
    this.hid = false;
    if (!this.seated) {
      this.seated = this.place(land);
      return;
    }
    const { walker, goal, ground, index } = this;
    const p = walker.position;
    this.wait -= dt;
    const near = max(flat(p, eye), Math.abs(p[1] - eye[1]) - 1.5);
    const { known } = this.familiar;
    this.familiar.meets(near);
    if (near < (2.2 + 1.1 * min(4, haste)) * (1 - 0.6 * known) && haste > 1.1 + 1.3 * known) {
      if (this.mood !== 'hiding') this.hid = true;
      this.mood = 'hiding';
      this.wait = 4 + 3 * chance(index);
    } else if (this.mood === 'hiding') {
      if (this.wait <= 0) this.mood = 'climbing';
    } else if (this.mood === 'sliding') {
      if (flat(p, ground.at) > ground.radius || this.wait <= 0) this.mood = 'climbing';
    } else if (flat(p, ground.at) < TOP) {
      this.mood = 'sliding';
      this.wait = 26;
    } else this.mood = pull > 0.25 ? 'holding' : 'climbing';
    const down = this.mood === 'holding' || this.mood === 'hiding';
    this.dug = settle(this.dug, down ? 1 : this.mood === 'sliding' ? 0.55 : 0, down ? 4 : 1.6, dt);

    this.owed += dt;
    if (down) walker.halt(dt);
    else if (Math.round(this.owed / max(1e-4, dt)) >= SHARE || this.owed > 0.09) {
      const turn = Math.atan2(p[0] - ground.at[0], p[2] - ground.at[2]);
      const sliding = this.mood === 'sliding';
      const out = sliding ? ground.radius + 4 : 0;
      goal[0] = ground.at[0] + sin(turn + 0.5 * sin(index + p[0] * 0.09)) * out;
      goal[2] = ground.at[2] + cos(turn + 0.5 * sin(index + p[0] * 0.09)) * out;
      const { heading } = walker;
      const step = this.owed;
      if (sliding) {
        // The sand takes it round at once. It has no way of its own to gather.
        const lee = Math.atan2(goal[0] - p[0], goal[2] - p[2]);
        walker.keep(settle(heading, heading + veer(heading, lee), 3, step));
      }
      const went = walker.walk(
        land,
        step,
        goal,
        sliding ? 2.2 : PACE * (0.8 + 0.4 * chance(index)),
        3,
      );
      // Carried down, it still looks the way that it means to go.
      if (sliding) walker.keep(heading);
      if (!went && !sliding) this.mood = 'sliding';
      walker.lie(land, 0.32);
      this.owed = 0;
    }
    walker.step(dt, 0.13, 0.5, 0.56);
  }
}
