import { z } from 'zod';
import { WHOLE as HOME } from '../reef/age';

const { max, min } = Math;

/** Seconds on the planet until a hull carries all that it ever will: five times as long as a home. */
export const WHOLE = 5 * HOME;
/** Hardly anything takes hold in water that rushes by, so an hour under way counts this much. */
const UNDER_WAY = 0.5;

export const growthSchema = z.object({
  /** Seconds that things have had to settle on it, and the hour of the planet that this was at. */
  age: z.number().min(0),
  at: z.number(),
  /** Metres down that it mostly was in that time. */
  deep: z.number().min(0),
});
export type GrowthSave = z.infer<typeof growthSchema>;

/** Between these shares of the whole time the weed comes in, and long after that the barnacles. */
const comes = { weed: [0.03, 0.8], shells: [0.18, 1] } as const;

/** What the sea has left on the outside of a hull. It is only to be seen, and slows nothing down. */
export class Growth {
  age = 0;
  deep = 0;
  private at: number | null = null;

  /** `hour` is the planet's, so that a night slept through counts. `depth` is null out of the water. */
  pass(hour: number, depth: number | null, flown: boolean): void {
    const gone = max(0, hour - (this.at ?? hour));
    this.at = hour;
    if (depth === null || depth <= 0 || !gone) return;
    const by = gone * (flown ? UNDER_WAY : 1);
    this.age += by;
    // What lives on it changes with the water that it is kept in, though never from one day to the next.
    this.deep += (depth - this.deep) * min(1, by / min(this.age, 0.25 * WHOLE));
  }

  /** How far one kind of it has come, from 0 to 1. */
  share(kind: keyof typeof comes): number {
    const [from, to] = comes[kind];
    return max(0, min(1, (this.age / WHOLE - from) / (to - from)));
  }

  capture(): GrowthSave {
    const { age, at, deep } = this;
    return { age, at: at ?? 0, deep };
  }
  restore(saved: GrowthSave): void {
    Object.assign(this, saved);
  }
}
