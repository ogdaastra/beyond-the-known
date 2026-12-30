import type { LargeBody, Looming, Vec3 } from '../contracts';
import { girth } from './bodies';
import { SPACING } from './colossus';
import { uneven } from '../core/uneven';
import type { Point } from './round';
import { JOINTS } from './skin';

const { atan2, cos, hypot, max, min, PI, sin } = Math;
const clamp = (value: number) => max(0, min(1, value));
const ease = (value: number, from: number, to: number) => {
  const t = clamp((value - from) / (to - from));
  return t * t * (3 - 2 * t);
};

/** Metres between two points of the way that it has come, and how many of them are kept. */
const STEP = 0.5;
const KEEPS = JOINTS * SPACING + 12;
/** Metres from its nose to the place where it stops, when it is first there. */
const FROM = 54;
/** Metres from its back to somebody whom it goes by, which leaves a little water beside its flippers. */
export const BESIDE = 8.4;
/** Metres before the line beside them at which its nose stops. The ear is behind that. */
const SHORT = 1.5;
/** Metres that it needs to turn. */
const TURNS = 7;
/** Metres from the nose to somebody it is curious about, and how fast it comes that near. */
export const NEAREST = 4.6;
const NOSES = 0.6;
/** Seconds of silence after which it has heard enough of nothing. */
export const SILENT = 6;
/** Seconds after which it gives up on somebody who never holds their breath. */
export const PATIENCE = 45;
/** What is as near as this many metres is pushed aside, from the nose back. */
const CLEAR = [3.6, 4.4, 6, 7.6] as const;

/** Metres by which its head and its neck lean over to them. */
const NODS = [0.9, 0.35, 0.08] as const;

/** Height of the bed at a place, or null where there is no ground. */
export type Bed = (x: number, z: number) => number | null;
export type PasserMood = 'away' | 'comes' | 'listens' | 'turns' | 'goes';
/** Which way it swims, as radians on XZ, and on which side of them: 1 is to the right of its way. */
export interface Lane {
  readonly way: number;
  readonly side: 1 | -1;
  /** 0 is all the water that it wants, and more is worse. */
  readonly tight: number;
}

/** Water that it needs under the surface. */
const DEEP = 6.6;

/**
 * The best way past somebody: over deep water, and out of what they look at. `sight` is the way that
 * they look, on XZ.
 */
export function laneBy(eye: Vec3, sight: readonly [x: number, z: number], bed: Bed): Lane {
  let best: Lane = { way: 0, side: 1, tight: Infinity };
  let least = Infinity;
  for (let i = 0; i < 24; i++) {
    const way = (i * PI) / 12;
    const [ux, uz] = [cos(way), sin(way)];
    for (const side of [1, -1] as const) {
      let tight = 0;
      for (let along = -48; along <= 48; along += 4) {
        const [x, z] = [
          eye[0] + ux * along - side * uz * BESIDE,
          eye[2] + uz * along + side * ux * BESIDE,
        ];
        const lacks = max(0, (bed(x, z) ?? -99) + DEEP);
        // What is further off than they can see is only heard.
        tight = max(tight, lacks * (1 - 0.75 * ease(Math.abs(along), 12, 34)));
      }
      const ahead = ux * sight[0] + uz * sight[1];
      const beside = side * (ux * sight[1] - uz * sight[0]);
      // From behind them, and then on the side that they do not look to.
      const worth = 3 * tight - 1.2 * ahead + 0.5 * beside;
      if (worth >= least) continue;
      least = worth;
      best = { way, side, tight };
    }
  }
  return best;
}

/** The way that a nose has come. The points of it lie STEP apart, but for the last one, which is the nose. */
class Track {
  private points: Point[] = [];
  /** Metres from the nose to the point before it. */
  private tip = 0;
  /** Metres that are still too few to be worth a move. */
  private left = 0;

  lay(points: Point[]): void {
    this.points = points;
    this.tip = STEP;
    this.left = 0;
  }
  get nose(): Point | undefined {
    return this.points[this.points.length - 1];
  }
  /** Which way the last of it goes. */
  get course(): number {
    const [a, b] = [this.points[this.points.length - 5], this.nose];
    return a && b ? atan2(b[2] - a[2], b[0] - a[0]) : 0;
  }

  /** Where it was so many metres ago. */
  at(back: number, out: Point): void {
    const { points, tip } = this;
    const before = points.length - 2;
    const on = back < tip ? before + 1 - back / max(1e-3, tip) : before - (back - tip) / STEP;
    const i = max(0, min(before, Math.floor(on)));
    const [a, b] = [points[i], points[i + 1]];
    if (!a || !b) return;
    const t = clamp(on - i);
    for (const k of [0, 1, 2] as const) out[k] = a[k] + (b[k] - a[k]) * t;
  }

  ahead(course: number, metres: number, height: number): void {
    this.left += metres;
    const { points, nose } = this;
    const before = points[points.length - 2];
    if (!nose || !before || this.left < 0.004) return;
    const next: Point = [
      nose[0] + cos(course) * this.left,
      nose[1] + (height - nose[1]) * min(1, 0.12 * this.left),
      nose[2] + sin(course) * this.left,
    ];
    this.left = 0;
    this.tip = hypot(next[0] - before[0], next[2] - before[2]);
    points[points.length - 1] = next;
    if (this.tip < STEP) return;
    const t = STEP / this.tip;
    const whole = before.map((v, k) => v + ((next[k] ?? v) - v) * t) as Point;
    this.tip -= STEP;
    points.splice(-1, 1, whole, next);
    const spare = points.length - Math.ceil((KEEPS + 8) / STEP);
    if (spare > 0) points.splice(0, spare);
  }

  /** Back out the way that it came. */
  astern(metres: number): void {
    const nose: Point = [0, 0, 0];
    this.at(metres, nose);
    this.tip -= metres;
    while (this.tip <= 0) {
      this.points.pop();
      this.tip += STEP;
    }
    this.points[this.points.length - 1] = nose;
  }
}

/**
 * One of the largest, on its way past somebody. It stops beside them and listens. Whoever breathes
 * draws its nose nearer, and whoever does not is water like any other, so it moves on. It touches
 * nobody. Only where it is stands here. Its skin is in passer-skin.ts.
 */
export class PasserBy {
  mood: PasserMood = 'away';
  since = 0;
  /** Joints from the nose back. */
  readonly spine: Point[] = Array.from({ length: JOINTS }, (): Point => [0, -9999, 0]);
  beat = 0;
  /** Metres to the nearest part of it, and where that is. */
  far = Infinity;
  readonly near: Point = [0, 0, 0];
  /** How far it has turned to them, from 0 to 1. */
  curious = 0;
  /** Seconds for which it has heard nothing. */
  silent = 0;
  private lane: Lane = { way: 0, side: 1, tight: 0 };
  private readonly track = new Track();
  private course = 0;
  private pace = 0;
  /** Metres that its nose has come off its way, and the point where it did. */
  private off = 0;
  private stops = 0;

  get about(): boolean {
    return this.mood !== 'away';
  }

  comes(eye: Vec3, lane: Lane, bed: Bed): void {
    this.lane = lane;
    this.course = lane.way;
    this.off = this.curious = this.silent = 0;
    this.pace = 4.6;
    const way: Point[] = [];
    const [ux, uz] = [cos(lane.way), sin(lane.way)];
    const [ox, oz] = [eye[0] - lane.side * uz * BESIDE, eye[2] + lane.side * ux * BESIDE];
    for (let back = FROM + KEEPS; back >= FROM; back -= STEP) {
      const [x, z] = [ox - ux * back, oz - uz * back];
      way.push([x, this.height(x, z, eye, bed), z]);
    }
    this.track.lay(way);
    this.set('comes');
  }

  /** It has lost interest, or there is nobody there any more. */
  goes(): void {
    if (this.mood === 'comes') this.set('goes');
    else if (this.mood === 'listens') this.set('turns');
  }
  vanish(): void {
    this.mood = 'away';
    this.far = Infinity;
    for (const joint of this.spine) joint[1] = -9999;
  }

  private set(mood: PasserMood): void {
    this.mood = mood;
    this.since = 0;
  }

  /** Over the ground, under the waves, and about where they are. */
  private height(x: number, z: number, eye: Vec3, bed: Bed): number {
    return max((bed(x, z) ?? -99) + 3, min(eye[1] - 0.4, -3.1));
  }

  /** Round towards `want`, as fast as something so long can. */
  private steer(want: number, metres: number, turns = TURNS): void {
    const bend = atan2(sin(want - this.course), cos(want - this.course));
    const most = metres / turns;
    this.course += max(-most, min(most, bend));
  }

  /** `heard` is how plainly it hears them, from 0 to 1. */
  update(dt: number, eye: Vec3, bed: Bed, heard: number): void {
    if (this.mood === 'away') return;
    this.since += dt;
    const { lane } = this;
    const last = this.track.nose;
    if (!last) return;
    const [ux, uz] = [cos(lane.way), sin(lane.way)];
    const [dx, dz] = [eye[0] - last[0], eye[2] - last[2]];
    const y = this.height(last[0], last[2], eye, bed);
    if (this.mood === 'comes') {
      // How far it still has to go along its way, and how far beside it that leads.
      const left = dx * ux + dz * uz - SHORT;
      const beside = (dz * ux - dx * uz) * -lane.side;
      const want = 4.6 * (0.16 + 0.84 * ease(left, 0, 16));
      this.pace += (want - this.pace) * min(1, 1.2 * dt);
      const drift = max(-0.6, min(0.6, 0.07 * (BESIDE - beside)));
      this.steer(lane.way + lane.side * drift, this.pace * dt);
      this.track.ahead(this.course, this.pace * dt, y);
      if (left < 0.15) {
        this.stops = this.pace;
        this.set('listens');
      } else if (this.since > 40) this.set('goes');
    } else if (this.mood === 'listens') {
      // It drifts to a stop, as anything so heavy does.
      this.stops = max(0, this.stops - 0.5 * dt);
      if (heard > 0) this.silent = max(0, this.silent - 1.5 * dt);
      else this.silent += dt;
      this.curious = clamp(this.curious + dt * (heard > 0 ? 0.45 * heard : -0.06));
      // From its own eyes on it is all on one line with them, or as nearly as its neck lets it.
      const near = hypot(dx, dz);
      const nosing = heard > 0 ? NOSES * this.curious * ease(near, NEAREST, NEAREST + 1.2) : 0;
      this.pace += (nosing + this.stops - this.pace) * min(1, 2 * dt);
      const metres = this.pace * dt;
      if (this.curious > 0.05 && this.off < 8) this.steer(atan2(dz, dx), metres, 3.4);
      this.track.ahead(this.course, metres, y);
      if (nosing > 0) this.off += metres;
      if (this.silent > SILENT || this.since > PATIENCE) this.set('turns');
    } else if (this.mood === 'turns') {
      // It draws its head back out of the bend, before it goes on along the way that it had.
      this.curious = max(0, this.curious - 0.4 * dt);
      this.pace = 1.3 * ease(this.since, 0, 1.6);
      const back = min(this.off, this.pace * dt);
      this.off -= back;
      if (back > 0) this.track.astern(back);
      if (this.off < 0.01 && this.since > 1.2) {
        this.off = this.pace = 0;
        this.course = this.track.course;
        this.set('goes');
      }
    } else {
      this.curious = max(0, this.curious - 0.4 * dt);
      const want = 0.8 + 5.6 * ease(this.since, 0, 5);
      this.pace += (want - this.pace) * min(1, 1.2 * dt);
      const past = -(dx * ux + dz * uz);
      const beside = (dz * ux - dx * uz) * -lane.side;
      // Not a metre nearer until all of it has gone by. Then it bends away.
      const lean = past > 26 ? 0.35 : max(-0.05, min(0.6, 0.09 * (BESIDE - beside)));
      this.steer(lane.way + lane.side * lean, this.pace * dt);
      this.track.ahead(this.course, this.pace * dt, y);
      if (this.far > 70 || this.since > 60) {
        this.vanish();
        return;
      }
    }
    this.beat += dt * (0.5 + 0.13 * this.pace);
    this.lay(eye);
  }

  /** Lays it along its way, bends its neck to whoever it hears, and keeps all of it off them. */
  private lay(eye: Vec3): void {
    const { spine, curious, lane } = this;
    spine.forEach((joint, i) => {
      this.track.at(i * SPACING, joint);
    });
    const breath = 0.1 * uneven(this.since * 0.7);
    // Away from them, for whatever is right over or under their head.
    const [ox, oz] = [-lane.side * sin(lane.way), lane.side * cos(lane.way)];
    this.far = Infinity;
    spine.forEach((joint, i) => {
      if (this.mood === 'listens' && i < 3) joint[1] += breath * (1 - i / 3);
      // Its neck.
      const nods = curious * (NODS[i] ?? 0);
      let [dx, dz] = [joint[0] - eye[0], joint[2] - eye[2]];
      let flat = hypot(dx, dz);
      if (nods && flat > 0.1) {
        joint[0] -= (dx / flat) * nods;
        joint[2] -= (dz / flat) * nods;
        [dx, dz] = [joint[0] - eye[0], joint[2] - eye[2]];
        flat = hypot(dx, dz);
      }
      const clear = CLEAR[min(CLEAR.length - 1, i)] ?? 0;
      if (flat < clear) {
        const [wx, wz] = flat > 0.1 ? [dx / flat, dz / flat] : [ox, oz];
        joint[0] = eye[0] + wx * clear;
        joint[2] = eye[2] + wz * clear;
        flat = clear;
      }
      const [half] = girth(-i * SPACING);
      const far = max(0, hypot(flat, joint[1] - eye[1]) - half);
      if (far >= this.far) return;
      this.far = far;
      for (const k of [0, 1, 2] as const) this.near[k] = joint[k];
    });
  }

  /** What the sea and their own heart make of it. */
  looming(): Looming {
    return {
      at: [...this.near],
      far: this.far,
      hush: [64, 40],
      mood: 'calm',
      minds: false,
      strange: 1,
    };
  }

  /** What is heard of it: its heart, and the water that its flippers and its tail push. */
  body(): LargeBody {
    const { spine } = this;
    const joint =
      (i: number, wide = 0) =>
      (out: [number, number, number]) => {
        const [at, next] = [spine[i], spine[min(spine.length - 1, i + 1)]];
        if (!at || !next) return;
        const [ax, az] = [at[0] - next[0], at[2] - next[2]];
        const long = hypot(ax, az) || 1;
        out[0] = at[0] - (az / long) * wide;
        out[1] = at[1];
        out[2] = at[2] + (ax / long) * wide;
      };
    // As still as it gets while it listens.
    const still = () => (this.mood === 'listens' ? 0.9 * ease(this.since, 0, 2) : 0);
    const far = () => this.far;
    return {
      get far() {
        return far();
      },
      get still() {
        return still();
      },
      ...{ beats: 5.2, pace: 0.9, chest: joint(2) },
      limbs: [joint(JOINTS - 1), joint(2, 4.5), joint(2, -4.5), joint(8, 3), joint(8, -3)],
    };
  }
}
