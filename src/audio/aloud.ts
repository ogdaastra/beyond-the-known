import {
  SYSTEM_ORDER,
  audioCueId,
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

/**
 * What gets out of the explorer without a word: awe, a breath that shakes once a fright is over, and an
 * empty stomach. Each has one cause, and never two at once, so that they stay rare.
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

  constructor(private readonly speaker: Speaker) {}

  init(services: GameServices): void {
    this.services = services;
    const { bus } = services;
    this.off.push(
      bus.on('player:medium-changed', ({ medium, around }) => {
        this.wet = medium === 'water' && around === undefined;
        this.awe = 0;
        this.catching = null;
      }),
      bus.on('shelter:changed', ({ inside }) => {
        this.indoors = inside ? 0 : Infinity;
        this.answered = false;
      }),
      bus.on('player:breath-held', () => {
        this.awe = this.taken = 0;
        this.catching = null;
      }),
      // One mouth, and it has just been used.
      bus.on('player:whistled', () => {
        this.awe = this.taken = 0;
        this.catching = null;
      }),
      bus.on('save:loaded', () => {
        this.marvelled.clear();
        this.frightened = this.answered = this.wet = false;
        this.awe = this.taken = this.calm = this.growlIn = this.smelled = 0;
        this.catching = null;
        this.rest = REST;
      }),
    );
  }

  /** In words the first time, and never again after that. */
  private say(what: string, name = what, volume = 1): void {
    const cue = this.told.has(what) ? `${name}_on` : name;
    this.told.add(what);
    this.rest = REST;
    this.services?.audio.play(audioCueId(cue), { volume });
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
    this.lookIn = 0.25;
    this.growl(services, 0.25);
  }

  dispose(): void {
    for (const stop of this.off.splice(0)) stop();
    this.services = null;
  }
}
