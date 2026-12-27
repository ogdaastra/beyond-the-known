import { z } from 'zod';
import type { SaveSectionProvider, Vec3 } from '../contracts';

const { ceil, hypot, max, min } = Math;

/** What can be learnt from somebody, in the order in which it is worth showing off. */
export const turns = ['manta', 'rising', 'falling', 'shutter', 'skimmer', 'cutter'] as const;
export type Turn = (typeof turns)[number];

/** Seconds from one night to the next. */
export const DAY = 28 * 60;
/** Days until whoever heard something has it right. Nobody hears it back on the same day. */
const LEARNS = 1.3;
/** Metres that it gets in a day, from one of them to the next. */
const SPREADS = 350;
/** Metres round a place where something was heard in which it is not news. */
const NEWS = 90;
/** Places that are remembered for each turn. */
const PLACES = 8;
/** Metres from where it was picked up at which nobody would expect it. */
const ELSEWHERE = 260;

const place = z.object({ x: z.number(), z: z.number(), hour: z.number() });
type Place = z.infer<typeof place>;
const saveSchema = z.object({
  heard: z.partialRecord(z.enum(turns), z.array(place).max(PLACES)).default({}),
  given: z.partialRecord(z.enum(turns), z.number().int().min(1)).default({}),
});
type RepertoireSave = z.infer<typeof saveSchema>;

/**
 * What the animals of one kind have picked up from the explorer, where, and when. It goes from one to
 * the next like a song, so it turns up days later in places where the explorer has never made a sound.
 */
export class Repertoire {
  private readonly heard = new Map<Turn, Place[]>();
  /** How often each was performed to somebody. */
  private readonly given = new Map<Turn, number>();

  /** Nothing has ever been heard from anybody. */
  get empty(): boolean {
    return !this.heard.size;
  }

  /** The one that sits at `at` has just heard this. */
  hear(turn: Turn, [x, , z]: Vec3, hour: number): void {
    const places = this.heard.get(turn) ?? [];
    if (places.some((one) => hypot(one.x - x, one.z - z) < NEWS)) return;
    // Whatever is known in as many places as this goes round by itself.
    if (places.length >= PLACES) return;
    places.push({ x, z, hour });
    this.heard.set(turn, places);
  }

  /** The hour from which the one at `at` can do it, and how far from there it was picked up. */
  private learnt(turn: Turn, [x, , z]: Vec3): { from: number; far: number } {
    let [from, far] = [Infinity, Infinity];
    for (const one of this.heard.get(turn) ?? []) {
      const off = hypot(one.x - x, one.z - z);
      from = min(from, one.hour + DAY * (LEARNS + off / SPREADS));
      far = min(far, off);
    }
    return { from, far };
  }

  /** It has been heard here, and does not come out right yet. */
  practises(at: Vec3, hour: number): Turn | null {
    return (
      turns.find((turn) => {
        const { from, far } = this.learnt(turn, at);
        return far < NEWS && hour < from && hour > from - DAY;
      }) ?? null
    );
  }

  /** The best that the one at `at` has to show now: what is new, and what is from far away. */
  best(at: Vec3, hour: number): Turn | null {
    let [best, most]: [Turn | null, number] = [null, 0];
    for (const [i, turn] of turns.entries()) {
      const { from, far } = this.learnt(turn, at);
      if (hour < from) continue;
      const worth = (1 + 0.8 * min(1, far / ELSEWHERE)) / (1 + this.times(turn)) - 0.02 * i;
      if (worth <= most) continue;
      [best, most] = [turn, worth];
    }
    return best;
  }

  times(turn: Turn): number {
    return this.given.get(turn) ?? 0;
  }

  /** Whether anybody has ever been performed to. */
  get debut(): boolean {
    return !this.given.size;
  }

  performed(turn: Turn): void {
    this.given.set(turn, this.times(turn) + 1);
  }

  clear(): void {
    this.heard.clear();
    this.given.clear();
  }

  saveProvider(): SaveSectionProvider<RepertoireSave> {
    return {
      key: 'repertoire',
      version: 1,
      migrations: [],
      parse: (data) => saveSchema.parse(data),
      capture: () => ({
        heard: Object.fromEntries(
          [...this.heard].map(([turn, places]) => [
            turn,
            places.map(({ x, z, hour }) => ({ x, z, hour: max(0, ceil(hour)) })),
          ]),
        ),
        given: Object.fromEntries(this.given),
      }),
      restore: ({ heard, given }) => {
        this.clear();
        for (const turn of turns) {
          const places = heard[turn];
          if (places?.length) this.heard.set(turn, [...places]);
          const times = given[turn];
          if (times) this.given.set(turn, times);
        }
      },
      reset: () => {
        this.clear();
      },
    };
  }
}
