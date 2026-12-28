import { z } from 'zod';
import type { SaveSectionProvider, Vec3 } from '../contracts';

const { hypot, max, min } = Math;

/** How much there is to learn. */
export const MOST = 3;
/** Metres round a place where it was met before in which nobody would fall for it again. */
const STALE = 260;
/** Places and people that are remembered. */
const PLACES = 12;
/** People whose voices it has. */
export const PEOPLE = 24;
/** Seconds in deep water until it calls for the first time, and then until it does again. */
const FIRST = [170, 380] as const;
const AGAIN = [260, 680] as const;
/** Seconds by the sun that have to pass between two meetings. */
const RESTS = 1.5 * 28 * 60;

const saveSchema = z.object({
  level: z.number().int().min(0).max(MOST).default(0),
  times: z.number().int().min(0).default(0),
  places: z
    .array(z.object({ x: z.number(), z: z.number() }))
    .max(PLACES)
    .default([]),
  heard: z
    .array(
      z
        .number()
        .int()
        .min(0)
        .max(PEOPLE - 1),
    )
    .max(PEOPLE)
    .default([]),
  waits: z.number().min(0).default(0),
  last: z.number().nullable().default(null),
});
type LessonsSave = z.infer<typeof saveSchema>;

const between = ([low, high]: readonly [number, number], share: number) =>
  low + (high - low) * share;

/** What it has found out about the explorer so far, and when it is worth trying again. */
export class Lessons {
  level = 0;
  /** How often they have met. */
  times = 0;
  private places: { x: number; z: number }[] = [];
  private heard: number[] = [];
  /** Seconds in deep water that are left. */
  private waits: number;
  /** The hour of the last meeting. */
  private last: number | null = null;

  constructor(private readonly random: () => number = Math.random) {
    this.waits = between(FIRST, random());
  }

  /** Somebody is in deep dark water for so long. True once it is time. */
  wait(dt: number, hour: number): boolean {
    this.waits = max(0, this.waits - dt);
    return this.waits <= 0 && (this.last === null || hour - this.last > RESTS || hour < this.last);
  }

  fresh([x, , z]: Vec3): boolean {
    return this.places.every((one) => hypot(one.x - x, one.z - z) > STALE);
  }

  /** Nobody came. It tries somebody else's voice, and before too long. */
  ignored(): void {
    this.waits = between([80, 200], this.random());
  }

  /** They have met, however it went. */
  met([x, , z]: Vec3, hour: number): void {
    this.level = min(MOST, this.level + 1);
    this.times++;
    this.places.push({ x, z });
    if (this.places.length > PLACES) this.places.shift();
    this.last = hour;
    this.waits = between(AGAIN, this.random());
  }

  /** A voice that has not been heard yet, for as long as there is one. */
  somebody(): number {
    if (this.heard.length >= PEOPLE) this.heard.splice(0, PEOPLE - 4);
    const left = Array.from({ length: PEOPLE }, (_, i) => i).filter((i) => !this.heard.includes(i));
    const who = left[Math.floor(this.random() * left.length)] ?? 0;
    this.heard.push(who);
    return who;
  }

  clear(): void {
    this.level = this.times = 0;
    this.places = [];
    this.heard = [];
    this.last = null;
    this.waits = between(FIRST, this.random());
  }

  saveProvider(): SaveSectionProvider<LessonsSave> {
    return {
      key: 'lessons',
      version: 1,
      migrations: [],
      parse: (data) => saveSchema.parse(data),
      capture: () => ({
        ...{ level: this.level, times: this.times, last: this.last },
        ...{ places: this.places.map((one) => ({ ...one })), heard: [...this.heard] },
        waits: Math.round(this.waits),
      }),
      restore: ({ level, times, places, heard, waits, last }) => {
        [this.level, this.times, this.waits, this.last] = [level, times, waits, last];
        this.places = places.map((one) => ({ ...one }));
        this.heard = [...heard];
      },
      reset: () => {
        this.clear();
      },
    };
  }
}
