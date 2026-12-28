import {
  SYSTEM_ORDER,
  audioCueId,
  type AudioHandle,
  type GameServices,
  type GameSystem,
  type Unsubscribe,
  type Vec3,
} from '../contracts';

/** What only the composition root can say about the explorer. */
export interface Speaker {
  /** At the controls, or in the cabin, of a vehicle. */
  aboard(): boolean;
  /** Their mask is over their face. */
  masked(): boolean;
  /** Their breath is held on purpose. */
  holding(): boolean;
  /** What their body makes of whatever is near, from 0 to 1, and seconds since it roared. */
  nerves(): { readonly fear: number; readonly struck: number };
  /** Their breathing stops under water, on a full chest, and goes on with a breath out. */
  stop(seconds: number): void;
  /** Where food is on the fire now. */
  cooking(): readonly Vec3[];
  /** Their stomach has just been heard. */
  growled?(): void;
  /** They are eating, drinking or binding a wound. */
  supplying?(): boolean;
  /** What music there is now, and which phrase of it was played at home last. */
  music?(): string | null;
  tune?(): number | null;
}

/** Seconds of saying nothing after anything they let out. */
const REST = 25;

/** Seconds between two breaths of awe, when it has a name and when it is only a voice far off. */
const AWE = [200, 900] as const;
/** Seconds that they forget to breathe for, and before the breath comes on land. */
const STUNNED = 2.4;
const TAKEN = 0.7;

/** Fear that shakes them, fear with a roar in it that does, and how little is left once it is over. */
const AFRAID = 0.62;
const ROARED = 0.4;
const OVER = 0.34;
/** Seconds since the roar, of calm, and between two such breaths. */
const PAST = 8;
const CALM = 2;
const SHAKEN = 90;
/** Seconds in which a breath let out at home says it already. */
const HOME = 7;

/** How empty a stomach is that speaks, and one that will not let it rest. */
const HUNGRY = 0.3;
const EMPTY = 0.12;
/** Seconds between two growls, when hungry and when empty. */
const GROWLS = [340, 170] as const;
/** Food left at which a smell is enough, metres that it reaches, and seconds to notice it. */
const PECKISH = 0.62;
const SMELL = 3;
const NOTICED = 4;

/** How little warmth makes teeth chatter, how much stops them, and what is as cold as it gets. */
const COLD = 0.32;
const WARM = 0.4;
const FROZEN = 0.12;
/** Seconds between two fits of it, when cold and when freezing. */
const FITS = [70, 34] as const;

/** Seconds from the last note of the music at home to the same tune under their breath. */
const RECALLED = 14;
/** Seconds of peace at home before they hum by themselves, and between two times. */
const CONTENT = 150;
const HUMMED = 600;
/** Seconds since a tape was put on in which nobody hums over it. */
const TAPE = 125;
/** The verses of the song that they know. */
const VERSES = 3;

/**
 * What gets out of the explorer without a word: awe, a breath that shakes once a fright is over, an empty
 * stomach, teeth in the cold, and a song at home when all is well. Each has one cause, and never two at once, so that they stay rare.
 */
export class Aloud implements GameSystem {
  readonly id = 'aloud';
  readonly order = SYSTEM_ORDER.audio + 5;
  private services: GameServices | null = null;
  private readonly off: Unsubscribe[] = [];
  /** What has been put into words already, and what they have marvelled at. */
  private readonly told = new Set<string>();
  private readonly marvelled = new Set<string>();
  private wet = false;
  private rest = 0;
  // Awe
  private sinceAwe = Infinity;
  private taken = 0;
  /** How strongly it comes with the next breath out. */
  private awe = 0;
  // A fright
  private frightened = false;
  private calm = 0;
  private sinceShaken = Infinity;
  private indoors = Infinity;
  /** The next breath in catches, and the one out after it. */
  private catching: 'in' | 'out' | null = null;
  // A stomach
  private lookIn = 0;
  private growlIn = 0;
  private smelled = 0;
  private answered = false;
  // The cold
  private chatterIn = 0;
  // Home, and nothing wrong anywhere
  private powered = false;
  private content = 0;
  private hummed = false;
  private sinceHum = Infinity;
  private sinceTape = Infinity;
  /** The player's own songs are on. */
  private own = false;
  private verse = 0;
  /** Seconds since there was any music, and whether it was that of this home. */
  private silent = Infinity;
  private cosy = false;
  private song: AudioHandle | null = null;

  constructor(private readonly speaker: Speaker) {}

  init(services: GameServices): void {
    this.services = services;
    const { bus } = services;
    this.off.push(
      bus.on('player:medium-changed', ({ medium, around }) => {
        this.wet = medium === 'water' && around === undefined;
        this.hush();
        this.awe = 0;
        this.catching = null;
      }),
      bus.on('shelter:changed', ({ inside, powered }) => {
        this.powered = powered;
        // The lights going out is not coming home again.
        if (inside && this.indoors < Infinity) return;
        this.indoors = inside ? 0 : Infinity;
        this.answered = this.hummed = false;
        this.cosy = false;
        this.content = 0;
      }),
      bus.on('player:breath-held', () => {
        this.hush();
        this.awe = this.taken = 0;
        this.catching = null;
      }),
      // One mouth, and it has just been used.
      bus.on('player:whistled', () => {
        this.hush();
        this.awe = this.taken = 0;
        this.catching = null;
      }),
      bus.on('music:own', ({ playing }) => {
        this.own = playing;
        this.sinceTape = 0;
        this.hush();
      }),
      bus.on('audio:cue', ({ cue }) => {
        if (!cue.startsWith('tape_')) return;
        this.sinceTape = 0;
        this.hush();
      }),
      bus.on('engine:paused', ({ paused }) => {
        if (paused) this.hush();
      }),
      bus.on('save:loaded', () => {
        this.hush();
        this.indoors = this.sinceHum = Infinity;
        this.hummed = this.powered = false;
        this.cosy = false;
        this.content = this.chatterIn = 0;
        this.marvelled.clear();
        this.frightened = this.answered = this.wet = false;
        this.awe = this.taken = this.calm = this.growlIn = this.smelled = 0;
        this.catching = null;
        this.rest = REST;
      }),
    );
  }

  /** In words the first time, and never again after that. */
  private say(what: string, name = what, volume = 1): AudioHandle | null {
    const cue = this.told.has(what) ? `${name}_on` : name;
    this.told.add(what);
    this.rest = REST;
    return this.services?.audio.play(audioCueId(cue), { volume }) ?? null;
  }

  /**
   * They have seen something great, or heard it. Under water their breathing stops until they remember
   * it, and on land the breath comes at once.
   */
  readonly marvel = (strength: number, name?: string): void => {
    const { speaker } = this;
    if (name !== undefined && this.marvelled.has(name)) return;
    if (this.sinceAwe < AWE[name === undefined ? 1 : 0] || speaker.holding()) return;
    if (name !== undefined) this.marvelled.add(name);
    this.sinceAwe = 0;
    this.catching = null;
    this.awe = strength;
    if (this.wet && !speaker.aboard()) speaker.stop(STUNNED);
    else this.taken = TAKEN;
  };

  /** Told of each breath under water. True when it has a sound of its own already. */
  readonly breathe = (out: boolean): boolean => {
    if (out && this.awe) {
      this.say('awe', 'awe_mask', this.awe);
      this.awe = 0;
    } else if (!out && this.catching === 'in') {
      this.catching = 'out';
      this.say('shaken', 'shaken_draw');
      return true;
    } else if (out && this.catching === 'out') {
      this.catching = null;
      this.say('shaken', 'shaken_mask');
    }
    return false;
  };

  private marvelling(dt: number): void {
    if (this.taken <= 0) return;
    this.taken -= dt;
    if (this.taken > 0) return;
    this.say('awe', this.speaker.masked() ? 'awe_mask' : 'awe', this.awe);
    this.awe = 0;
  }

  /** It is over, and only now does their chest find out. */
  private shake(dt: number): void {
    const { speaker } = this;
    const { fear, struck } = speaker.nerves();
    if (fear > AFRAID || (struck < 3 && fear > ROARED)) {
      this.frightened = true;
      this.catching = null;
    }
    this.calm = fear < OVER && struck > PAST ? this.calm + dt : 0;
    if (!this.frightened || this.calm < CALM || speaker.holding()) return;
    this.frightened = false;
    if (this.sinceShaken < SHAKEN || this.indoors < HOME) return;
    this.sinceShaken = 0;
    if (this.wet && !speaker.aboard()) this.catching = 'in';
    else this.say('shaken', speaker.masked() ? 'shaken_mask' : 'shaken');
  }

  private growl({ survival, render }: GameServices, dt: number): void {
    const food = survival?.food ?? 1;
    this.growlIn = food < HUNGRY ? Math.max(0, this.growlIn - dt) : 0;
    const [x, y, z] = render.camera.position.toArray();
    const near =
      food < PECKISH &&
      !this.answered &&
      this.indoors < Infinity &&
      this.speaker.cooking().some((at) => Math.hypot(at[0] - x, at[1] - y, at[2] - z) < SMELL);
    this.smelled = near ? this.smelled + dt : 0;
    // Nobody is hungry while they are afraid.
    if (this.rest > 0 || this.speaker.nerves().fear > 0.15) return;
    if (this.smelled > NOTICED) {
      this.answered = true;
      this.smelled = 0;
      this.say('stomach_smell', 'stomach_smell', 0.8);
    } else if (food < HUNGRY && this.growlIn <= 0) this.say('stomach');
    else return;
    this.speaker.growled?.();
    this.growlIn = GROWLS[food < EMPTY ? 1 : 0] * (0.8 + 0.4 * Math.random());
  }

  /** The jaw does as it likes, in fits. */
  private chatter({ survival }: GameServices, dt: number): void {
    const warmth = survival?.warmth ?? 1;
    if (warmth > WARM) this.chatterIn = 0;
    this.chatterIn = Math.max(0, this.chatterIn - dt);
    if (warmth > COLD || this.chatterIn || this.rest > 0 || this.speaker.holding()) return;
    this.say('teeth');
    this.chatterIn = FITS[warmth < FROZEN ? 1 : 0] * (0.75 + 0.5 * Math.random());
  }

  /** They break off, as anybody does. */
  private hush(): void {
    this.song?.stop(0.35);
    this.song = null;
  }

  /** Nobody hums who is cold, hungry, hurt or on their guard. */
  private well({ survival }: GameServices): boolean {
    const { speaker } = this;
    if (this.indoors === Infinity || !this.powered || this.wet) return false;
    if (speaker.aboard() || speaker.masked() || speaker.holding()) return false;
    if (speaker.nerves().fear > 0.1 || speaker.supplying?.()) return false;
    const { warmth = 1, condition = 1, food = 1, water = 1, bends } = survival ?? {};
    return (
      Math.min(food, water) > 0.35 && warmth > 0.5 && condition > 0.6 && (bends?.level ?? 0) < 0.05
    );
  }

  /**
   * At home, with nothing wrong anywhere, they hum. If there was music it is the tune of that. Otherwise
   * it is an old song from Earth, and each time it goes on where they left it.
   */
  private hum(services: GameServices, dt: number): void {
    const { speaker } = this;
    const well = this.well(services);
    this.content = well ? this.content + dt : 0;
    this.sinceHum += dt;
    this.sinceTape = this.own ? 0 : this.sinceTape + dt;
    const playing = speaker.music?.() ?? null;
    this.silent = playing ? 0 : this.silent + dt;
    if (playing) this.cosy = playing === 'rest';
    if (!well || playing) this.hush();
    if (!well || playing || this.hummed || this.rest > 0 || this.sinceTape < TAPE) return;
    if (this.silent < RECALLED) return;
    const tune = speaker.tune?.() ?? null;
    if (this.cosy && tune !== null) {
      this.song = this.say('hum_tune', `hum_tune_${String(tune + 1)}`);
    } else {
      if (this.content < CONTENT || this.sinceHum < HUMMED) return;
      this.song = this.say('hum_song', `hum_song_${String(this.verse + 1)}`);
      this.verse = (this.verse + 1) % VERSES;
    }
    this.hummed = true;
    this.sinceHum = 0;
  }

  update(dt: number): void {
    const { services } = this;
    if (!services || services.clock.paused || dt <= 0) return;
    this.rest = Math.max(0, this.rest - dt);
    this.sinceAwe += dt;
    this.sinceShaken += dt;
    this.indoors += dt;
    this.marvelling(dt);
    this.shake(dt);
    this.lookIn -= dt;
    if (this.lookIn > 0) return;
    this.lookIn = Math.max(0, this.lookIn + 0.25);
    this.chatter(services, 0.25);
    this.growl(services, 0.25);
    this.hum(services, 0.25);
  }

  dispose(): void {
    for (const stop of this.off.splice(0)) stop();
    this.hush();
    this.services = null;
  }
}
