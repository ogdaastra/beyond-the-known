import type { Vec3 } from './contracts';
import { DEPTHS } from './parting';

/** When and where the sea opens. Rules only. */

const { cos, hypot, max, min, PI, sin } = Math;

/** Seconds in water where it could happen: until the first time, and until every other one. */
export const [FIRST, AGAIN] = [70, 55 * 60];
/** Somebody who keeps still waits only so much of that. */
const STILL = 2.2;
/** Whoever knows it may ask for it: seconds with shut eyes, and seconds of water since the last one. */
export const [ASKS, RESTS] = [24, 6 * 60];
/** How far under the surface their eyes are at least, and how far over the bed at the most. */
const [UNDER, OVER] = [1.6, 44];
/** Metres round them at which the bed is looked at, and the most that it rises or falls by there. */
const LOOKS = [9, 20, 31] as const;
const STEEP = 17;

type Bed = (x: number, z: number) => number | null;

/** Whether there is room for it here: a bed that is deep enough all round, and not too rough. */
export function hasRoom([x, y, z]: Vec3, bed: Bed): boolean {
  const here = bed(x, z);
  if (here === null || y > -UNDER) return false;
  if (-here < DEPTHS.from + 1.5 || -here > DEPTHS.to - 3 || y - here > OVER) return false;
  // In a cave the ground over their head is taken for the bed.
  if (y < here - 0.3) return false;
  for (const far of LOOKS)
    for (let i = 0; i < 8; i++) {
      const turn = ((i + far * 0.05) * PI) / 4;
      const there = bed(x + far * cos(turn), z + far * sin(turn));
      // Dry land, or a rock that stands out of the sea.
      if (there === null || there > (far > 25 ? -1.5 : -4)) return false;
      if (Math.abs(there - here) > STEEP) return false;
    }
  return true;
}

/** Counts the time that somebody spends where it could happen. */
export class PartingTime {
  /** How often it has happened, and seconds of such water since. */
  seen = 0;
  waited = 0;
  private last: readonly [number, number, number] | null = null;
  private calm = 0;

  /**
   * True when it is time. `fits` is whether it could happen here and now, and `listens` the seconds
   * for which they have kept their eyes shut.
   */
  update(dt: number, eye: Vec3, fits: boolean, listens: number): boolean {
    const { last } = this;
    const pace = last && dt > 0 ? hypot(eye[0] - last[0], eye[1] - last[1], eye[2] - last[2]) / dt : 0;
    this.last = [...eye];
    this.calm = pace < 0.4 ? min(6, this.calm + dt) : max(0, this.calm - 3 * dt);
    if (!fits) return false;
    this.waited += dt * (this.calm > 2.5 ? STILL : 1);
    if (this.waited >= (this.seen ? AGAIN : FIRST)) return true;
    return this.seen > 0 && listens >= ASKS && this.waited >= RESTS;
  }

  began(): void {
    this.seen++;
    this.waited = 0;
  }
}
