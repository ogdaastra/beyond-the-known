import {
  SYSTEM_ORDER,
  audioCueId,
  type GameServices,
  type GameSystem,
  type Unsubscribe,
  type Vec3,
} from '../contracts';
import { BAR, due, enters, LAST, LEAD, phrases, type Singer } from '../core/song-notes';
import { IN_WATER } from './ear';
import { apart, ease } from './sea';

const { floor, max, min } = Math;

/** One of the largest animals, and which phrase is its own. */
export interface Singing {
  readonly who: Singer;
  /** Where its voice comes from, however far off that is. */
  at(): Vec3;
  /** Somebody small has come close, and it has not made up its mind to be heard yet. */
  holds(): boolean;
  /** It is in the middle of its phrase, or the others are, so it has nothing else to say. */
  busy(on: boolean): void;
  /** A note comes out of it now. */
  note(): void;
}

export interface Gathering {
  /** The one place that all of them sing to. */
  readonly place: Vec3;
  /** Seconds of the planet's day at which they do. */
  readonly hour: number;
  readonly day: number;
}

/** Metres round that place in which all of it is heard, and where nothing more of it is than elsewhere. */
const CLEAR = 6;
const GONE = 48;
/** The one below is further down than any of them, and hardly comes through even there. */
const FAINT = 24;
/** How far off each of them seems to be there. */
const SEEMS = 62;
/** Between two songs the one below is this many times as far. */
const HUSHED = 2.6;
/** Metres after which nothing is left of a phrase. */
const LOST = 420;
/** Seconds before the hour, and after the end, in which none of them says anything. */
const BEFORE = 50;
const AFTER = 40;
/** Seconds of the whole of it, with the last call that nobody joins in with. */
export const LASTS = BAR * (LAST + 2);
/** Seconds from one time that each sings by itself to the next. No two of them are the same. */
const ALONE: Readonly<Record<Singer, number>> = {
  ...{ hill: 276, bus: 264, hoop_1: 312, hoop_2: 348, hoop_3: 336, over_1: 288, over_2: 324 },
};
/** Seconds until the words for a phrase are worth saying again. */
const WORDS = 420;

/** How much of what is gathered in that place reaches an ear there, from 0 to 1. */
export const gathered = (ear: Vec3, place: Vec3, gone = GONE): number =>
  1 - ease(apart(ear, place), min(CLEAR, gone / 2), gone);

/** How far away a voice seems to somebody, when it really is so far off. */
export const seems = (far: number, share: number): number =>
  min(far, 1 / (share / SEEMS + (1 - share) / max(1, far)));

/** Seconds since the last time that it was that hour of the day. */
const since = (hour: number, { hour: at, day }: Gathering): number =>
  (((hour - at) % day) + day) % day;

/**
 * The call that the song begins with, counted from the start of the game's clock, or null when it is not
 * the time for it. It can be told at any moment, so the song goes on whether or not anybody is there.
 */
export function beginning(elapsed: number, hour: number, gathering: Gathering): number | null {
  const gone = since(hour, gathering);
  // To the millisecond, or what is left over of a sum could make it another call from one frame to the next.
  return gone < LASTS + BAR ? Math.ceil(Math.round((elapsed - gone) * 1000) / (BAR * 1000)) : null;
}

/** In the last quiet before it, or in the first after it. */
const waits = (hour: number, gathering: Gathering): boolean => {
  const gone = since(hour, gathering);
  return gone > gathering.day - BEFORE || gone < LASTS + BAR + AFTER;
};

interface Voice {
  readonly cue: string;
  readonly from: Vec3;
  readonly left: number;
}

/**
 * Each of the giants has a few notes of its own, and sings them now and then, whoever is there. Once a
 * day all of them do. The one in the deep calls on every beat as it always does, and they answer it, one
 * after another. Each of them begins just so much too early as its voice needs to come to one place in
 * the sea, so that there, and nowhere else, all of them are in time.
 */
export class Song implements GameSystem {
  readonly id = 'song';
  /** After the giants, who have gone on by now. */
  readonly order = SYSTEM_ORDER.gameplay + 1;
  /** How much of the song somebody hears where they are, from 0 to 1. */
  heard = 0;
  /** What is on its way through the water. */
  private travelling: Voice[] = [];
  private notes: { readonly one: Singing; readonly at: number }[] = [];
  private readonly sung = new Map<Singer | 'deep', number>();
  private readonly said = new Map<string, number>();
  private last = -1;
  private services: GameServices | null = null;
  private off: Unsubscribe | null = null;
  private readonly ear: [number, number, number] = [0, 0, 0];

  constructor(
    private readonly all: () => readonly Singing[],
    /** Where the call of the deep comes from now. */
    private readonly deep: () => Vec3 | null,
    readonly gathering: Gathering,
  ) {}

  init(services: GameServices): void {
    this.services = services;
    this.off = services.bus.on('save:loaded', () => {
      this.reset();
    });
  }

  private reset(): void {
    this.travelling = [];
    this.notes = [];
    this.sung.clear();
    this.last = -1;
  }

  /** Somebody could be there before it is over. Its recordings should be too. */
  get near(): boolean {
    const { services, gathering, ear } = this;
    if (!services || apart(ear, gathering.place) > 320) return false;
    const gone = since(services.sky?.seconds ?? 0, gathering);
    return gone > gathering.day - 150 || gone < LASTS;
  }

  /** Whether one that sings by itself every so often does it after this call. */
  private alone(who: Singer, hour: number): boolean {
    const every = ALONE[who];
    const turn = (at: number) => floor((at + every * 0.37) / every);
    return turn(hour) !== turn(hour - BAR);
  }

  update(): void {
    const { services, gathering, ear } = this;
    if (!services || services.clock.paused) return;
    const { elapsed: now } = services.clock;
    const hour = services.sky?.seconds ?? now;
    services.render.camera.position.toArray(ear);
    const { place } = gathering;
    // A clock that was set back, or a night that was slept through, is another time.
    if (this.last >= 0 && (now < this.last || now - this.last > BAR)) this.reset();
    const fresh = this.last < 0;
    this.last = now;
    const first = beginning(now, hour, gathering);
    const silent = waits(hour, gathering);
    const share = gathered(ear, place);
    const bar = floor(now / BAR);
    const joined = first === null ? -1 : bar - first;
    const on = joined >= 0 && joined <= LAST + 1;
    this.heard = on ? share : 0;
    for (const one of this.all()) one.busy(on);

    const from = this.deep();
    if (from) {
      // Too deep for anybody else to hear. It calls whether they do or not.
      const faint = gathered(ear, place, FAINT);
      const late = apart(from, ear) / IN_WATER;
      const call = floor((now - late) / BAR);
      if (!fresh && faint > 0.02 && this.sung.get('deep') !== call)
        this.speak('song_deep', from, (SEEMS / faint) * (on ? 1 : HUSHED));
      this.sung.set('deep', call);
      const below = apart(from, place) / IN_WATER;
      for (const one of this.all()) this.lead(one, below, first, silent, hour, now, fresh);
    }

    this.notes = this.notes.filter(({ one, at }) => {
      if (at > now) return true;
      one.note();
      return false;
    });
    this.travelling = this.travelling.filter(({ cue, from: at, left }) => {
      const far = apart(at, ear);
      if (now < left + far / IN_WATER) return true;
      if (far < LOST || share > 0.02) this.speak(cue, at, seems(far, share));
      return false;
    });
  }

  /** Lets one of them begin, once it is time for it. */
  private lead(
    one: Singing,
    below: number,
    first: number | null,
    silent: boolean,
    hour: number,
    now: number,
    fresh: boolean,
  ): void {
    const { who } = one;
    const at = one.at();
    if (!Number.isFinite(at[0])) return;
    // What the deep has said is there after `below`, and this voice after its own way.
    const early = below + enters(who) - apart(at, this.gathering.place) / IN_WATER;
    const call = floor((now - early) / BAR);
    const before = this.sung.get(who);
    this.sung.set(who, call);
    if (fresh || before === undefined || before === call) return;
    const nth = first === null ? -1 : call - first;
    const all = nth >= phrases[who].joins && nth <= LAST;
    if (!all && (silent || !this.alone(who, hour - (now - call * BAR)))) return;
    if (one.holds()) return;
    const begins = call * BAR + early;
    this.travelling.push({ cue: `song_${who}`, from: [...at], left: begins });
    const { notes } = phrases[who];
    const start = due(notes[0]?.[0] ?? 0);
    for (const [pulse] of notes) this.notes.push({ one, at: begins + LEAD + due(pulse) - start });
  }

  /** It comes from over there, and is as loud as something so many metres off. */
  private speak(name: string, from: Vec3, metres: number): void {
    const { ear, services, last: now } = this;
    const far = max(0.1, apart(from, ear));
    const share = metres / far;
    const before = this.said.get(name);
    const quiet = before !== undefined && now >= before && now - before < WORDS;
    if (!quiet) this.said.set(name, now);
    services?.bus.emit('audio:cue', {
      cue: audioCueId(quiet ? `${name}_on` : name),
      position: [
        ear[0] + (from[0] - ear[0]) * share,
        ear[1] + (from[1] - ear[1]) * share,
        ear[2] + (from[2] - ear[2]) * share,
      ],
    });
  }

  dispose(): void {
    this.off?.();
    this.services = this.off = null;
  }
}
