import type { Vec3 } from '../contracts';
import { chance, type Ground } from './land';
import type { Point } from './round';
import { clamp, type Sea } from './sea';

const { abs, cos, max, sin } = Math;
/** Seconds in a day of the planet. */
const DAY = 28 * 60;
/** Days from one that dies beside a meadow to the next, and how many of those each part takes. */
const DAYS = 6;
const WHOLE = 1.2;
const BONES = 4.9;
/** Metres outside the meadow, and the steepest bed that one would come to lie on. */
const OUTSIDE = 5;
const LEVEL = 0.3;

export type Stage = 'none' | 'whole' | 'bones';

/** What there is at this hour of one that died here, and how far into the silt it has sunk. */
export function stage(hour: number, seed: number): { stage: Stage; sunk: number } {
  const days = (((hour / DAY + chance(seed) * DAYS) % DAYS) + DAYS) % DAYS;
  if (days < WHOLE) return { stage: 'whole', sunk: 0.1 * (days / WHOLE) };
  if (days < BONES) return { stage: 'bones', sunk: clamp((days - WHOLE) / (BONES - WHOLE)) ** 1.5 };
  return { stage: 'none', sunk: 1 };
}

/**
 * Where the old ones of one herd go at the end: just outside the meadow, on level ground. First
 * there is a whole animal for everybody to eat from, days later its bones, and then nothing.
 */
export class Remains {
  /** On the bed, or null while there is no bed yet or no place for one. */
  at: Point | null = null;
  turn = 0;
  now: Stage = 'none';
  sunk = 0;
  private sought = false;

  constructor(
    readonly herd: Ground,
    readonly seed: number,
  ) {}

  /** Where it lies while there is something on it to eat. */
  get feast(): Vec3 | null {
    return this.now === 'whole' ? this.at : null;
  }

  /** Nobody is near enough to see it, so the hour can change it. */
  settle(sea: Sea, hour: number): void {
    ({ stage: this.now, sunk: this.sunk } = stage(hour, this.seed));
    if (!this.sought) this.seek(sea);
  }

  private seek(sea: Sea): void {
    const { herd, seed } = this;
    const [x, y, z] = herd.at;
    for (let i = 0; i < 14; i++) {
      const turn = seed * 2.7 + i * 2.39996;
      const out = herd.radius + OUTSIDE + 2 * chance(seed + i);
      const [px, pz] = [x + sin(turn) * out, z + cos(turn) * out];
      const bed = sea.floor(px, pz, y + 8);
      // Ask again when the rest of the bed is there.
      if (bed === null) return;
      let steep = 0;
      for (const [dx, dz] of [
        [1.6, 0],
        [-1.6, 0],
        [0, 1.6],
        [0, -1.6],
      ] as const)
        steep = max(steep, abs((sea.floor(px + dx, pz + dz, y + 8) ?? bed + 9) - bed) / 1.6);
      if (steep > LEVEL || bed > -4) continue;
      this.at = [px, bed, pz];
      this.turn = turn * 1.9;
      break;
    }
    this.sought = true;
  }
}
