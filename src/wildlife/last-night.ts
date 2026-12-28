import { z } from 'zod';
import type { SaveSectionProvider, Vec3 } from '../contracts';
import { LAMPS } from './elder-body';
import { Pose, ROUND, SETTLES, type Berth, type Fall } from './elder-pose';
import type { Resting } from './resting';
import type { Point } from './round';
import { apart, clamp, ease, type Sea } from './sea';

const { cos, hypot, max, min, PI, sin } = Math;
/** Seconds in a day of the planet. */
export const DAY = 28 * 60;
/** Nobody hears it in their first days here, when every sound is new. */
const FIRST = 3;
/** Metres along the sea from which its voice is still a voice. */
export const HEARD = 430;
/** Nights that it sings where somebody could hear it. After those it does not wait for them. */
const NIGHTS = 3;
/** Nights without anybody that near, after which it has gone somewhere without them. */
const ALONE = 9;
/** Metres to its side at which somebody is there with it, and seconds that they have to be. */
const [BESIDE, STAYS] = [36, 2.5] as const;
/** Metres from anything built that it keeps. */
const CLEAR = 34;
/** Metres down that it goes round at. */
const HIGH = -12.5;
/** Seconds between two phrases, and how long the first of a night is in coming. */
const PHRASES = [21, 31] as const;
const HUSHED = 6;
/** Seconds from the first note of its last song until it lets go, and until its lamps begin to fail. */
export const LAST = 27;
const FAILS = 9;
/** Metres a second that it goes down, and the least and the most seconds that this may take. */
const SINKS = 0.78;
const TAKES = [34, 122] as const;
/** Metres to one side of somebody that it goes by. */
const ABREAST = 9.5;
/** Seconds after it has come to rest until the night goes on. */
const STILL = 9;
/** Metres to the body at which somebody has found it. */
const FOUND = 32;

export type Mood = 'abroad' | 'singing' | 'last' | 'falling' | 'down';
/** What is heard of it: a phrase, the last of them, the bed under it, and another who calls for it. */
export type Said = 'phrase' | 'last' | 'falls' | 'lands' | 'calls';

const saveSchema = z.object({
  nights: z.number().int().min(0).default(0),
  alone: z.number().int().min(0).default(0),
  /** Tonight is one of those already. */
  counted: z.boolean().default(false),
  fell: z
    .object({
      hour: z.number(),
      x: z.number(),
      y: z.number(),
      z: z.number(),
      heading: z.number(),
    })
    .nullable()
    .default(null),
  found: z.boolean().default(false),
});
type NightSave = z.infer<typeof saveSchema>;

/** Where the explorer is, and what they could follow it to. */
export interface Listener {
  readonly hour: number;
  /** Metres below the surface that their suit is made for. */
  readonly rated: number;
  /** Something else is going on, or they are nowhere near the open sea. */
  readonly busy: boolean;
}

/**
 * The oldest of the giants, on its last nights. It goes round and round over one place and sings.
 * When somebody comes to it, or after the third night, it sings once more, and sinks. That happens
 * once. What lies on the bed afterwards stays there for good.
 */
export class LastNight {
  mood: Mood = 'abroad';
  readonly pose = new Pose();
  /** Seconds in this mood. */
  since = 0;
  /** Metres to the nearest part of it, or Infinity while there is none of it to be seen. */
  far = Infinity;
  /** How many of its lamps still burn, how much life is left in it, and where a phrase has got to. */
  lit = LAMPS;
  life = 1;
  wave = -9;
  song = 0;
  beat = 0;
  tired = 0;
  /** The hour at which it let go, where it came to lie, and whether anybody has seen it there. */
  fell: (Berth & { readonly hour: number }) | null = null;
  found = false;
  /** What there is to hear since this was last emptied. */
  readonly heard: { readonly what: Said; readonly at: Vec3 }[] = [];
  /** It has come to rest since this was last looked at. */
  landed = false;
  private over: Point = [0, 0, 0];
  private berth: Resting | null = null;
  private turn = 0;
  private nights = 0;
  private alone = 0;
  /** This night is one of those already. */
  private counted = false;
  private waits = HUSHED;
  private stays = 0;
  private fall: (Fall & { past: Point | null }) | null = null;
  private dims = 0;
  private laid = false;
  /** Seconds until the other one calls again, and how often it still will tonight. */
  private asks = 40;
  private asked = 0;

  constructor(
    private readonly places: readonly Resting[],
    private readonly random: () => number = Math.random,
  ) {}

  /** The middle of its chest. */
  get heart(): Vec3 {
    return this.pose.spine[6] ?? this.over;
  }

  /** Days since it fell. */
  age(hour: number): number {
    return this.fell ? max(0, (hour - this.fell.hour) / DAY) : 0;
  }

  /** There is something of it in the water, and it has not come to rest. */
  get about(): boolean {
    return this.mood !== 'abroad' && this.mood !== 'down';
  }

  update(sea: Sea, dt: number, who: Listener): void {
    this.since += dt;
    const { visitor } = sea;
    if (sea.night < 0.3) this.counted = false;
    if (this.mood === 'abroad') this.wait(sea, who);
    else if (this.mood === 'down') this.rest(sea, dt, who);
    else {
      this.far = this.nearest(visitor.position);
      if (this.mood === 'singing') this.sing(sea, dt, who);
      else if (this.mood === 'last') this.end(sea, dt, who);
      else this.sink(sea, dt);
    }
  }

  private to(mood: Mood): void {
    this.mood = mood;
    this.since = 0;
  }

  private nearest(at: Vec3): number {
    let least = Infinity;
    for (const joint of this.pose.spine) least = min(least, apart(joint, at));
    return max(0, least - 2.4);
  }

  /** The nearest place that they could follow it down to, with nothing of theirs on it. */
  private place({ visitor, walls }: Sea, rated: number, within: number): Resting | null {
    const [x, , z] = visitor.position;
    let least = within;
    let best: Resting | null = null;
    for (const one of this.places) {
      const [px, py, pz] = one.at;
      const far = hypot(px - x, pz - z);
      if (far >= least || -py > rated) continue;
      if (walls.gap([px, py + 3, pz], CLEAR) < CLEAR || walls.gap([px, HIGH, pz], CLEAR) < CLEAR)
        continue;
      [least, best] = [far, one];
    }
    return best;
  }

  private wait(sea: Sea, { hour, rated, busy }: Listener): void {
    this.far = Infinity;
    if (sea.night < 0.7 || busy || hour < FIRST * DAY || this.since < 4) return;
    const berth = this.place(sea, rated, HEARD);
    const fresh = !this.counted;
    this.counted = true;
    if (!berth) {
      const any = fresh && this.place(sea, rated, Infinity);
      if (!any) return;
      this.alone++;
      if (this.alone >= ALONE) this.drop(any, hour);
      return;
    }
    if (fresh) this.nights++;
    this.berth = berth;
    this.over = [berth.at[0], HIGH, berth.at[2]];
    this.turn = 2 * PI * this.random();
    [this.lit, this.life, this.tired, this.stays] = [LAMPS, 1, 0.45, 0];
    [this.waits, this.wave, this.song] = [HUSHED, -9, 0];
    this.pose.swims(this.over, this.turn, this.beat, this.tired);
    this.to('singing');
  }

  /** It has gone down where nobody was. */
  private drop({ at, heading }: Resting, hour: number): void {
    this.fell = { at, heading, hour };
    this.to('down');
    this.laid = false;
  }

  /** On round, with one slow stroke after another. */
  private swim(dt: number, pace: number): void {
    this.turn += ((2 * PI) / ROUND) * pace * dt;
    this.beat = (this.beat + dt * (0.32 + 0.3 * pace)) % (200 * PI);
    this.wave += dt * 1.5;
    this.song = max(0, this.song - dt / 9);
    this.pose.swims(this.over, this.turn, this.beat, this.tired);
  }

  /** Its lamps swell one after another as it sings, from the first to the last. */
  private phrase(what: Said): void {
    this.heard.push({ what, at: this.pose.spine[1] ?? this.over });
    this.wave = -3;
    this.song = 1;
  }

  private sing(sea: Sea, dt: number, { busy }: Listener): void {
    const { visitor, night } = sea;
    this.swim(dt, 1);
    this.waits -= dt;
    if (this.waits <= 0 && this.far < HEARD * 1.25 && night > 0.4) {
      this.phrase('phrase');
      this.waits = PHRASES[0] + (PHRASES[1] - PHRASES[0]) * this.random();
    }
    const beside = this.far < BESIDE && visitor.under && !busy;
    this.stays = max(0, this.stays + (beside ? dt : -0.5 * dt));
    // Not in the middle of a phrase.
    const quiet = this.since > HUSHED + 1 && this.waits > 3 && this.waits < PHRASES[0] - 9;
    if ((this.stays > STAYS && quiet) || (night < 0.45 && this.nights >= NIGHTS)) {
      this.to('last');
      return;
    }
    // It is day, or they have gone somewhere else altogether.
    if (night < 0.3 || (this.far > HEARD * 1.5 && this.since > 20)) this.to('abroad');
  }

  private end(sea: Sea, dt: number, { hour }: Listener): void {
    const { since } = this;
    const t = clamp(since / LAST);
    this.tired = 0.45 + 0.55 * ease(t, 0, 0.8);
    // It tries once more for the surface.
    this.over[1] = HIGH + 2.6 * ease(t, 0.05, 0.7);
    this.swim(dt, 1 - 0.55 * ease(t, 0.2, 1));
    if (since >= 1.4 && since - dt < 1.4) this.phrase('last');
    this.lit = LAMPS - (LAMPS - 6) * ease(since, FAILS, LAST);
    this.life = 1 - 0.55 * ease(since, FAILS, LAST);
    if (since < LAST) return;
    const { berth, over } = this;
    if (!berth) return;
    // Either end of the place will do, whichever it is turned to already.
    const facing = this.turn + PI / 2;
    const heading = cos(facing - berth.heading) < 0 ? berth.heading + PI : berth.heading;
    const deep = over[1] - berth.at[1];
    this.pose.lets();
    this.fall = {
      ...{ at: berth.at, heading, from: [...over], turn: this.turn, past: null },
      takes: clamp(deep / SINKS, ...TAKES),
    };
    this.abreast(sea, facing, 1);
    // From here on it is so, whatever else happens. A save that is made now finds it on the bed.
    this.fell = { at: berth.at, heading, hour };
    this.dims = 0;
    this.heard.push({ what: 'falls', at: this.heart });
    this.to('falling');
  }

  /** A little to one side of whoever is there to see it, as long as it is still above them. */
  private abreast({ visitor }: Sea, way: number, share: number): void {
    const { fall } = this;
    const [hx, hy, hz] = this.heart;
    const [x, y, z] = visitor.position;
    if (!fall || !visitor.under || y > hy - 3 || hypot(x - hx, z - hz) > 60) return;
    const [sx, sz] = [cos(way), -sin(way)];
    const side = (hx - x) * sx + (hz - z) * sz < 0 ? -1 : 1;
    const to = [x + side * sx * ABREAST, y, z + side * sz * ABREAST] as const;
    if (!fall.past) {
      fall.past = [...to];
      return;
    }
    for (const k of [0, 1, 2] as const) fall.past[k] += (to[k] - fall.past[k]) * share;
  }

  private sink(sea: Sea, dt: number): void {
    const { fall, since, pose } = this;
    if (!fall) return;
    const { spine } = pose;
    const [a, b] = [spine[5] ?? this.over, spine[8] ?? this.over];
    const way = Math.atan2(a[0] - b[0], a[2] - b[2]);
    this.abreast(sea, way, 1 - Math.exp(-0.35 * dt));
    pose.falls(fall, since, (x, z, below) => sea.floor(x, z, below));
    this.wave = -9;
    this.song = 0;
    const t = since / fall.takes;
    // The last of them is the one beside its eye. It goes out as that comes by, and not before.
    const by = (this.heart[1] < sea.visitor.position[1] - 0.5 && t > 0.3) || t > 0.78;
    if (by) this.dims = min(1, this.dims + dt / 5);
    this.lit = (6 - 5 * ease(t, 0, 0.26)) * (1 - ease(this.dims, 0.2, 1));
    this.life = 0.45 * (1 - 0.75 * ease(t, 0, 0.3)) * (1 - this.dims);
    if (since >= fall.takes && since - dt < fall.takes) {
      this.landed = true;
      this.heard.push({ what: 'lands', at: this.heart });
    }
    if (since < fall.takes + SETTLES + STILL) return;
    if (this.far < FOUND) this.found = true;
    this.fall = null;
    // The same as from now on, so that nothing moves.
    this.laid = false;
    [this.asks, this.asked] = [70, 0];
    this.to('down');
  }

  /** It lies there. For some nights somebody else goes on calling for it, and gets no answer. */
  private rest(sea: Sea, dt: number, { hour, busy }: Listener): void {
    const { fell } = this;
    if (!fell) return;
    [this.lit, this.life, this.song] = [0, 0, 0];
    const { position } = sea.visitor;
    const off = hypot(position[0] - fell.at[0], position[2] - fell.at[2]);
    if (!this.laid && off < 260) {
      this.pose.lies(fell, (x, z, below) => sea.floor(x, z, below));
      // All of the bed has to be there before that is where it lies.
      this.laid = [-1, 0, 1].every(
        (k) =>
          sea.floor(fell.at[0] + 18 * k * sin(fell.heading), fell.at[2] + 18 * k * cos(fell.heading)) !==
          null,
      ); // prettier-ignore
    }
    this.far = this.laid ? this.nearest(position) : off;
    if (this.far < FOUND && !this.found && sea.visitor.under) {
      this.found = true;
      this.asked = 9;
    }
    if (sea.night < 0.5) {
      this.asked = 0;
      this.asks = 40;
      return;
    }
    const days = this.age(hour);
    if (busy || off > HEARD || (this.found && days > 2.2) || days < 0.2) return;
    this.asks -= dt;
    if (this.asks > 0 || this.asked >= (this.found ? 4 : 30) || this.far < 60) return;
    this.asks = 34 + 22 * this.random();
    this.asked++;
    // Right over it, or a good way beyond for somebody who knows already where it is.
    const past = this.found ? 150 / max(30, off) : 0;
    const [x, , z] = fell.at;
    this.heard.push({
      what: 'calls',
      at: [x + (x - position[0]) * past, HIGH - 4, z + (z - position[2]) * past],
    });
  }

  clear(): void {
    this.fell = this.fall = this.berth = null;
    this.found = this.laid = this.landed = false;
    this.nights = this.alone = this.asked = 0;
    this.counted = false;
    this.far = Infinity;
    this.heard.length = 0;
    this.to('abroad');
  }

  saveProvider(): SaveSectionProvider<NightSave> {
    return {
      key: 'last-night',
      version: 1,
      migrations: [],
      parse: (data) => saveSchema.parse(data),
      capture: () => {
        const { fell, found, nights, alone, counted } = this;
        return {
          ...{ nights, alone, counted, found },
          fell: fell && {
            ...{ hour: fell.hour, heading: fell.heading },
            ...{ x: fell.at[0], y: fell.at[1], z: fell.at[2] },
          },
        };
      },
      restore: ({ nights, alone, counted, fell, found }) => {
        this.clear();
        [this.nights, this.alone, this.counted, this.found] = [nights, alone, counted, found];
        if (!fell) return;
        const { x, y, z, heading, hour } = fell;
        this.fell = { at: [x, y, z], heading, hour };
        this.to('down');
      },
      reset: () => {
        this.clear();
      },
    };
  }
}
