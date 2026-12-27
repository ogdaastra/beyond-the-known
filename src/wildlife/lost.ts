import { z } from 'zod';
import type { SaveSectionProvider, Vec3 } from '../contracts';
import { BINS, HOARD, placeOf, PLACES } from '../core/hoard';
import { wayHome, type Way } from './homeward';
import { chance } from './land';
import type { Point } from './round';
import { apart } from './sea';

const { floor, hypot, max, min } = Math;

/** Metres a second along the bed with something overhead. */
export const PACE = 0.62;
/** Seconds that a thing lies before anybody has found it, and as much again for some. */
const FINDS = 260;
const LATER = 340;
/** The same for a place that nobody can be seen to come out of, and metres that they have to be off. */
const HIDDEN = 900;
const UNSEEN = 46;
/** Things on dry land, or on their way, before the oldest of them is taken in. */
const LOOSE = 48;
/** Nothing on foot under water comes up higher than this. */
export const WET = -1;
/** How many a place holds of the same thing, once a wedge is full. */
const HEAP = 999;

/** Something that somebody has lost. */
export interface Stray {
  readonly item: string;
  count: number;
  readonly charge: number | undefined;
  /** It was used up, and this is what is left of it. */
  readonly spent: boolean;
  /** Where it came to rest. */
  readonly at: Point;
  turn: number;
  /** Seconds until somebody comes for it. */
  wait: number;
  /** Metres that it has been carried, and the place that it was brought to. */
  gone: number;
  slot: number | null;
  /** The place that is kept for it for as long as it is on its way. */
  bound: number | null;
  /** Whoever has it is in sight, and says how far they are. */
  held: boolean;
  /** Undefined until somebody asks. */
  way?: Way | null;
}
export type Lost = Pick<Stray, 'item' | 'count'> & Partial<Pick<Stray, 'charge' | 'spent'>>;

const number = z.number();
const saveSchema = z.object({
  strays: z
    .array(
      z.object({
        item: z.string(),
        count: z.number().int().min(1).max(HEAP),
        charge: number.min(0).max(1).optional(),
        spent: z.boolean().default(false),
        at: z.tuple([number, number, number]),
        turn: number.default(0),
        wait: number.default(0),
        gone: number.min(0).default(0),
        slot: z.number().int().min(0).nullable().default(null),
      }),
    )
    .default([]),
  laid: z.number().int().min(0).default(0),
});
type LostSave = z.infer<typeof saveSchema>;

const short = (v: number) => Math.round(v * 100) / 100;

/**
 * Everything that was let go of and not picked up again. Each thing lies where it fell until it is
 * found, and is then carried home on foot, all the way, whether or not anybody is there to see it.
 * None of it is ever gone.
 */
export class LostThings {
  readonly strays: Stray[] = [];
  /** Goes up with each thing, so that no two of them wait equally long. */
  private laid = 0;
  private last: number | null = null;

  /** `binOf` says which colour a thing is. */
  constructor(private readonly binOf: (item: string, spent: boolean) => number) {}

  /** `at` is where it comes to rest. */
  lay({ item, count, charge, spent = false }: Lost, at: Vec3, turn = 0): Stray {
    const luck = chance(++this.laid * 3.7);
    const near = hypot(at[0] - HOARD.at[0], at[2] - HOARD.at[1]) < HOARD.radius + 4;
    const one: Stray = {
      ...{ item, count, charge, spent, turn, gone: 0, slot: null, bound: null, held: false },
      at: [at[0], at[1], at[2]],
      // They would never leave it lying there at home.
      wait: near && this.reached(at) ? 5 + 6 * luck : FINDS + LATER * luck,
    };
    this.strays.push(one);
    const loose = this.strays.filter(({ slot }) => slot === null);
    const [oldest] = loose;
    if (loose.length > LOOSE && oldest) this.bring(oldest);
    return one;
  }

  /** Whether anybody on foot can get there. */
  reached([, y]: Vec3): boolean {
    return y < WET;
  }

  wayOf(one: Stray): Way | null {
    if (one.way !== undefined) return one.way;
    const { at, slot } = one;
    if (!this.reached(at)) return (one.way = null);
    const to = placeOf((one.bound = slot ?? this.free(one)));
    return (one.way = wayHome(at, [HOARD.at[0] + to.x, HOARD.at[1] + to.z]));
  }

  /** Nobody could come out of there on foot, so it must never be seen to happen. */
  shut(one: Stray): void {
    if (one.way === null || one.gone > 0) return;
    one.way = null;
    one.wait += HIDDEN;
  }

  /** How much of its way is left. */
  left(one: Stray): number {
    return (this.wayOf(one)?.length ?? 0) - one.gone;
  }

  /** Where it is, but for how deep that is. */
  place(one: Stray, out: Point): Point {
    const { at, slot, gone } = one;
    out[1] = at[1];
    if (slot !== null) {
      const { x, z } = placeOf(slot);
      out[0] = HOARD.at[0] + x;
      out[1] = HOARD.y;
      out[2] = HOARD.at[1] + z;
    } else if (gone > 0) {
      const way = this.wayOf(one);
      // Its own depth is known at both ends, and is somewhere in between on the way.
      if (way) {
        way.at(gone, out);
        out[1] = at[1] + ((HOARD.y - at[1]) * gone) / max(1, way.length);
      }
    } else {
      out[0] = at[0];
      out[2] = at[2];
    }
    return out;
  }

  /** The nearest place to the middle of its own colour that nothing lies in, or in the next one. */
  free({ item, spent }: Stray): number {
    const bin = this.binOf(item, spent);
    const taken = new Set(this.strays.flatMap(({ slot, bound }) => [slot, bound]));
    for (let n = 0; n < BINS; n++) {
      // To one side and then to the other, and always farther away from its own.
      const by = n % 2 ? (n + 1) / 2 : -n / 2;
      const from = ((bin + by + BINS) % BINS) * PLACES;
      for (let k = 0; k < PLACES; k++) if (!taken.has(from + k)) return from + k;
    }
    return bin * PLACES;
  }

  /** It lies in its place now, among everything else of its colour. */
  bring(one: Stray): void {
    const slot = one.bound ?? this.free(one);
    const same = this.strays.find(
      (other) =>
        other.slot !== null &&
        other !== one &&
        other.item === one.item &&
        other.spent === one.spent &&
        other.charge === one.charge &&
        other.count + one.count <= HEAP,
    );
    // Once its own colour has run out of room they pile up.
    if (same && floor(slot / PLACES) !== this.binOf(one.item, one.spent)) {
      same.count += one.count;
      this.remove(one);
      return;
    }
    const { x, z, turn } = placeOf(slot);
    Object.assign(one, { slot, turn, gone: 0, wait: 0, held: false, way: null, bound: null });
    one.at[0] = HOARD.at[0] + x;
    one.at[1] = HOARD.y;
    one.at[2] = HOARD.at[1] + z;
  }

  remove(one: Stray): void {
    const at = this.strays.indexOf(one);
    if (at >= 0) this.strays.splice(at, 1);
  }

  /** Somebody takes so many of it back. */
  take(one: Stray, count: number): void {
    one.count -= count;
    if (one.count <= 0) this.remove(one);
  }

  /** `hour` is the planet's own count of seconds. */
  update(hour: number, eye: Vec3): void {
    const by = this.last === null ? 0 : max(0, hour - this.last);
    this.last = hour;
    if (!by) return;
    for (const one of [...this.strays]) {
      if (one.slot !== null || one.held || !this.reached(one.at)) continue;
      const early = min(one.wait, by);
      one.wait -= early;
      if (one.wait > 0) continue;
      const way = this.wayOf(one);
      if (!way) {
        const home: Vec3 = [HOARD.at[0], HOARD.y, HOARD.at[1]];
        if (apart(one.at, eye) > UNSEEN && apart(home, eye) > UNSEEN) this.bring(one);
        continue;
      }
      one.gone += max(0.01, (by - early) * PACE);
      if (one.gone >= way.length) this.bring(one);
    }
  }

  saveProvider(): SaveSectionProvider<LostSave> {
    const clear = () => {
      this.strays.length = 0;
      this.last = null;
      this.laid = 0;
    };
    return {
      key: 'lost',
      version: 1,
      migrations: [],
      parse: (data) => saveSchema.parse(data),
      capture: () => ({
        laid: this.laid,
        strays: this.strays.map(({ item, count, charge, spent, at, turn, wait, gone, slot }) => ({
          ...{ item, count, spent, slot },
          ...(charge !== undefined && { charge }),
          at: [short(at[0]), short(at[1]), short(at[2])] as [number, number, number],
          ...{ turn: short(turn), wait: Math.round(wait), gone: short(gone) },
        })),
      }),
      restore: ({ strays, laid }) => {
        clear();
        this.laid = laid;
        for (const { charge, at, ...one } of strays)
          this.strays.push({ ...one, charge, at: [...at], bound: null, held: false });
      },
      reset: clear,
    };
  }
}
