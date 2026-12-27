import type { Audition, Ears, Listening } from '../contracts';
import { bearing, Surround, type Field } from './field';
import { fetchEars, open } from './heads';
import type { Heard } from './ear-bench';
import kin from './ear-kin.json';
import { headOf, type Point } from './point';
import { WornEars } from './worn-ears';

/** What the browser hears with, which is how the game was tuned. */
export const USUAL: Ears = 'usual';
const names: readonly Ears[] = kin.names;

/** Seconds that it takes to run round them once, and rounds until it is as high or low again. */
const LAP = 7;
const WAVE = 3;
/** Degrees that it goes up and down on the way. */
const LIFT = 40;
/** Seconds to go over from one pair of ears to another. */
const OVER = 0.02;
/** Small claws and nothing else: high tones enough to tell heads apart, and a hundred beginnings. */
const takes = [1, 2, 3].map((take) => `animals/picker-patter-${String(take)}`);
/** Seconds that each take dies away for. The next one begins in there, so that the feet never stop. */
const FADES = 0.35;
/** Sharp little steps: the loudest of them reach 0.9 before they have a direction. */
const LEVEL = 1;

/** Where it is, so many seconds after it began in front of them. */
export function whereAt(seconds: number): readonly [turn: number, lift: number] {
  const laps = Math.max(0, seconds) / LAP;
  return [(laps * 360) % 360, LIFT * Math.sin((2 * Math.PI * laps) / WAVE)];
}

interface Pair {
  readonly gate: GainNode;
  readonly surround: Surround;
  readonly point: Point;
  readonly worn: WornEars | null;
}

const opened = new Map<string, Promise<Heard>>();
/** Ears, ready to be put on. They stay ready, since a test asks for the same ones again and again. */
export function earsFor(ears: Ears, rate: number): Promise<Heard> {
  const key = `${ears} ${String(rate)}`;
  let heard = opened.get(key);
  if (!heard) {
    heard = fetchEars(ears).then((bytes) =>
      open(bytes, rate, () => new Promise((done) => window.setTimeout(done))),
    );
    opened.set(key, heard);
    heard.catch(() => opened.delete(key));
  }
  return heard;
}

/** One sound that runs round them, to be heard through one pair of ears and then through another. */
export class EarAudition implements Audition {
  readonly names = names;
  private readonly pairs = new Map<Ears, Promise<Pair>>();
  private readonly here = new Map<Ears, Pair>();
  private readonly input: GainNode;
  private source: AudioBufferSourceNode | null = null;
  private began = 0;
  private over = false;

  constructor(
    private readonly context: BaseAudioContext,
    private readonly output: AudioNode,
    private readonly listening: Listening,
    private readonly load: (take: string) => Promise<AudioBuffer | null>,
    private readonly ended: () => void,
  ) {
    this.input = context.createGain();
    this.input.gain.value = LEVEL;
  }

  unlike(one: Ears, other: Ears): number {
    return kin.unlike[names.indexOf(one)]?.[names.indexOf(other)] ?? 0;
  }

  async ready(ears: readonly Ears[]): Promise<void> {
    for (const [name, pair] of this.here) if (!ears.includes(name)) this.put(name, pair);
    await Promise.all([this.begin(), ...ears.map((name) => this.pair(name))]);
  }

  private pair(name: Ears): Promise<Pair> {
    let pair = this.pairs.get(name);
    if (!pair) {
      pair = this.make(name);
      this.pairs.set(name, pair);
      pair.catch(() => this.pairs.delete(name));
    }
    return pair;
  }

  private async make(name: Ears): Promise<Pair> {
    const { context, output, listening } = this;
    let worn: WornEars | null = null;
    if (name !== USUAL) {
      const heard = await earsFor(name, context.sampleRate);
      worn = await WornEars.make(context, 1);
      worn.wear(heard);
    }
    const surround = new Surround(context, output, listening);
    surround.wear(worn);
    const field: Field = surround.field(output);
    const gate = context.createGain();
    gate.gain.value = 0;
    this.input.connect(gate);
    const point = field.point();
    point.along(() => {
      const [x, y, z] = bearing(...this.where());
      return [2 * x, 2 * y, 2 * z];
    });
    point.refDistance = 2;
    gate.connect(point.input);
    const pair = { gate, surround, point, worn };
    this.here.set(name, pair);
    if (this.over) this.put(name, pair);
    return pair;
  }

  private put(name: Ears, { gate, point, worn }: Pair): void {
    this.here.delete(name);
    this.pairs.delete(name);
    this.input.disconnect(gate);
    gate.disconnect();
    point.drop();
    worn?.dispose();
  }

  private async begin(): Promise<void> {
    if (this.source || this.over) return;
    const { context } = this;
    const source = (this.source = context.createBufferSource());
    const parts = (await Promise.all(takes.map(this.load))).filter((take) => take !== null);
    const [first] = parts;
    if (!first) throw new Error('There is nothing to hear');
    const rate = first.sampleRate;
    const lapse = Math.round(FADES * rate);
    const length = parts.reduce((sum, part) => sum + part.length - lapse, 0);
    const whole = context.createBuffer(1, length, rate);
    const mix = whole.getChannelData(0);
    let at = 0;
    for (const part of parts) {
      for (const [i, value] of part.getChannelData(0).entries()) {
        const to = (at + i) % length;
        mix[to] = (mix[to] ?? 0) + value;
      }
      at += part.length - lapse;
    }
    source.buffer = whole;
    source.loop = true;
    source.connect(this.input);
    this.began = context.currentTime;
    source.start();
  }

  /** From the beginning again, straight ahead of them. */
  again(): void {
    this.began = this.context.currentTime;
  }

  listen(ears: Ears | null): void {
    const now = this.context.currentTime;
    for (const [name, { gate }] of this.here)
      gate.gain.setTargetAtTime(name === ears ? 1 : 0, now, OVER);
  }

  where(): readonly [turn: number, lift: number] {
    return whereAt(this.context.currentTime - this.began);
  }

  update(): void {
    for (const { point } of this.here.values()) point.turn(ahead);
  }

  stop(): void {
    if (this.over) return;
    this.over = true;
    try {
      this.source?.stop();
    } catch {
      // It was still on its way.
    }
    for (const [name, pair] of [...this.here]) this.put(name, pair);
    this.input.disconnect();
    this.ended();
  }
}
const ahead = headOf([0, 0, 0], [0, 0, -1], [0, 1, 0]);
