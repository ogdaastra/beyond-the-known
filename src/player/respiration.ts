/** Seconds for one breath, at rest and out of breath. */
const CALM = 4.4;
const HARD = 1.9;
/** The share of each breath that is let out. The same as for the bubbles. */
const OUT = 0.34;

const smooth = (t: number) => {
  const k = Math.max(0, Math.min(1, t));
  return k * k * (3 - 2 * k);
};

/** A breath that comes from somewhere else, such as the one that lets the bubbles go. */
export interface Lungs {
  readonly phase: number;
  readonly effort: number;
  /** They hold it, in the water or out of it. */
  readonly held?: boolean;
}

/** One breath after another, quicker for a while after hard work. */
export class Respiration {
  // Half full, so that whatever follows it starts from rest.
  phase = 0.59;
  effort = 0;

  /** `work` is how hard the legs are going, from 0 to 1. */
  advance(dt: number, work: number, lungs: Lungs | null): void {
    if (lungs) {
      this.phase = lungs.phase;
      this.effort = lungs.effort;
      return;
    }
    // Quick to be out of breath, and slow to get it back.
    this.effort += (work - this.effort) * (1 - Math.exp(-dt / (work > this.effort ? 7 : 13)));
    this.phase = (this.phase + dt / (CALM + (HARD - CALM) * this.effort)) % 1;
  }

  /** How full the chest is, from 0 to 1. */
  get fill(): number {
    const { phase } = this;
    return phase < OUT ? 1 - smooth(phase / OUT) : smooth((phase - OUT) / 0.5);
  }
  /** Air on its way out now, from 0 to 1. */
  get out(): number {
    const { phase } = this;
    return phase < OUT ? Math.sin((phase / OUT) * Math.PI) : 0;
  }
}
