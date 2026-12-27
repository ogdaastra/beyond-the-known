import { z } from 'zod';
import type { SaveSectionProvider } from '../contracts';
import { clamp } from './sea';

const { exp, min } = Math;
/** Metres at which it is a meeting, and seconds without one until the next is another. */
const NEAR = 26;
const APART = 150;
/** Metres from which they have parted. */
const PARTED = 70;
/** What it is worth to have met at all, and what a while side by side adds to that. */
const MET = 0.4;
const WHILE = 45;
/** Seconds that are worth as much as one more meeting, for whoever stays longer than that. */
const LONG = 300;
/** Meetings after which about two thirds of the strangeness has gone. */
const SOON = 5;
/** For a save from before anybody kept count: seconds of play for each meeting, and the most of them. */
const EVERY = 3600;
const GUESSED = 7;

const saveSchema = z.object({
  met: z.number().int().min(0),
  worth: z.number().min(0),
});
type AcquaintanceSave = z.infer<typeof saveSchema>;

/**
 * How well the explorer knows one animal that they keep running into. The first time it is a stranger
 * for as long as that meeting lasts, however it goes. After that each meeting takes some of it away.
 */
export class Acquaintance {
  /** Meetings that are over, and what they were worth. */
  private met = 0;
  private worth = 0;
  /** The one that goes on now. */
  private here = false;
  private beside = 0;
  private apart = 0;
  /** A save has just been loaded that says nothing about any of this. */
  unwritten = false;

  /** 1 is somebody they have never met, and near 0 is an old friend. */
  get strange(): number {
    return this.met ? exp(-(this.worth + this.now) / SOON) : 1;
  }
  get stranger(): boolean {
    return !this.met;
  }

  private get now(): number {
    const { here, beside } = this;
    return here ? MET + (1 - MET) * (1 - exp(-beside / WHILE)) + beside / LONG : 0;
  }

  /** Call it in every frame. `there` is whether the explorer is out in the water with it. */
  meets(far: number, there: boolean, dt: number): void {
    if (there && far < NEAR) {
      this.here = true;
      this.beside += dt;
    }
    this.apart = far > PARTED ? this.apart + dt : 0;
    if (this.here && this.apart > APART) this.part();
  }

  private part(): void {
    this.worth += this.now;
    this.met++;
    this.forget();
  }
  private forget(): void {
    this.here = false;
    this.beside = this.apart = 0;
  }

  /** A fair guess for a save that is older than this: whether they have seen it, and seconds played. */
  suppose(seen: boolean, seconds: number): void {
    this.unwritten = false;
    this.forget();
    this.worth = seen ? min(GUESSED, 1 + clamp(seconds / EVERY, 0, Infinity)) : 0;
    this.met = Math.ceil(this.worth);
  }

  saveProvider(): SaveSectionProvider<AcquaintanceSave> {
    return {
      key: 'night_bus',
      version: 1,
      migrations: [],
      parse: (data) => saveSchema.parse(data),
      // A meeting that is not over yet will be by the time that this is read.
      capture: () => ({
        met: this.met + (this.here ? 1 : 0),
        worth: Math.round(1000 * (this.worth + this.now)) / 1000,
      }),
      restore: ({ met, worth }) => {
        this.unwritten = false;
        this.forget();
        this.met = met;
        this.worth = worth;
      },
      reset: () => {
        this.forget();
        this.met = this.worth = 0;
        this.unwritten = true;
      },
    };
  }
}
