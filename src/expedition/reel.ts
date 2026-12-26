import type { Vec3 } from '../contracts';

type Spot = [number, number, number];

/** Metres from one bell to the next, and how many there are on one reel. */
export const GAP = 6;
export const BELLS = 25;
/** Metres that nobody swims between two looks. They have been carried off, or put somewhere else. */
const LOST = 14;

/** Looks along a straight line: is there nothing in the way? */
type Clear = (from: Vec3, to: Vec3) => boolean;

/** One line with bells on it, which pays out behind a swimmer until it has all run off the reel. */
export class Reel {
  readonly bells: Spot[] = [];
  /** Still running out behind somebody. */
  open = true;
  /** The last place that could be seen from the last bell. */
  private readonly hold: Spot = [0, 0, 0];

  static from(bells: readonly Vec3[]): Reel {
    const reel = new Reel(bells[0] ?? [0, 0, 0]);
    reel.bells.length = 0;
    for (const [x, y, z] of bells) reel.bells.push([x, y, z]);
    reel.open = false;
    return reel;
  }

  constructor(at: Vec3) {
    this.hang(at);
  }

  /** Whoever has it is here now. Returns whether another bell has come off. */
  follow(at: Vec3, clear: Clear): boolean {
    const last = this.bells.at(-1);
    if (!this.open || !last) return false;
    const far = apart(last, at);
    if (apart(this.hold, at) > LOST || far > 2 * LOST) {
      this.open = false;
      return false;
    }
    // Round a corner the line goes by the corner, and not through it.
    if (far > 0.8 && !clear(last, at)) {
      if (apart(last, this.hold) < 0.8) return false;
      this.hang(this.hold);
      return true;
    }
    for (const k of [0, 1, 2] as const) this.hold[k] = at[k];
    if (far < GAP) return false;
    this.hang(at);
    return true;
  }

  private hang([x, y, z]: Vec3): void {
    this.bells.push([x, y, z]);
    for (const [k, v] of [x, y, z].entries()) this.hold[k as 0 | 1 | 2] = v;
    if (this.bells.length >= BELLS) this.open = false;
  }
}

/**
 * How bright a bell is. A band of light runs along the line, always towards the first of them, which is
 * the way back.
 */
export function shine(index: number, time: number): number {
  const at = index / 7 + time * 0.42;
  const band = at - Math.floor(at);
  return 0.4 + 1.1 * Math.max(0, 1 - Math.abs(band - 0.5) / 0.2) ** 1.5;
}

export const apart = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
