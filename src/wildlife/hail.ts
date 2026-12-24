/** Gone far enough, and for long enough, that the next time is a new meeting. */
const APART = 1.35;
const FORGETS = 150;
/** Seconds that a silence can last without either of them coming any closer. */
const PATIENCE = 40;

/**
 * How one that means no harm meets the explorer. Everything small has left before it arrives. It says
 * nothing until somebody is right beside it, and then it says it once. After that they may stay.
 */
export class Hail {
  /** It has been heard, and they have not parted since. */
  spoken = false;
  private come = false;
  private last = -Infinity;
  private closest = Infinity;
  private since = 0;
  private waited = false;

  constructor(
    /** Metres at which the small ones leave, and at which it opens its mouth. */
    readonly comes: number,
    readonly near: number,
  ) {}

  /** There is nothing to hold a breath for: it has spoken, or it is only going by. */
  get over(): boolean {
    return this.spoken || this.waited;
  }

  reset(): void {
    this.spoken = this.come = false;
    this.last = -Infinity;
    this.closest = Infinity;
    this.waited = false;
  }

  /** Call it every frame. What it gives is for this frame alone. `held` is no time to speak. */
  meet(far: number, now: number, held = false): 'comes' | 'roars' | null {
    if (far > this.comes * APART) {
      if (now - this.last > FORGETS || now < this.last) this.spoken = false;
      this.come = this.waited = false;
      this.closest = Infinity;
      return null;
    }
    if (far < this.closest - 5 || now < this.since) {
      this.closest = far;
      this.since = now;
    }
    this.waited = now - this.since > PATIENCE;
    if (far < this.near && !this.spoken && !held) {
      this.spoken = this.come = true;
      this.last = now;
      return 'roars';
    }
    if (far > this.comes || this.come) return null;
    this.come = true;
    return this.spoken ? null : 'comes';
  }
}
