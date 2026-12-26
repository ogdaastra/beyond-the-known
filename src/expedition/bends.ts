const { abs, exp, max, min } = Math;
const ramp = (n: number, from: number, to: number) => {
  const t = max(0, min(1, (n - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/** Metres a second up or down that a body puts up with for ever. */
const EASY = 2;
/** What every metre a second over that adds in a second. Straight down at a sprint that is 17 s, a little less than the first lungful lasts. */
const GAINS = 1 / 42;
/** Seconds that it takes to go away altogether, for somebody who keeps their depth. */
const PASSES = 14;
/** The air of a room or a hull helps. */
const HELPS = 2;
/** Arms and legs alone never take it further than this, so a dash for air is always safe. */
const DASH = 0.42;
/** Metres a second that arms and legs can do, and that only a sprint down or motors can. */
const [ARMS, MOTORS] = [3.1, 3.7];
/** Where they are warned, where it is over, and where they are warned again. */
const [NOTICE, OVER, WORSE] = [0.25, 0.15, 0.6];
/** Where the blood begins to do harm, and how much of their health that takes in a second. */
const HARMS = 0.84;
const HARM = 1 / 4;

/** Which way they are going too fast. */
export type Rush = 'up' | 'down';

/**
 * What going up or down too fast does to a diver. It gathers for as long as they hurry, and goes away
 * by itself once they stop. Rules only: whatever is seen, heard and said of it reads this.
 */
export class Bends {
  /** From 0, which is well, to 1, where nobody lasts for more than a few seconds. */
  level = 0;
  /** The way that they are hurrying now, once it is bad enough to be warned of. */
  rush: Rush | null = null;
  /** The way that brought it on. */
  way: Rush = 'up';
  /** Warnings so far, and the last of them was for going on after the first. */
  warnings = 0;
  worse = false;
  private armed = [true, true];
  /** Metres a second, without the push and the glide of every stroke. */
  private pace = 0;

  /** `climb` is how fast they take themselves up, or down below 0, in metres a second. */
  step(dt: number, climb: number, housed: boolean): void {
    this.pace = housed ? 0 : this.pace + (climb - this.pace) * (1 - exp(-dt / 0.6));
    const speed = abs(this.pace);
    const most = DASH + (1 - DASH) * ramp(speed, ARMS, MOTORS);
    const gains = speed > EASY && this.level < most;
    if (gains) {
      this.level = min(most, this.level + (speed - EASY) * GAINS * dt);
      this.way = this.pace < 0 ? 'down' : 'up';
    } else {
      // Somebody who only slows down to a swim gets better as well, down to what a swim does.
      const least = speed > EASY ? min(this.level, most) : 0;
      const eases = speed > EASY ? 0.4 : 1 - 0.6 * (speed / EASY);
      this.level = max(least, this.level - (dt / PASSES) * eases * (housed ? HELPS : 1));
    }
    this.rush = speed > EASY && this.level >= NOTICE ? this.way : null;
    if (this.level < OVER) this.armed = [true, true];
    for (const [i, at] of [NOTICE, WORSE].entries())
      if (this.armed[i] && gains && this.level >= at) {
        this.armed[i] = false;
        this.worse = i > 0;
        this.warnings++;
      }
  }

  /** The part of their health that it takes in a second. */
  get harm(): number {
    return HARM * ramp(this.level, HARMS, 1);
  }

  /** Dark patches before their eyes, which close as the last of their health goes. From 0 to 1. */
  dark(condition: number): number {
    const patches = 0.72 * ramp(this.level, 0.58, 0.95);
    return 1 - (1 - patches) * (1 - ramp(this.level, HARMS, 0.96) * (1 - condition));
  }

  clear(): void {
    this.level = this.pace = 0;
    this.rush = null;
    this.armed = [true, true];
  }
}
