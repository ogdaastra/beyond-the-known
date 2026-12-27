import type { Vec3 } from '../contracts';
import { NECK } from './deep-bodies';
import { chance, flat, settle, veer, type Ground } from './land';
import type { Point } from './round';
import { apart, clamp, Swing } from './sea';

const { atan2, cos, PI, sin, sqrt } = Math;
/** Metres a second at which a call reaches a group of them, and at which it then goes through it. */
const CARRIES = 120;
const PASSES = 7;

/** A call that is still on its way through the water. */
export interface Call {
  readonly from: Vec3;
  /** On the clock that everything keeps. */
  readonly at: number;
  readonly answered: boolean;
}

/**
 * Stands on long legs in the ooze, by the dozen, and does nothing but listen. All of them are turned
 * to the great one, wherever that is. When a call reaches one, it bows. So a call can be seen to pass.
 */
export class Listener {
  readonly position: Point = [0, 0, 0];
  readonly nose: Point = [0, 0, 1];
  readonly roll = 0;
  readonly size: number;
  beat: number;
  bow = 0;
  /** 0 is its whole height, and 1 is down on its knees. */
  fold = 0;
  /** How far up it looks, in radians. */
  pitch = 0;
  light = 0.2;
  seated = false;
  private heading: number;
  private readonly swing = new Swing();

  constructor(
    readonly ground: Ground,
    readonly index: number,
  ) {
    this.beat = index * 1.1;
    this.heading = index * 2.1;
    this.size = 0.8 + 0.42 * chance(index * 2.3);
  }

  settle(floor: (x: number, z: number, below: number) => number | null): boolean {
    const { ground, index, position: p } = this;
    const n = index % ground.count;
    // Together, but not in any order: some stand close, and one or two by themselves.
    const turn = index * 2.39996 + 1.3 * (chance(index * 5.1) - 0.5);
    const out = ground.radius * sqrt((n + 0.4) / ground.count) * (0.62 + 0.5 * chance(index * 3.7));
    const x = ground.at[0] + sin(turn) * out;
    const z = ground.at[2] + cos(turn) * out;
    const y = floor(x, z, ground.at[1] + 5);
    if (y === null) return false;
    p[0] = x;
    p[1] = y;
    p[2] = z;
    return (this.seated = true);
  }

  update(dt: number, seconds: number, eye: Vec3, source: Vec3, call: Call | null): void {
    const { position: p, nose, size } = this;
    const want = atan2(source[0] - p[0], source[2] - p[2]);
    this.heading += this.swing.ease(veer(this.heading, want), 0.5, dt);
    nose[0] = sin(this.heading);
    nose[2] = cos(this.heading);
    const rise = source[1] - p[1] - NECK * size;
    this.pitch = settle(this.pitch, clamp(atan2(rise, flat(p, source)), -0.35, 1.25), 0.7, dt);
    let bow = 0;
    if (call) {
      const whole = apart(this.ground.at, call.from);
      const late = Math.min(5, whole / CARRIES) + (apart(p, call.from) - whole) / PASSES;
      const since = seconds - call.at - late;
      const long = call.answered ? 7 : 3.4;
      if (since > 0 && since < long) bow = sin(PI * Math.min(1, since / long)) ** 0.6;
    }
    this.bow = settle(this.bow, bow, 4, dt);
    this.light = 0.18 + 1.3 * this.bow;
    // It makes itself small for anybody who comes right up to it, and does not go away.
    const near = Math.hypot(p[0] - eye[0], p[1] + 1.2 - eye[1], p[2] - eye[2]);
    this.fold = settle(this.fold, near < (this.fold > 0.5 ? 4.6 : 2.8) ? 1 : 0, 1.7, dt);
    this.beat = (this.beat + dt * 0.55) % (PI * 200);
  }
}
