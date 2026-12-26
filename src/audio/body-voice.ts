import type { SoundLayer } from './layer';
import type { Library } from './library';
import { takes } from './recorded/recording';

/** What fear does to a body, whoever is afraid and of whatever. */
export interface Nerves {
  /** From 0 to 1. */
  readonly fear: number;
  /** Seconds since something roared right beside them. */
  readonly struck: number;
  /** Another heart is being heard already, and that one means they are dying. */
  readonly hurt: boolean;
  /** They asked for sudden things to come more gently. */
  readonly gentle: boolean;
}

const hearts = takes('body/heart', 8);
const BLOOD = 'body/flow-blood-1';
/** How loud each is at the most. */
const LOUD = { heart: 0.34, blood: 0.26 } as const;
/** How far to its own side each copy of the blood is. */
const EAR = 0.85;
/** Seconds of beats that are laid out ahead, so that a slow frame never trips the heart. */
const AHEAD = 0.25;
/** Nothing under this is worth a heartbeat. */
const CALM = 0.06;
/** Seconds between two times that the same thing is said in words. */
const AGAIN = 100;

const { max, min, random } = Math;
const clamp = (value: number) => max(0, min(1, value));
const ease = (value: number, from: number, to: number) => {
  const t = clamp((value - from) / (to - from));
  return t * t * (3 - 2 * t);
};

/** Beats in a minute. */
export const paceOf = (fear: number): number => 52 + 104 * clamp(fear) ** 1.15;

/** How much of the heart and of the blood is to be heard, each from 0 to 1. */
export function bodyOf({ fear, struck, hurt, gentle }: Nerves): { heart: number; blood: number } {
  // The heart stops for the roar, and then runs on underneath whatever comes of it.
  const left = struck < 1.6 ? 0 : 0.5 * ease(struck, 1.6, 4) + 0.5 * ease(struck, 20, 45);
  const share = left * (gentle ? 0.6 : 1);
  return {
    heart: hurt ? 0 : share * ease(fear, 0.04, 0.2) * (0.3 + 0.7 * fear),
    blood: share * ease(fear, 0.28, 1) * (hurt ? 0.6 : 1),
  };
}

const words = [
  [0.85, 'Your heart races.'],
  [0.52, 'Blood rushes in your ears.'],
  [0.26, 'Your heart beats in your ears.'],
] as const;

/**
 * When everything else has gone, there is still a body. Its heart beats faster the closer the danger
 * is, and the blood goes past both ears with every beat. All of it is recorded: a heart through a
 * stethoscope, and water rushing, as far as either can be told from inside.
 */
export class BodyVoice implements SoundLayer {
  readonly bus = 'near';
  private context: AudioContext | null = null;
  private output: AudioNode | null = null;
  private library: Library | null = null;
  private caption: (text: string) => void = () => undefined;
  private next = 0;
  private last = '';
  private rush: ReturnType<BodyVoice['start']> = null;
  private still = 0;
  private now = 0;
  private raced = false;
  private readonly told = new Map<string, number>();

  connect(
    context: AudioContext,
    output: AudioNode,
    signal: AbortSignal,
    caption: (text: string) => void,
    library: Library,
  ): void {
    this.context = context;
    this.output = output;
    this.library = library;
    this.caption = caption;
    library.prepare([...hearts, BLOOD]);
    signal.addEventListener(
      'abort',
      () => {
        this.stop();
        this.context = this.output = this.library = null;
      },
      { once: true },
    );
  }

  private start() {
    const { context: ctx, output } = this;
    const buffer = this.library?.get(BLOOD);
    if (!ctx || !output || !buffer) return null;
    const [filter, swell, gain] = [ctx.createBiquadFilter(), ctx.createGain(), ctx.createGain()];
    filter.type = 'lowpass';
    gain.gain.value = 0;
    filter.connect(swell).connect(gain).connect(output);
    const sources = [-EAR, EAR].map((side) => {
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      const ear = ctx.createStereoPanner();
      ear.pan.value = side;
      source.connect(ear).connect(filter);
      source.start(0, random() * buffer.duration);
      return source;
    });
    return { sources, filter, swell, gain };
  }

  private beat(at: number, fear: number, loud: number): void {
    const { context: ctx, output, rush } = this;
    if (!ctx || !output) return;
    if (rush) {
      // It goes past just behind the beat, and never quite stops in between.
      rush.swell.gain.setTargetAtTime(1, at + 0.07, 0.045);
      rush.swell.gain.setTargetAtTime(0.28, at + 0.23, 0.1);
    }
    const others = hearts.filter((name) => name !== this.last);
    this.last = others[Math.floor(random() * others.length)] ?? this.last;
    const buffer = loud > 0 && this.library?.get(this.last);
    if (!buffer) return;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = 0.92 + 0.24 * fear + 0.02 * random();
    const gain = ctx.createGain();
    gain.gain.value = LOUD.heart * loud * (0.92 + 0.08 * random());
    source.connect(gain).connect(output);
    source.onended = () => {
      gain.disconnect();
    };
    source.start(at);
  }

  private say(fear: number): void {
    let text: string | undefined = words.find(([least]) => fear >= least)?.[1];
    if (fear > 0.7) this.raced = true;
    else if (this.raced && fear < 0.4) {
      this.raced = false;
      text = 'Your heart slows down.';
    } else if (this.raced) return;
    if (!text || this.now - (this.told.get(text) ?? -Infinity) < AGAIN) return;
    this.told.set(text, this.now);
    this.caption(text);
  }

  /** Call every frame. */
  set(nerves: Nerves, dt: number): void {
    const { context: ctx } = this;
    if (!ctx) return;
    this.now += dt;
    const { fear, struck, hurt } = nerves;
    const { heart, blood } = bodyOf(nerves);
    if (fear < CALM) {
      this.raced = false;
      this.still += dt;
      if (this.still > 4) this.stop();
    } else {
      this.still = 0;
      if (struck > 4 && !hurt) this.say(fear);
    }
    const now = ctx.currentTime;
    if (blood > 0.002) this.rush ??= this.start();
    if (this.rush) {
      const { gain, filter, sources } = this.rush;
      // A roar cuts it off. Otherwise it only ever slides.
      gain.gain.setTargetAtTime(LOUD.blood * blood, now, struck < 1.6 ? 0.05 : 0.4);
      filter.frequency.setTargetAtTime(240 + 620 * fear, now, 0.4);
      for (const { playbackRate } of sources)
        playbackRate.setTargetAtTime(0.75 + 0.45 * fear, now, 0.4);
    }
    if (fear < CALM) return;
    if (this.next < now) this.next = now + 0.04;
    while (this.next < now + AHEAD) {
      this.beat(this.next, fear, heart);
      this.next += (60 / paceOf(fear)) * (0.985 + 0.03 * random());
    }
  }

  stop(): void {
    const { rush } = this;
    this.rush = null;
    if (!rush) return;
    for (const source of rush.sources) source.stop();
    rush.gain.disconnect();
  }
}
