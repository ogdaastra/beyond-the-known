import type { Vec3 } from '../contracts';
import { ease } from './sea';
import { Round, type Point } from './round';

/** Metres a second where it takes its time, and on the long stretches in between. */
export const PACE = 1.3;
const FAST = 3.5;
/** Metres from a place where it takes its time, from which it slows down for that, and is as slow as it gets. */
const SLOWS = 85;
const SLOW = 30;

/** A round, and when it is where on it. That depends on the hour alone. */
export class Itinerary {
  readonly round: Round;
  /** Seconds that it takes to go round once. */
  readonly lasts: number;
  /** Seconds from the start to every whole metre. Left out where it is as slow as that all the way. */
  private readonly times: Float64Array | null = null;

  constructor(way: Round | readonly Vec3[], stops: readonly Vec3[] | null = null) {
    this.round = way instanceof Round ? way : new Round(way);
    const { length } = this.round;
    if (!stops) {
      this.lasts = length / PACE;
      return;
    }
    const at: Point = [0, 0, 0];
    const count = Math.ceil(length);
    const times = new Float64Array(count + 1);
    for (let i = 0; i < count; i++) {
      this.round.sample(((i + 0.5) / count) * length, at);
      const near = Math.min(
        ...stops.map(([x, y, z]) => Math.hypot(at[0] - x, at[1] - y, at[2] - z)),
      );
      const pace = PACE + (FAST - PACE) * ease(near, SLOW, SLOWS);
      times[i + 1] = (times[i] ?? 0) + length / count / pace;
    }
    this.times = times;
    this.lasts = times[count] ?? 0;
  }

  /** How far along its round it is at that hour, in metres. */
  along(hour: number): number {
    const { times, lasts, round } = this;
    if (!times) return hour * PACE;
    const into = ((hour % lasts) + lasts) % lasts;
    let [low, high] = [0, times.length - 1];
    while (high - low > 1) {
      const middle = (low + high) >> 1;
      if ((times[middle] ?? 0) <= into) low = middle;
      else high = middle;
    }
    const [from, to] = [times[low] ?? 0, times[high] ?? 1];
    return ((low + (into - from) / Math.max(1e-6, to - from)) / (times.length - 1)) * round.length;
  }

  /** Metres a second at that hour. */
  pace(hour: number): number {
    if (!this.times) return PACE;
    const by = this.along(hour + 0.5) - this.along(hour - 0.5);
    return by < 0 ? by + this.round.length : by;
  }
}
