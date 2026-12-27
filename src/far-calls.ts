import type { WebAudio } from './audio';
import {
  SYSTEM_ORDER,
  audioCueId,
  discoveryId,
  type AudioCueId,
  type AudioHandle,
  type GameServices,
  type GameSystem,
  type Unsubscribe,
  type Vec3,
} from './contracts';
import { plumes } from './world/passages/plan';
import type { Strata } from './world/strata';

const { atan2, hypot, max, min, PI } = Math;

/** Something that can be heard over any distance, by whoever is at the right depth. */
export interface Caller {
  readonly cue: AudioCueId;
  /** What somebody hears, in words. It gives away nothing of what makes it. */
  readonly words: string;
  /** Where it is now, or null while nobody knows. */
  at(): Vec3 | null;
  /** It stays where it is, so somebody can swim there by ear. */
  readonly still: boolean;
  /** They have been there already. */
  known?(): boolean;
}

/** What makes a sound by itself, and lies where it always has. */
const stills: readonly (readonly [cue: string, discovery: string, words: string])[] = [
  ['far_chain', 'basin_mooring_stone', 'A chain drags over stone.'],
  ['far_bell', 'ruins_slung_block', 'One low bell.'],
  ['far_iron', 'expanse_laid_up_hull', 'Metal gives, and groans.'],
  ['far_pipes', 'fracture_parted_hull', 'Water breathes across something hollow.'],
  ['far_stones', 'fracture_level_gravel', 'Stone settles on stone.'],
  ['far_steel', 'expanse_reference_bar', 'A line hums, pulled tight.'],
  ['far_breath', 'expanse_great_fall', 'Air moves through something large.'],
];

/** Everything that lies still and can be heard. */
export function stillCallers({ content, discovery }: GameServices): Caller[] {
  const finds = stills.flatMap(([cue, name, words]): Caller[] => {
    const id = discoveryId(name);
    const at = content.discovery(id)?.location?.position;
    if (!at) return [];
    const known = () => discovery.isRecorded(id);
    return [{ cue: audioCueId(cue), words, at: () => at, still: true, known }];
  });
  const gas = plumes
    .filter(({ lift }) => lift > 0)
    .map(({ at }): Caller => ({
      ...{ cue: audioCueId('far_boil'), words: 'Something boils up without a stop.' },
      ...{ at: () => at, still: true },
    }));
  return [...finds, ...gas];
}

/** What a kind of animal sounds like from the far side of the sea. */
const voices = {
  giant: ['far_giant', 'A long low call.'],
  hoop: ['far_hoop', 'One hollow note, and then a lower one.'],
  over: ['far_over', 'A long clean note, that rises.'],
  stoop: ['far_trill', 'A long trill, sliding down.'],
} as const;

export const caller = (voice: keyof typeof voices, at: () => Vec3): Caller => {
  const [cue, words] = voices[voice];
  return {
    ...{ cue: audioCueId(cue), words, still: false },
    at() {
      const where = at();
      return where.every(Number.isFinite) ? where : null;
    },
  };
};

/** How much of the channel lets anything through at all, and how little ends it again. */
const [OPENS, SHUTS] = [0.25, 0.12];
/** At most so many at once, and so many that move about. */
const MOST = 5;
const MOVING = 2;
/** Radians between two of them at least, so that each has a direction of its own. */
const ASIDE = 0.5;
/** Metres from which it is worth the trouble, and how much further off something known seems. */
const LEAST = 90;
const KNOWN = 700;
/** Metres from the ear at which they are all put. What is left of them says how far off they are. */
const PUT = 45;
/** Metres over which they get fainter, down to so much. */
const FADES = 1000;
const FAINTEST = 0.38;
/** Over a sea that has drawn back this is faint, and still clear. */
const LEVEL = 0.6;
/** Hertz that arrive from nearby, and from the far end of the sea. */
const [SHARP, DULL] = [3600, 1100];
/** Seconds between two calls of one, between the first of each, and until all of them have gone. */
const EVERY = [9, 17] as const;
const TURN = 1.6;
const LEAVES = 1.2;
/** Seconds in which somebody can still find what they heard, metres from which it helps them, and there. */
const FOLLOWS = 900;
const HELPS = 115;
const THERE = 13;
const NEARBY = [10, 15] as const;
/** Seconds between two times that somebody is told what happened. */
const MENTIONED = 240;
const LOOK = 0.2;

const metres = (a: Vec3, b: Vec3) => hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const turned = (a: number, b: number) => Math.abs(((a - b + 3 * PI) % (2 * PI)) - PI);

/** Two of the same thing can't be told apart, but two animals answer each other. */
const alike = (a: Caller, b: Caller) => a.still && b.still && a.cue === b.cue;

interface Heard {
  readonly who: Caller;
  wait: number;
  said: boolean;
  sound: AudioHandle | null;
}

/** Whom somebody hears from there: new ones first, never two from one side, and not only animals. */
export function choose(callers: readonly Caller[], ear: Vec3): Caller[] {
  const ranked = callers
    .flatMap((who) => {
      const at = who.at();
      if (!at) return [];
      const far = metres(at, ear);
      if (far < LEAST) return [];
      const way = atan2(at[0] - ear[0], at[2] - ear[2]);
      return [{ who, way, rank: far + (who.known?.() ? KNOWN : 0) }];
    })
    .sort((a, b) => a.rank - b.rank);
  const taken: typeof ranked = [];
  for (const one of ranked) {
    if (taken.length >= MOST) break;
    if (taken.some(({ who, way }) => turned(way, one.way) < ASIDE || alike(who, one.who))) continue;
    const kin = taken.filter(({ who }) => who.still === one.who.still).length;
    if (kin >= (one.who.still ? MOST - MOVING : MOVING)) continue;
    taken.push(one);
  }
  return taken.map(({ who }) => who);
}

/**
 * One depth of the open sea lets sound go on for ever. Somebody who drifts into it hears what is far
 * away, each from where it really is. A few metres up or down there is nothing. Whatever lies still
 * goes on calling once they have come near it, so that they can find it.
 */
export class FarCalls implements GameSystem {
  readonly id = 'far-calls';
  /** Before the sea decides how quiet it is. */
  readonly order = SYSTEM_ORDER.audio - 2;
  /** How much of it they hear, from 0 to 1. */
  open = 0;
  private services: GameServices | null = null;
  private readonly off: Unsubscribe[] = [];
  private callers: readonly Caller[] = [];
  private heard: Heard[] = [];
  /** What they have heard and not found yet, and until when it helps them. */
  private readonly sought = new Map<Caller, { until: number; wait: number }>();
  private listening = false;
  private lookIn = 0;
  private now = 0;
  private told = -Infinity;

  constructor(
    private readonly audio: Pick<WebAudio, 'play' | 'remark'>,
    private readonly strata: Pick<Strata, 'channel'>,
    private readonly about: {
      moving(): readonly Caller[];
      /** In the open sea, or in something that swims there. */
      out(at: Vec3): boolean;
      /** Something is after them, and that is all they should hear. */
      busy(): boolean;
    },
    private readonly random: () => number = Math.random,
  ) {}

  init(services: GameServices): void {
    this.services = services;
    this.callers = stillCallers(services);
    this.off.push(
      services.bus.on('save:loaded', () => {
        this.leave(0);
        this.sought.clear();
        this.open = 0;
      }),
    );
  }

  private between([least, most]: readonly [number, number]): number {
    return least + (most - least) * this.random();
  }

  private leave(fade = LEAVES): void {
    for (const { sound } of this.heard) sound?.stop(fade);
    this.heard = [];
    this.listening = false;
  }

  update(dt: number): void {
    const { services, about } = this;
    if (!services || services.clock.paused || dt <= 0) return;
    this.now += dt;
    this.lookIn -= dt;
    if (this.lookIn > 0) return;
    this.lookIn = LOOK;
    const ear: Vec3 = services.render.camera.position.toArray();
    const out = services.world.sampleWater(ear).submerged && about.out(ear) && !about.busy();
    this.open = out ? this.strata.channel(ear) : 0;
    if (this.listening && this.open < SHUTS) this.leave();
    if (!this.listening && this.open > OPENS) this.arrive(ear);
    if (this.listening) this.call(ear);
    else if (out) this.lead(ear);
  }

  private arrive(ear: Vec3): void {
    this.listening = true;
    this.heard = choose([...this.callers, ...this.about.moving()], ear).map((who, i) => ({
      ...{ who, wait: 0.7 + i * TURN, said: false, sound: null },
    }));
    if (!this.heard.length || this.now - this.told < MENTIONED) return;
    this.told = this.now;
    this.audio.remark('The sea opens up. Sound comes from very far away here.');
  }

  private call(ear: Vec3): void {
    for (const one of this.heard) {
      one.wait -= LOOK;
      const at = one.who.at();
      if (one.wait > 0 || !at) continue;
      one.wait = this.between(EVERY);
      const far = max(1, metres(at, ear));
      const near = 1 - min(1, far / FADES);
      const share = min(1, PUT / far);
      const from = (k: 0 | 1 | 2) => ear[k] + (at[k] - ear[k]) * share;
      one.sound = this.audio.play(one.who.cue, {
        position: [from(0), from(1), from(2)],
        volume: LEVEL * this.open * (FAINTEST + (1 - FAINTEST) * near),
        dull: DULL * (SHARP / DULL) ** near,
        direct: true,
      });
      if (one.who.still) this.sought.set(one.who, { until: this.now + FOLLOWS, wait: 0 });
      if (one.said) continue;
      one.said = true;
      this.audio.remark(one.who.words, at);
    }
  }

  /** They have come after one of them. Close by it can be heard in any water. */
  private lead(ear: Vec3): void {
    for (const [who, one] of this.sought) {
      const at = who.at();
      const far = at ? metres(at, ear) : Infinity;
      if (!at || this.now > one.until || far < THERE) {
        this.sought.delete(who);
        continue;
      }
      one.wait -= LOOK;
      if (far > HELPS || one.wait > 0) continue;
      one.wait = this.between(NEARBY);
      this.audio.play(who.cue, { position: at, volume: 0.9 });
    }
  }

  dispose(): void {
    this.leave(0);
    for (const stop of this.off.splice(0)) stop();
    this.services = null;
  }
}
