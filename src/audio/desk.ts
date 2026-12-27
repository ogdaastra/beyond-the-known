import type { Listening, Vec3 } from '../contracts';
import { Surround, type Field } from './field';

/** Which part of the mix something belongs to. */
export type Bus =
  /** The explorer, what they hold, and the menus. It is always there. */
  | 'near'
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

/** How quiet a held breath makes the world, and how much of the music it takes away. */
export const HOLDS = 0.88;
const MUSIC_STOPS = 0.94;
/** What somebody who sleeps still hears of it, and seconds for most of it to go and to come back. */
const ASLEEP = 0.015;
const [DROPS_OFF, COMES_TO] = [0.4, 0.75];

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
  readonly world: GainNode;
  readonly loud: GainNode;
  readonly answer: GainNode;
  readonly music: GainNode;
  private readonly master: GainNode;
  private readonly murk: BiquadFilterNode;
  /** What stands in both ears. Whatever comes from inside the explorer goes round it. */
  private readonly ear: BiquadFilterNode;
  private readonly drum: GainNode;
  private readonly surround: Surround;
  private readonly help: GainNode;
  private readonly fields = new Map<Bus, Field>();
  private quiet = 0;
  private held = 0;
  private shut = 0;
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
    all.connect(low);
    low.connect(fold);
    fold.connect(over);
    over.connect(little);
    little.connect(this.master);

    this.near = gain(all, EVERYDAY);
    this.drum = gain(all);
    // With nothing in the way it changes nothing at all.
    this.ear = context.createBiquadFilter();
    this.ear.type = 'highshelf';
    this.ear.frequency.value = DULL;
    this.ear.gain.value = 0;
    this.ear.connect(this.drum);
    this.loud = gain(this.ear, ROAR);
    this.answer = gain(this.ear, EVERYDAY);
    this.music = gain(this.master, EVERYDAY);
    this.murk = context.createBiquadFilter();
    this.murk.type = 'lowpass';
    this.murk.frequency.value = OPEN;
    this.murk.Q.value = 0.2;
    this.murk.connect(this.ear);
    this.world = gain(this.murk, EVERYDAY);
    this.listen(listening);
  }

  listen(listening: Listening): void {
    this.surround.listen(listening);
    this.help.gain.value = HELP[listening === 'speakers' ? 'speakers' : 'headphones'];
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

  /** How soundly they sleep, from 0 to 1. Nothing comes through to them but what is in their head. */
  sleep(slept: number): void {
    if (slept === this.slept) return;
    const slide = slept > this.slept ? DROPS_OFF : COMES_TO;
    this.slept = slept;
    this.roused = this.context.currentTime + 3 * slide;
    this.score(slide);
    this.drum.gain.setTargetAtTime(this.through, this.context.currentTime, slide);
  }

  private score(slide: number): void {
    const left = (1 - MUSIC_STOPS * this.held) * this.awake;
    this.music.gain.setTargetAtTime(EVERYDAY * left, this.context.currentTime, slide);
  }
  private get awake(): number {
    return 1 - (1 - ASLEEP) * this.slept;
  }
  /** What gets past both ears. */
  private get through(): number {
    return (1 - (1 - LEFT) * this.shut) * this.awake;
  }

  private draw(slide: number): void {
    const quiet = Math.max(this.quiet, HOLDS * this.held);
    const now = this.context.currentTime;
    this.world.gain.setTargetAtTime(EVERYDAY * worldLevel(quiet), now, slide);
    this.murk.frequency.setTargetAtTime(worldEdge(quiet), now, slide);
  }

  /** How far their ears are shut, from 0 to 1. Call it as often as is convenient. */
  ears(shut: number): void {
    if (shut === this.shut || (shut && Math.abs(shut - this.shut) < 0.006)) return;
    this.shut = shut;
    const now = this.context.currentTime;
    this.ear.gain.setTargetAtTime(TAKES * shut, now, 0.03);
    // Somebody who is only just coming to hears it come back slowly, whatever their ears do.
    this.drum.gain.setTargetAtTime(this.through, now, now < this.roused ? COMES_TO : 0.03);
  }

  dispose(): void {
    const { near, world, loud, answer, music, master, murk, ear, drum } = this;
    for (const node of [near, world, loud, answer, music, master, murk, ear, drum])
      node.disconnect();
  }
}
