import type { Listening, Vec3 } from '../contracts';
import { Surround, type Field } from './field';
import { TwoEars, type Both } from './two-ears';
import type { WornEars } from './worn-ears';

/** Which part of the mix something belongs to. */
export type Bus =
  /** The explorer, what they hold, and the menus. It is always there. */
  | 'near'
  /** Their own voice, breath and blood, which reach them through their bones as well. */
  | 'bones'
  /** Water in an ear, right on the eardrum. Nothing can stand in the way of that. */
  | 'canal'
  /** Everything else in the world. It goes quiet when the world does. */
  | 'world'
  /** The few that the quiet was for. */
  | 'loud'
  /** What the walls give back. It is as loud as whatever they were given. */
  | 'answer'
  | 'music';

/** What is left of the world at its quietest. Not nothing: nothing sounds like a fault. */
const FLOOR = 0.03;
/**
 * A browser makes everything under the limit louder by this much, to make up for what is over it. Taking
 * it back from all but the roars leaves everyday sound as it was, and them half as loud again.
 */
const EVERYDAY = 1 / 1.56;
/** What a roar loses on its way round the head, given back. */
const ROAR = 1.45;
/** How much of the made-up overtones is let in. Good headphones play the note itself. */
const HELP = { speakers: 0.34, headphones: 0.12 } as const;
const OPEN = 20000;
const SHUT = 240;

/** Water in both ears: hertz from which it takes the edge off, how many decibels, and what is left of all of it. */
const DULL = 520;
const TAKES = -30;
const LEFT = 0.6;
/**
 * Water that stays in there takes more away: of the world, of what they hold in their hands, and of the
 * music. In somebody whose ears were filled with it, 20 to 50 dB were gone. But their own breath and
 * heart have no way out any more: in an ear that is shut their low notes were measured 20 to 40 dB
 * louder than in an open one. So the world is a thing far away, and their head is a small full room.
 */
const LODGED = {
  world: { hertz: 180, takes: -6, left: 0.45 },
  near: { hertz: 600, takes: -24, left: 0.6 },
  music: { hertz: 500, takes: -26, left: 0.45 },
  bones: { low: 480, booms: 13, high: 1600, takes: -17, left: 1.4 },
} as const;

/** How quiet a held breath makes the world, and how much of the music it takes away. */
const HOLDS = 0.88;
const MUSIC_STOPS = 0.94;
/**
 * What is left for somebody who has shut their eyes to listen: of their own breath and heart, of what
 * they hold in their hands, of the music, of the sea that lies all round, and of what the walls give
 * back. The rest is up to each sound that has a place (point.ts).
 */
const HEEDS = { bones: 0.2, near: 0.5, music: 0.04, round: 0.35, answer: 0.6 } as const;
/** How much more of the edge of a quiet world they make out. Directions are heard by that. */
const EDGE = 0.5;
/** Seconds for most of that. How well they listen has a slope of its own. */
const TURNS_TO = 0.08;
/** What somebody who sleeps still hears of it, and seconds for most of it to go and to come back. */
const ASLEEP = 0.015;
const [DROPS_OFF, COMES_TO] = [0.4, 0.75];

/** How quiet that makes it. Whoever holds their breath to listen shuts nothing out by it. */
export const shutOut = (held: number, heed: number): number => HOLDS * held * (1 - heed);
/** How loud the world is at so much quiet, from 0 to 1. */
export const worldLevel = (quiet: number): number => FLOOR + (1 - FLOOR) * (1 - quiet) ** 1.7;
/** Hertz above which the world can't be heard at so much quiet. The edge of every sound goes first. */
export const worldEdge = (quiet: number): number => OPEN * (SHUT / OPEN) ** quiet;

/**
 * A bend that leaves small sounds alone and folds loud low ones over, which gives them overtones. The
 * ear hears the note under a set of overtones even when the note itself is missing.
 */
function folded(): Float32Array<ArrayBuffer> {
  const curve = new Float32Array(1025);
  for (let i = 0; i < curve.length; i++) {
    const x = (i / 512 - 1) * 3.2;
    curve[i] = 0.6 * Math.tanh(x) + (0.7 * x * x) / (1 + x * x);
  }
  return curve;
}

/**
 * Where all of the sound comes together. The world is on a bus of its own, so that it can draw back and
 * leave the explorer alone with their own breath. At the end of it nothing is ever too loud, and what is
 * too low for a small speaker is given something that such a speaker can play.
 */
export class Desk {
  readonly near: GainNode;
  readonly bones: GainNode;
  readonly canal: GainNode;
  readonly world: GainNode;
  readonly loud: GainNode;
  readonly answer: GainNode;
  readonly music: GainNode;
  private readonly master: GainNode;
  private readonly murk: BiquadFilterNode;
  /** What stands in both ears. Whatever comes from inside the explorer goes round it. */
  private readonly ear: TwoEars;
  /** The same for the rest, which only water that stays in them does anything to. */
  private readonly others: Readonly<Record<'near' | 'bones' | 'music', TwoEars>>;
  private readonly drum: GainNode;
  private readonly surround: Surround;
  /** For what is compared with something else. It has the last of the tuning and nothing before it. */
  readonly trial: GainNode;
  /** All of the rest, but the music, and the music. */
  private readonly rest: readonly GainNode[];
  private readonly help: GainNode;
  private readonly fields = new Map<Bus, Field>();
  private readonly end: AudioNode;
  private meter: AnalyserNode | null = null;
  private quiet = 0;
  private held = 0;
  private heed = 0;
  private shut: Both = [0, 0];
  private lodged: Both = [0, 0];
  private slept = 0;
  /** When the world is as loud as ever again, by the clock of the sound. */
  private roused = 0;

  constructor(
    private readonly context: BaseAudioContext,
    level: number,
    listening: Listening = 'inzone',
  ) {
    const gain = (to: AudioNode, level = 1) => {
      const node = context.createGain();
      node.gain.value = level;
      node.connect(to);
      return node;
    };
    // The loudest moments are pressed down before they can break up. Everyday sound stays under it.
    const limit = context.createDynamicsCompressor();
    limit.threshold.value = -9;
    limit.knee.value = 6;
    limit.ratio.value = 14;
    limit.attack.value = 0.003;
    limit.release.value = 0.5;
    limit.connect(context.destination);
    this.end = limit;
    this.master = context.createGain();
    this.master.gain.value = level;
    this.surround = new Surround(context, limit, listening);
    this.master.connect(this.surround.input);

    const low = context.createBiquadFilter();
    low.type = 'lowpass';
    low.frequency.value = 150;
    const fold = context.createWaveShaper();
    fold.curve = folded();
    const over = context.createBiquadFilter();
    over.type = 'bandpass';
    over.frequency.value = 330;
    over.Q.value = 0.7;
    const little = context.createGain();
    this.help = little;
    const all = gain(this.master);
    const tunes = gain(this.master);
    this.trial = gain(this.master, EVERYDAY);
    this.rest = [all, tunes];
    all.connect(low);
    low.connect(fold);
    fold.connect(over);
    over.connect(little);
    little.connect(this.master);

    const { near, music, bones, world } = LODGED;
    this.others = {
      near: new TwoEars(context, all, [{ type: 'highshelf', hertz: near.hertz }]),
      music: new TwoEars(context, tunes, [{ type: 'highshelf', hertz: music.hertz }]),
      bones: new TwoEars(context, all, [
        { type: 'lowshelf', hertz: bones.low },
        { type: 'highshelf', hertz: bones.high },
      ]),
    };
    this.near = gain(this.others.near.input, EVERYDAY);
    this.bones = gain(this.others.bones.input, EVERYDAY);
    this.canal = gain(all, EVERYDAY);
    this.drum = gain(all);
    this.ear = new TwoEars(context, this.drum, [
      { type: 'highshelf', hertz: DULL },
      { type: 'highshelf', hertz: world.hertz },
    ]);
    this.loud = gain(this.ear.input, ROAR);
    this.answer = gain(this.ear.input, EVERYDAY);
    this.music = gain(this.others.music.input, EVERYDAY);
    this.murk = context.createBiquadFilter();
    this.murk.type = 'lowpass';
    this.murk.frequency.value = OPEN;
    this.murk.Q.value = 0.2;
    this.murk.connect(this.ear.input);
    this.world = gain(this.murk, EVERYDAY);
    this.listen(listening);
  }

  listen(listening: Listening): void {
    this.surround.listen(listening);
    this.help.gain.value = HELP[listening === 'speakers' ? 'speakers' : 'headphones'];
  }

  /** Whose ears it is all heard through, or null for the usual ones. */
  wear(ears: WornEars | null): void {
    this.surround.blink(() => {
      this.surround.wear(ears);
    });
  }

  /** Everything makes way for the trial, or comes back. */
  compare(on: boolean): void {
    for (const { gain } of this.rest)
      gain.setTargetAtTime(on ? 0 : 1, this.context.currentTime, on ? 0.08 : 0.3);
  }

  /** Where the head is now, and which way it is turned. */
  turn(at: Vec3, ahead: Vec3, up: Vec3): void {
    this.surround.turn(at, ahead, up);
  }

  /** The same group, for sounds that come from somewhere. */
  field(name: Bus): Field {
    let field = this.fields.get(name);
    if (!field) {
      field = this.surround.field(this[name]);
      this.fields.set(name, field);
    }
    return field;
  }

  /** All that reaches them from outside: not their own body, nor what they hold, nor the music. */
  get outside(): AudioNode {
    return this.drum;
  }

  /** All of it as it leaves the game, for whoever has to know it again when it comes back. */
  get out(): AnalyserNode {
    if (!this.meter) {
      this.meter = this.context.createAnalyser();
      this.meter.fftSize = 2048;
      this.end.connect(this.meter);
    }
    return this.meter;
  }

  bus(name: Bus): GainNode {
    return this[name];
  }

  volume(level: number): void {
    this.master.gain.setTargetAtTime(level, this.context.currentTime, 0.015);
  }

  /** How far the world has drawn back, from 0 to 1. Call it as often as is convenient. */
  hush(quiet: number): void {
    if (quiet === this.quiet || (quiet && Math.abs(quiet - this.quiet) < 0.004)) return;
    this.quiet = quiet;
    this.draw(0.25);
  }

  /**
   * How far they have shut everything out by holding their breath, from 0 to 1. Even the music stops
   * for that. A roar does not. Call it as often as is convenient.
   */
  hold(held: number): void {
    if (held === this.held || (held && Math.abs(held - this.held) < 0.004)) return;
    this.held = held;
    this.draw(0.06);
    this.score(0.06);
  }

  /**
   * How well they listen with their eyes shut, from 0 to 1. What is close gets out of the way, and what
   * is far comes forward. A breath that is held for it takes nothing from the world. Call it as often as
   * is convenient.
   */
  attend(heed: number): void {
    if (heed === this.heed || (heed && heed < 1 && Math.abs(heed - this.heed) < 0.004)) return;
    this.heed = heed;
    const now = this.context.currentTime;
    for (const name of ['bones', 'near', 'answer'] as const)
      this[name].gain.setTargetAtTime(EVERYDAY * this.left(HEEDS[name]), now, TURNS_TO);
    this.surround.attend(heed);
    this.field('world').recede(this.left(HEEDS.round));
    this.draw(TURNS_TO);
    this.score(TURNS_TO);
  }
  private left(share: number): number {
    return 1 - (1 - share) * this.heed;
  }

  /** How soundly they sleep, from 0 to 1. Nothing comes through to them but what is in their head. */
  sleep(slept: number): void {
    if (slept === this.slept) return;
    const slide = slept > this.slept ? DROPS_OFF : COMES_TO;
    this.slept = slept;
    this.roused = this.context.currentTime + 3 * slide;
    this.score(slide);
    this.drum.gain.setTargetAtTime(this.awake, this.context.currentTime, slide);
  }

  private score(slide: number): void {
    const left = (1 - MUSIC_STOPS * this.held) * this.left(HEEDS.music) * this.awake;
    this.music.gain.setTargetAtTime(EVERYDAY * left, this.context.currentTime, slide);
  }
  private get awake(): number {
    return 1 - (1 - ASLEEP) * this.slept;
  }

  private draw(slide: number): void {
    const quiet = Math.max(this.quiet, shutOut(this.held, this.heed));
    const now = this.context.currentTime;
    this.world.gain.setTargetAtTime(EVERYDAY * worldLevel(quiet), now, slide);
    this.murk.frequency.setTargetAtTime(worldEdge(quiet * (1 - EDGE * this.heed)), now, slide);
  }

  /**
   * How far each ear is shut, from 0 to 1, and how much water has stayed in it. Call it as often as is
   * convenient.
   */
  ears(shut: Both, lodged: Both): void {
    const slide = this.context.currentTime < this.roused ? COMES_TO : 0.03;
    for (const side of [0, 1] as const) {
      const [dull, water] = [shut[side], lodged[side]];
      const moved = Math.max(Math.abs(dull - this.shut[side]), Math.abs(water - this.lodged[side]));
      if (!moved || ((dull || water) && moved < 0.006)) continue;
      this.shut = side ? [this.shut[0], dull] : [dull, this.shut[1]];
      this.lodged = side ? [this.lodged[0], water] : [water, this.lodged[1]];
      const left = (share: number) => 1 - (1 - share) * water;
      const all = 1 - (1 - dull) * (1 - water);
      // Somebody who is only just coming to hears it come back slowly, whatever their ears do.
      this.ear.set(
        side,
        [TAKES * all, LODGED.world.takes * water],
        (1 - (1 - LEFT) * all) * left(LODGED.world.left),
        slide,
      );
      const { near, music, bones } = this.others;
      const { takes, booms, left: loud } = LODGED.bones;
      near.set(side, [LODGED.near.takes * water], left(LODGED.near.left), 0.03);
      music.set(side, [LODGED.music.takes * water], left(LODGED.music.left), 0.03);
      bones.set(side, [booms * water, takes * water], left(loud), 0.03);
    }
  }

  dispose(): void {
    const { near, bones, canal, world, loud, answer, music, master, murk, ear, drum } = this;
    const others = Object.values(this.others);
    for (const node of [near, bones, canal, world, loud, answer, music, master, murk, ear, drum])
      node.disconnect();
    for (const each of others) each.disconnect();
    this.meter?.disconnect();
  }
}
