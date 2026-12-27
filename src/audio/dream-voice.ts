import type { SoundLayer } from './layer';
import type { Library } from './library';
import { animalRecordings } from './recorded/animals';
import { takes } from './recorded/recording';

const { exp, max, min, random, round } = Math;

const WATER = 'body/flow-water-1';
const DEEP = 'world/sea-deep-1';
const hearts = takes('body/heart', 8);
/** How fast everything is played. A dream is an octave lower than the day. */
const SLOW = 0.5;
const LOUD = { water: 0.15, deep: 0.3, voice: 0.42, heart: 0.42 } as const;
/** Hertz. Ears that are asleep let hardly more in. */
const SHUT = 620;
/** Seconds that a room rings for in a dream. No real one ever did. */
const RINGS = 5.5;
/** Seconds to come, and to go when it ends by itself and when it is cut off. */
const [COMES, GOES, BREAKS] = [2.6, 1.5, 0.09];

export interface DreamSound {
  /** Seconds that it lasts. */
  readonly span: number;
  /** The cue of an animal that they heard, in the place that they dream of. */
  readonly voice: string | null;
  readonly bad: boolean;
  /** They asked for sudden things to come more gently. */
  readonly gentle: boolean;
}

/** An empty hall that is far too large. */
function hall(ctx: BaseAudioContext): AudioBuffer {
  const buffer = ctx.createBuffer(2, round(ctx.sampleRate * RINGS), ctx.sampleRate);
  for (let side = 0; side < 2; side++) {
    const samples = buffer.getChannelData(side);
    let dull = 0;
    for (let i = 0; i < samples.length; i++) {
      const t = i / samples.length;
      // The far walls give back less and less of anything high.
      dull += (random() * 2 - 1 - dull) * (0.5 - 0.42 * t);
      samples[i] = dull * exp(-5.2 * t) * min(1, t * 40);
    }
  }
  return buffer;
}

/**
 * What is heard asleep: water, from the inside, and somewhere in it the voice of an animal that they
 * really heard, an octave down and in a hall with no walls. In a bad one there is a heart as well.
 */
export class DreamVoice implements SoundLayer {
  readonly bus = 'near';
  private context: AudioContext | null = null;
  private output: AudioNode | null = null;
  private library: Library | null = null;
  private caption: (text: string) => void = () => undefined;
  private playing: {
    readonly gain: GainNode;
    readonly sources: AudioScheduledSourceNode[];
  } | null = null;

  connect(
    context: AudioContext,
    output: AudioNode,
    signal: AbortSignal,
    caption: (text: string) => void,
    library: Library,
  ): void {
    Object.assign(this, { context, output, library, caption });
    signal.addEventListener(
      'abort',
      () => {
        this.end(true);
        this.context = this.output = this.library = null;
      },
      { once: true },
    );
  }

  /** Have what tonight needs. The veil is down while this waits, so it never waits long. */
  async ready({ voice, bad }: DreamSound): Promise<void> {
    const { library } = this;
    if (!library) return;
    const names = [WATER, DEEP, ...(bad ? hearts : []), ...this.takesOf(voice).slice(0, 2)];
    await Promise.all(names.map((name) => library.load(name)));
  }

  private takesOf(voice: string | null): readonly string[] {
    for (const [cue, { takes: all }] of animalRecordings) if (cue === voice) return all;
    return [];
  }

  begin({ span, voice, bad, gentle }: DreamSound): void {
    const { context: ctx, output, library } = this;
    this.end(true);
    if (!ctx || !output || !library) return;
    const now = ctx.currentTime;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(1, now + COMES);
    gain.connect(output);
    const shut = ctx.createBiquadFilter();
    shut.type = 'lowpass';
    shut.frequency.value = SHUT;
    shut.Q.value = 0.3;
    shut.connect(gain);
    const wet = ctx.createConvolver();
    wet.buffer = hall(ctx);
    wet.connect(shut);

    const sources: AudioScheduledSourceNode[] = [];
    const play = (
      name: string,
      {
        at = now,
        level,
        speed = SLOW,
        to,
        loop = false,
      }: {
        at?: number;
        level: number;
        speed?: number;
        to: readonly AudioNode[];
        loop?: boolean;
      },
    ) => {
      const buffer = library.get(name);
      if (!buffer) return;
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = loop;
      source.playbackRate.value = speed;
      const own = ctx.createGain();
      own.gain.value = level;
      source.connect(own);
      for (const node of to) own.connect(node);
      source.start(at);
      sources.push(source);
    };
    play(WATER, { level: LOUD.water, to: [shut], loop: true });
    play(DEEP, { level: LOUD.deep, speed: 0.7, to: [shut], loop: true });
    // Twice, and the second time from nearer.
    const voices = this.takesOf(voice);
    for (const [i, part] of [0.27, bad ? 0.74 : 0.62].entries()) {
      const name = voices[i % max(1, voices.length)];
      const level = LOUD.voice * (i ? 1 : 0.6) * (gentle ? 0.55 : 1);
      if (name) play(name, { at: now + part * span, level, speed: SLOW - 0.04 * i, to: [wet] });
    }
    if (bad) {
      // It begins somewhere behind the water, and is all that there is at the end.
      for (let t = 0.32 * span, i = 0; t < span; i++) {
        const along = t / span;
        const level = LOUD.heart * (0.2 + 0.8 * along ** 2) * (gentle ? 0.6 : 1);
        const name = hearts[i % hearts.length];
        if (name) play(name, { at: now + t, level, speed: 0.9 + 0.12 * along, to: [shut] });
        t += 1.05 - 0.6 * along ** 1.5;
      }
    }
    this.playing = { gain, sources };
    this.caption(voices.length ? 'Water, and a voice that you know.' : 'Water, from far away.');
  }

  /** It is over: all at once, or as slowly as eyes open. */
  end(broken: boolean): void {
    const { context, playing } = this;
    this.playing = null;
    if (!context || !playing) return;
    const now = context.currentTime;
    const goes = broken ? BREAKS : GOES;
    const { gain } = playing.gain;
    gain.cancelScheduledValues(now);
    gain.setTargetAtTime(0, now, goes / 3);
    for (const source of playing.sources) source.stop(now + goes * 1.6);
    window.setTimeout(
      () => {
        playing.gain.disconnect();
      },
      2000 * goes + 200,
    );
  }
}
