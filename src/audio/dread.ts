import {
  SYSTEM_ORDER,
  audioCueId,
  type AudioCueId,
  type GameServices,
  type GameSystem,
  type Looming,
  type Unsubscribe,
  type Vec3,
} from '../contracts';
import type { Lull } from './lull';
import type { WebAudio } from './web-audio';
import { roarCues } from './who-speaks';

const { cos, exp, hypot, max, min, PI, sin } = Math;
const clamp = (value: number) => max(0, min(1, value));
const ease = (value: number, from: number, to: number) => {
  const t = clamp((value - from) / (to - from));
  return t * t * (3 - 2 * t);
};

/** What the place does to the ear, whoever is in it. */
export interface Surrounds {
  /** Metres of water overhead. */
  readonly depth: number;
  /** 0 by day, and 1 in the middle of the night. */
  readonly dark: number;
  /** Rock over their head, or all round them. */
  readonly closed: boolean;
  /** A hull or a room between them and all of it. */
  readonly walls: 'none' | 'hull' | 'home';
}

/** How frightening a place is by itself, from 0 to 1. */
export function gloomOf({ depth, dark, closed, walls }: Surrounds): number {
  if (walls === 'home') return 0;
  const wet = depth > 0;
  const place =
    0.62 * ease(depth, 22, 130) + (wet ? 0.26 * dark + (closed ? 0.3 : 0) : closed ? 0.24 : 0);
  return clamp(place) * (walls === 'hull' ? 0.6 : 1);
}

/** As quiet as it gets beside something dangerous that has not seen anybody. */
const CALM = 0.7;

/** What is left of the hush round something that they know well, and the fright of a first meeting. */
const KNOWN = 0.2;
const FIRST = 0.85;
/** How much of the fear of a place an old friend takes away. */
const COMFORT = 0.6;

const drawsBack = ({ strange = 1 }: Looming): number => KNOWN + (1 - KNOWN) * strange;

/** How quiet one of the large ones makes the water, from 0 to 1. */
export function hushOf(one: Looming): number {
  const { far, hush, mood, minds } = one;
  const [from, to] = hush;
  if (mood === 'striking' || mood === 'spent') return 0;
  const near = 1 - ease(far, to, from);
  if (!minds) return near * drawsBack(one);
  // One that has not seen anybody only makes the water uneasy. One that has makes it hold its breath.
  if (mood === 'calm') return CALM * near;
  return far < from * 1.4 ? max(mood === 'warning' ? 1 : 0.86, near) : near;
}

/**
 * How quiet it is on the side that one of them comes from. That side goes first, while there is still a
 * sea to be heard on the other one, and it never gets any quieter than all of it will.
 */
export function lullOf(one: Looming): number {
  const { far, hush, mood, minds } = one;
  if (mood === 'striking' || mood === 'spent') return 0;
  const [from, to] = hush;
  const near = 1 - ease(far, from - 0.3 * (from - to), 1.25 * from);
  return max(near * (minds ? (mood === 'calm' ? CALM : 1) : drawsBack(one)), hushOf(one));
}

/**
 * How frightened they are of one of them, from 0 to 1, by how near it really is. Something harmless
 * only makes their heart heard, unless they have never seen the like of it. Something that minds them
 * makes it run, up to the moment it strikes.
 */
export function fearOf({ far, hush: [from, to], mood, minds, strange }: Looming): number {
  if (mood === 'striking' || mood === 'spent') return 0;
  const near = clamp((from - far) / (from - 0.5 * to));
  if (!minds) return (strange === undefined ? 0.3 : FIRST * strange) * near;
  if (mood === 'calm' || far > from * 1.4) return 0.62 * near;
  return mood === 'warning' ? 0.5 + 0.5 * near : 0.34 + 0.6 * near;
}

/** How good it is to have one of them there, from 0 to 1. Hardly any of them is known that well. */
export function comfortOf({ far, hush: [from, to], strange = 1 }: Looming): number {
  return ease(1 - strange, 0.4, 0.9) * (1 - ease(far, to, from));
}

export interface Situation {
  looming(): readonly Looming[];
  surrounds(at: Vec3): Surrounds;
  /** Where the large ones are to be found, near or not. What is heard in the dark comes from there. */
  dens(): readonly Vec3[];
  /** Nothing is to be made up here. What there is to hear has been thought about already. */
  spoken(at: Vec3): boolean;
  /** How far everything alive has stopped to look up, from 0 to 1. */
  awed?(at: Vec3): number;
  /** What their body has not forgotten about this place, from 0 to 1, whatever is there now. */
  remembered?(at: Vec3): number;
}

/** How long the water stays quiet under a roar, and how long until it is itself again. */
const UNDER = 2.6;
const AFTER = 9;
/** Metres. Whatever is minded from less than this is only a fright, and has no music. */
const LARGE = 20;
/** Seconds between two times that a quiet side is mentioned, and how quiet it has to be for that. */
const MENTIONED = 180;
const ONE_SIDE = 0.55;
/** How many times faster a heart settles after the best of nights, on top of the once. */
const SETTLED = 1;
/** Seconds beside something that has not seen them until they are used to it. */
const USED = 70;

/** What may be heard in the dark in each place, more often what is named more often. */
const voices: Readonly<Record<string, readonly string[]>> = {
  arrival_basin: ['dark_moan', 'dark_warble'],
  submerged_ruins: ['dark_knock', 'dark_groan', 'dark_moan'],
  silent_city: ['dark_warble', 'dark_knock', 'dark_warble'],
  drowned_expanse: ['dark_moan', 'dark_swell', 'dark_moan', 'dark_groan'],
  the_fracture: ['dark_groan', 'dark_swell', 'dark_groan'],
  the_hollow: ['dark_warble', 'dark_groan', 'dark_moan'],
  the_sounding: ['dark_groan', 'dark_swell', 'dark_moan'],
};

/**
 * Fear, which is mostly what isn't there. When something large is near, or a place is wrong, the music
 * and the sea draw back until somebody can hear themselves breathe. It is a warning, and it can be
 * read: the quieter, the closer. What breaks it is a roar, and that comes only from right beside them.
 */
export class Dread implements GameSystem {
  readonly id = 'dread';
  /** After every animal has said where it is, and before anything is mixed. */
  readonly order = SYSTEM_ORDER.audio - 1;
  /** How far the world has drawn back, and how dark a place it is. Each from 0 to 1. */
  quiet = 0;
  gloom = 0;
  /** A roar has been heard, and whatever gave it has not given up. */
  roused = false;
  /** Something large has seen them, and it has roared and is after them. */
  watched = false;
  hunted = 0;
  /** What their own body makes of it, from 0 to 1, and seconds since something roared. */
  fear = 0;
  since = Infinity;
  /** The part of the quiet that means them. The rest of it is nothing to be afraid of. */
  uneasy = 0;
  private awed = 0;
  private afraid = 0;
  private worn = 0;
  private home = false;
  /** Something has noticed them, and is near enough to matter. */
  private stalked = false;
  private wanted = 0;
  private close = 0;
  private lookIn = 0;
  private calm = 0;
  /** Seconds until something is heard far off, and the quiet that goes before it. */
  private voiceIn = 40;
  private readonly off: Unsubscribe[] = [];
  private services: GameServices | null = null;
  private told = -Infinity;
  private toldSide = -Infinity;
  private now = 0;
  private last = '';

  constructor(
    private readonly audio: Pick<WebAudio, 'hush' | 'lull' | 'remark'>,
    private readonly situation: Situation,
    private readonly random: () => number = Math.random,
  ) {}

  init(services: GameServices): void {
    this.services = services;
    this.off.push(
      services.bus.on('audio:cue', ({ cue }) => {
        if (roarCues.has(cue)) this.roared();
      }),
      services.bus.on('save:loaded', () => {
        this.quiet =
          this.uneasy =
          this.awed =
          this.wanted =
          this.close =
          this.gloom =
          this.calm =
            0;
        this.fear = this.afraid = this.worn = 0;
        this.since = Infinity;
        this.roused = false;
        this.voiceIn = 40;
      }),
    );
  }

  private roared(): void {
    this.since = 0;
    this.roused = true;
    this.calm = 0;
    this.voiceIn = max(this.voiceIn, 60);
  }

  /** Five times a second. */
  private look({ render, world }: GameServices, dt: number): void {
    const { situation } = this;
    const at = render.camera.position.toArray();
    const around = situation.surrounds(at);
    const all = situation.looming();
    const comfort = max(0, ...all.map(comfortOf));
    this.gloom = gloomOf(around) * (1 - COMFORT * comfort);
    let [close, danger, fear, seen] = [0, false, 0, false];
    const lulls: (Lull & { readonly at: Vec3 })[] = [];
    // With their head out of the water they have a sky again.
    const under = around.depth > 0 ? 1 : 0.45;
    this.watched = this.stalked = false;
    this.hunted = 0;
    if (around.walls !== 'home')
      for (const one of all) {
        if (one.minds && (one.mood === 'warning' || one.mood === 'striking')) danger = true;
        if (one.minds && one.hush[0] > LARGE && (danger || one.mood === 'wary')) {
          this.watched = true;
          if (one.mood === 'striking') this.hunted = 1;
          else if (one.mood === 'warning') this.hunted = max(this.hunted, 0.3);
        }
        if (one.minds && one.mood !== 'calm' && one.mood !== 'spent')
          this.stalked ||= one.far < one.hush[0] * 1.4;
        // Nobody gets used to something that they have never seen before.
        if (one.minds ? one.mood !== 'calm' : one.strange === 1) seen = true;
        fear = max(fear, fearOf(one));
        close = max(close, hushOf(one) * under);
        const [dx, dy, dz] = [one.at[0] - at[0], one.at[1] - at[1], one.at[2] - at[2]];
        const long = hypot(dx, dy, dz);
        const much = lullOf(one) * under;
        if (much > 0 && long > 0)
          lulls.push({ at: one.at, way: [dx / long, dy / long, dz / long], much });
      }
    // Once it has roared the time for being quiet is over, for as long as it is still after somebody.
    this.calm = danger ? 0 : this.calm + dt;
    if (this.calm > 2.5 && this.since > UNDER) this.roused = false;
    if (!this.roused) this.hunted = 0;
    this.close = this.roused ? 0 : close;
    this.audio.lull(this.roused ? [] : lulls);
    // What does nothing for long enough is less to be afraid of, until it turns round.
    this.worn = clamp(this.worn + (fear > 0.2 && !seen ? dt / USED : -dt / 120));
    if (!seen) fear *= 1 - 0.6 * this.worn;
    // After the roar there is no more waiting. It runs for as long as they do.
    if (this.roused) fear = danger ? 1 : 0;
    // Nothing has to be there. The sea goes on as ever, and only their heart knows better.
    else if (around.walls !== 'home')
      fear = max(fear, (situation.remembered?.(at) ?? 0) * (1 - comfort));
    this.home = around.walls === 'home';
    const wet = around.depth > 0 ? (around.walls === 'hull' ? 0.6 : 1) : 0;
    this.afraid = fear * wet;
    const place = 0.42 * this.gloom;
    const roar = 1 - ease(this.since, UNDER, UNDER + (this.roused ? 1.5 : AFTER));
    this.awed = this.home ? 0 : (situation.awed?.(at) ?? 0);
    this.wanted = max(place, this.close, roar);

    const side = lulls.find(({ much }) => much > ONE_SIDE);
    if (side && !this.roused && this.quiet < 0.4 && this.now - this.toldSide > MENTIONED) {
      this.toldSide = this.now;
      this.audio.remark('The small sounds stop.', side.at);
    }
    if (this.close > 0.8 && this.now - this.told > MENTIONED) {
      this.told = this.now;
      this.audio.remark('Everything goes quiet.');
    }
    const may = this.gloom > 0.2 && this.close < 0.12 && !danger && this.since > 45;
    if (!may || this.awed > 0.05 || situation.spoken(at)) {
      this.voiceIn = max(this.voiceIn, 9);
      return;
    }
    this.voiceIn -= dt;
    // The sea stops to listen before there is anything to listen to.
    if (this.voiceIn < 5) this.listen(wet);
    if (this.voiceIn > 0) return;
    if (this.voiceIn > -4.5) {
      if (this.voiceIn + dt > 0) this.speak(at, world.regionAt(at) ?? '');
      this.listen(wet);
      return;
    }
    this.voiceIn = (108 - 68 * this.gloom) * (0.65 + 0.8 * this.random());
  }

  /** Everything stops, and there is only their own heart, in no hurry. */
  private listen(wet: number): void {
    this.wanted = max(this.wanted, 0.82);
    this.afraid = max(this.afraid, 0.22 * wet);
  }

  /** Something far away, and as a rule from where something really is. */
  private speak([x, y, z]: Vec3, region: string): void {
    const { random, situation } = this;
    const choice = voices[region] ?? ['dark_moan'];
    let name = choice[Math.floor(random() * choice.length)] ?? 'dark_moan';
    if (name === this.last) name = choice.find((other) => other !== name) ?? name;
    this.last = name;
    let least = Infinity;
    let way: Vec3 | null = null;
    for (const den of situation.dens()) {
      const far = hypot(den[0] - x, den[1] - y, den[2] - z);
      if (far < 60 || far > 420 || far >= least) continue;
      least = far;
      way = [(den[0] - x) / far, (den[1] - y) / far, (den[2] - z) / far];
    }
    const turn = random() * 2 * PI;
    way ??= [sin(turn) * 0.9, -0.42, cos(turn) * 0.9];
    const cue: AudioCueId = audioCueId(name);
    this.services?.bus.emit('audio:cue', {
      cue,
      position: [x + way[0] * 70, y + way[1] * 70, z + way[2] * 70],
    });
  }

  /** A roar silences everything at once. Otherwise it creeps up on them, and lets go more slowly. */
  private draw(quiet: number, wanted: number, dt: number): number {
    const rate = this.since < 0.4 ? 14 : wanted > quiet ? 0.55 : this.since < 20 ? 0.9 : 0.4;
    const now = quiet + (wanted - quiet) * (1 - exp(-rate * dt));
    return now < 0.004 && !wanted ? 0 : now;
  }

  update(dt: number): void {
    const { services } = this;
    if (!services || services.clock.paused || dt <= 0) return;
    this.now += dt;
    this.since += dt;
    this.lookIn -= dt;
    if (this.lookIn <= 0) {
      this.look(services, 0.2);
      this.lookIn = 0.2;
    }
    this.uneasy = this.draw(this.uneasy, this.wanted, dt);
    this.quiet = this.draw(this.quiet, max(this.wanted, this.awed), dt);
    this.audio.hush(this.quiet, this.gloom);
    // A heart is quick to start and takes its time to settle, but not behind a door.
    // Whoever has slept well is over it sooner, once it is over. Until then nothing is any easier.
    const over = this.roused || this.stalked ? 0 : (services.survival?.fresh ?? 0);
    const settles = this.home ? 0.4 : 0.11 * (1 + SETTLED * over);
    const beat = this.afraid > this.fear ? 0.9 : settles;
    this.fear += (this.afraid - this.fear) * (1 - exp(-beat * dt));
    if (this.fear < 0.01 && !this.afraid) this.fear = 0;
  }

  dispose(): void {
    for (const stop of this.off.splice(0)) stop();
    this.services = null;
  }
}
