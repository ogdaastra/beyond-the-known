import { z } from 'zod';
import type { SaveSectionProvider } from '../contracts';
import { chance } from './land';
import { clamp } from './sea';

const { max, min } = Math;
const DAY = 28 * 60;
/** Seconds of the planet that an egg takes at its warmest. A bowl alone only gets it to `BOWL`. */
const HATCHES = 950;
const BOWL = 0.68;
/** How much warmer a pair of hands makes it, how much further that gets it, and how fast it cools. */
const HANDS = 0.32;
const HELPS = 0.018;
const HELPS_AGAIN = 20;
const COOLS = 420;
const WARMS = 90;
/** Seconds of the planet from the shell to a grown one, and what comes of being alone or well fed. */
const GROWS = 5800;
const ALONE = 0.55;
const FED = 1.3;
/** For how long a meal lasts. */
const FULL = 0.8 * DAY;

/** How far it has grown once it is too large for a shoulder, and once it can carry somebody. */
export const SHOULDER = 0.13;
export const CARRIES = 0.7;
/** Its own kind calls for it for the first time so long after it has grown up, and then every so often. */
const CALLED = 0.35 * DAY;
const CALLED_AGAIN = 2.5 * DAY;
/** Nobody finds another egg for a while after one of them has gone. */
const NEXT_EGG = 3 * DAY;
/** The most of them that it remembers, and how long until one comes back with a small one. */
const FRIENDS = 4;
const HAS_YOUNG = 4 * DAY;

const share = z.number().min(0).max(1);
const berth = z.object({ home: z.number(), piece: z.number() });
const saveSchema = z.object({
  egg: z
    .object({ seed: share, ripe: share, heat: share, nest: berth.nullable() })
    .nullable()
    .default(null),
  young: z
    .object({
      ...{ seed: share, grown: share, strokes: z.number().min(0).default(0) },
      /** The planet's hour when it had its last meal, and when it was last called for. */
      ...{ fed: z.number().nullable().default(null), called: z.number().nullable().default(null) },
      /** It lies in the nest that it came out of, and not on a shoulder. */
      nested: z.boolean().default(false),
    })
    .nullable()
    .default(null),
  nest: berth.nullable().default(null),
  free: z.array(z.object({ seed: share, since: z.number() })).default([]),
  hour: z.number().nullable().default(null),
});
type RaisingSave = z.infer<typeof saveSchema>;
export type Berth = z.infer<typeof berth>;
export type Egg = NonNullable<RaisingSave['egg']>;
export type Young = NonNullable<RaisingSave['young']>;
export type Friend = RaisingSave['free'][number];

/** How things are while time goes by. */
export interface Meanwhile {
  /** The bowl that the egg is in has power. */
  readonly warm: boolean;
  /** They are with the small one, or at home with it. */
  readonly together: boolean;
  /** They hold on to it. Nothing changes under their hands. */
  readonly held?: boolean;
}

/**
 * One egg, whatever has come out of it, and all that have been let go. It goes by the hour of the
 * planet, so a night's sleep counts. Nothing in here ever dies: an egg that goes cold only waits.
 */
export class Raising {
  egg: Egg | null = null;
  young: Young | null = null;
  /** The bowl that it hatched from, which it goes on sleeping in while it still fits. */
  nest: Berth | null = null;
  readonly free: Friend[] = [];
  hour: number | null = null;
  private helped = -Infinity;

  /** Let time go by up to `hour`. */
  pass(hour: number, { warm, together, held = false }: Meanwhile): void {
    const dt = max(0, min(DAY, hour - (this.hour ?? hour)));
    this.hour = hour;
    const { egg, young } = this;
    if (egg?.nest && dt > 0) {
      const to = warm ? BOWL : 0;
      // A pair of hands leaves it warmer than the bowl does, for a while.
      const slow = egg.heat > to ? COOLS : WARMS;
      const left = Math.exp(-dt / slow);
      const mean = to + ((egg.heat - to) * slow * (1 - left)) / dt;
      egg.heat = clamp(to + (egg.heat - to) * left);
      egg.ripe = clamp(egg.ripe + (dt * max(0, mean - 0.12)) / HATCHES);
    }
    if (young && dt > 0 && !held)
      young.grown = clamp(
        young.grown + (dt / GROWS) * (together ? 1 : ALONE) * (this.hungry ? 1 : FED),
      );
  }

  /** It could come out at any moment, and only waits for somebody to hold it. */
  get ready(): boolean {
    return !!this.egg?.nest && this.egg.ripe >= 1;
  }

  /** Whether there is an egg to be found out there. The one in a pack is not known in here. */
  seeks(hour: number): boolean {
    const last = this.free.at(-1);
    return !this.egg?.nest && !this.young && (!last || hour - last.since > NEXT_EGG);
  }

  /** Put it in a bowl. One that was in there before goes on from where it was. */
  lay(nest: Berth, hour: number): void {
    this.egg = {
      seed: this.egg?.seed ?? chance(hour * 0.37 + this.free.length),
      ripe: this.egg?.ripe ?? 0,
      heat: 0.2,
      nest,
    };
    this.nest = nest;
  }

  /** The bowl is gone, and the egg is back with them. */
  lift(): void {
    if (this.egg) this.egg.nest = null;
    this.nest = null;
  }

  /** Two hands on it, for a moment. Returns whether it noticed. */
  warm(now: number): boolean {
    const { egg } = this;
    if (!egg) return false;
    egg.heat = clamp(egg.heat + HANDS);
    if (now - this.helped < HELPS_AGAIN && now >= this.helped) return false;
    this.helped = now;
    egg.ripe = clamp(egg.ripe + HELPS);
    return true;
  }

  hatch(hour: number): void {
    const { egg } = this;
    if (!egg) return;
    const { seed } = egg;
    this.young = { seed, grown: 0, strokes: 0, fed: hour, called: null, nested: false };
    this.egg = null;
  }

  get hungry(): boolean {
    const { young, hour } = this;
    if (!young || hour === null) return false;
    return young.fed === null || hour < young.fed || hour - young.fed > FULL;
  }
  feed(): void {
    if (this.young) this.young.fed = this.hour;
  }
  stroke(): void {
    if (this.young) this.young.strokes++;
  }

  /** Its own kind has come close enough to call for it. */
  get wanted(): boolean {
    const { young, hour } = this;
    if (!young || hour === null || young.grown < 1) return false;
    // The first time is counted from when it was grown, which is written down here.
    if (young.called === null || young.called > hour) {
      young.called = hour - CALLED_AGAIN + CALLED;
      return false;
    }
    return hour - young.called > CALLED_AGAIN;
  }
  /** They have called, whatever came of it. */
  heard(): void {
    if (this.young) this.young.called = this.hour;
  }

  /** Let it go. Returns whoever that is from now on. */
  release(): Friend | null {
    const { young, hour } = this;
    if (!young || hour === null) return null;
    const friend = { seed: young.seed, since: hour };
    this.free.push(friend);
    if (this.free.length > FRIENDS) this.free.shift();
    this.young = null;
    this.nest = null;
    return friend;
  }

  /** Whether one that was let go has a small one of its own by now. */
  mother({ since }: Friend): boolean {
    return this.hour !== null && this.hour - since > HAS_YOUNG;
  }

  saveProvider(): SaveSectionProvider<RaisingSave> {
    const clear = () => {
      this.egg = this.young = this.nest = this.hour = null;
      this.free.length = 0;
      this.helped = -Infinity;
    };
    return {
      key: 'raising',
      version: 1,
      migrations: [],
      parse: (data) => saveSchema.parse(data),
      capture: () => ({
        egg: this.egg && { ...this.egg },
        young: this.young && { ...this.young },
        nest: this.nest,
        free: this.free.map((one) => ({ ...one })),
        hour: this.hour,
      }),
      restore: ({ egg, young, nest, free, hour }) => {
        clear();
        this.egg = egg && { ...egg };
        this.young = young && { ...young };
        this.nest = nest;
        this.free.push(...free);
        this.hour = hour;
      },
      reset: clear,
    };
  }
}
