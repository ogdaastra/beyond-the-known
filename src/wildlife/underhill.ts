import type { Vec3 } from '../contracts';
import type { Room } from '../core/walls';
import type { Ball } from './bulk';
import { LINK } from './giant-bodies';
import { settle } from './land';
import { lift, swims, type Point, type Round } from './round';
import { apart, clamp, ease, type Sea } from './sea';
import { JOINTS } from './skin';

const { hypot, max, min, PI } = Math;
/** Seconds from one time that it gets up to the next, and how long it lies there in between. */
export const DAY = 1260;
export const SLEEP = 840;
const FAR = 140;

/** Air goes in slowly, and out all at once. 1 is as full as it gets, on the beat itself. */
export function breath(at: number, beat: number): number {
  const t = at / beat;
  return t < 0.22 ? 1 - ease(t, 0, 0.22) : ease(t, 0.42, 1);
}

/**
 * Lies on the bed of the dark lake and breathes on the beat, and things grow on it as they would on any
 * hill. Every twenty minutes or so it gets up, swims once round, and lies down in the same place. Where it
 * is depends only on the hour.
 */
export class Underhill {
  readonly spine: Point[] = Array.from({ length: JOINTS }, (): Point => [0, 0, 0]);
  far = Infinity;
  beat = 0;
  breath = 0;
  /** 0 is asleep, and 1 is on its way. */
  wake = 0;
  speed = 0;
  readonly way: Point = [0, 0, 1];
  /** Set for one frame. */
  act: 'out' | 'rise' | 'settle' | null = null;
  readonly balls: readonly Ball[] = [1, 3, 5, 7, 9].map((joint, i) => ({
    at: this.spine[joint] ?? [0, 0, 0],
    girth: [1.5, 2.1, 2.7, 2.3, 1.4][i] ?? 2,
  }));
  private room: Room | null = null;
  private last = -1;
  private was = false;

  constructor(private readonly round: Round) {}

  get nose(): Vec3 {
    return this.spine[0] ?? [0, 0, 0];
  }

  /** How far round it has got by this hour, from 0 to 1. */
  static along(hour: number): number {
    return ease((((hour % DAY) + DAY) % DAY) - SLEEP, 0, DAY - SLEEP);
  }

  update(sea: Sea, dt: number, hour: number, at: number, beat: number, eye: Vec3): void {
    const { round, spine, way } = this;
    this.act = null;
    const s = Underhill.along(hour) * round.length;
    const nose = spine[0] ?? [0, 0, 0];
    round.heed(sea.walls, (this.room ??= swims(sea, 5.5, -1, 3.5)), dt);
    round.sample(s, nose);
    const off = hypot(nose[0] - eye[0], nose[2] - eye[2]);
    if (off > FAR || Math.abs(nose[1] - eye[1]) > 90) {
      this.far = Infinity;
      this.last = -1;
      return;
    }
    let least = Infinity;
    spine.forEach((joint, i) => {
      if (i) round.sample(s - i * LINK, joint);
      lift(sea, round, s - i * LINK, joint, 1);
      least = min(least, apart(joint, eye));
    });
    this.far = least;
    const neck = spine[1] ?? nose;
    const long = max(0.01, apart(nose, neck));
    for (const k of [0, 1, 2] as const) way[k] = (nose[k] - neck[k]) / long;
    this.speed = (Underhill.along(hour + 0.5) - Underhill.along(hour - 0.5)) * round.length;
    const awake = this.speed > 0.05;
    if (this.last >= 0 && awake !== this.was) this.act = awake ? 'rise' : 'settle';
    this.was = awake;
    this.wake = settle(this.wake, clamp(this.speed / 0.7), 0.7, dt);
    this.breath = breath(at, beat);
    if (!awake && this.last > at) this.act = 'out';
    this.last = at;
    if (!sea.still) this.beat = (this.beat + dt * (0.3 + 0.8 * this.speed)) % (PI * 2000);
  }
}
