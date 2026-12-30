import type { Vec3 } from '../contracts';
import { lays, type Aim, type Field } from './field';
import type { SoundLayer } from './layer';
import type { Library } from './library';
import { Strand } from './strand';

/** What the hall under the hill sounds like from where somebody stands. */
export interface Under {
  /** 0 out of earshot, and 1 beside the middle of it. */
  readonly level: number;
  /** Which way the middle of it is. */
  readonly from: Vec3;
  /** How far the light has swelled here, from 0 to 1. */
  readonly swell: number;
  /** 1 once all of it has been brought into tune. */
  readonly held: number;
  /** 1 once all of it has been let go. */
  readonly freed: number;
}

/** E, and the notes over it that the landing never had. Each with how far out of tune it hangs, in cents. */
const chord = [
  [82.41, 0, 1],
  [123.47, -31, 0.7],
  [164.81, 22, 0.52],
  [207.65, -44, 0.4],
  [246.94, 37, 0.26],
] as const;

/** The steady hum of a coil and a small motor, and the note that it holds. */
const HUM = { take: 'tools/hum-low-1', hertz: 110 } as const;

/**
 * The hall breathes in time with its own light: a wind, recorded in a room of stone. The notes are one
 * recorded hum at five heights, and do not agree with each other until somebody makes them.
 */
export class UnderVoice implements SoundLayer {
  private context: AudioContext | null = null;
  private aim: Aim | null = null;
  private breath: Strand | null = null;
  private library: Library | null = null;
  private caption: (text: string) => void = () => undefined;
  private told = false;
  private nodes: {
    readonly notes: readonly AudioBufferSourceNode[];
    readonly tone: GainNode;
    readonly bright: BiquadFilterNode;
    readonly wide: ChannelMergerNode;
  } | null = null;

  constructor(private readonly heard: () => Under) {}

  connect(
    context: AudioContext,
    _output: AudioNode,
    signal: AbortSignal,
    caption: (text: string) => void,
    library: Library,
    field: Field,
  ): void {
    this.context = context;
    this.caption = caption;
    this.library = library;
    this.aim = field.aim();
    this.breath = new Strand(context, library, 'world/hall-breath-1', field.round, {
      lay: lays.sea,
    });
    signal.addEventListener(
      'abort',
      () => {
        this.stop();
        this.context = this.aim = this.breath = this.library = null;
      },
      { once: true },
    );
  }

  private start(ctx: AudioContext, output: AudioNode, hum: AudioBuffer) {
    const wide = ctx.createChannelMerger(2);
    wide.connect(output);
    const bright = ctx.createBiquadFilter();
    bright.type = 'lowpass';
    bright.Q.value = 0.4;
    bright.connect(wide, 0, 0);
    bright.connect(wide, 0, 1);
    const tone = ctx.createGain();
    tone.gain.value = 0;
    tone.connect(bright);
    const notes = chord.map(([hertz, , level]) => {
      const note = ctx.createBufferSource();
      note.buffer = hum;
      note.loop = true;
      note.playbackRate.value = hertz / HUM.hertz;
      const gain = ctx.createGain();
      gain.gain.value = level;
      note.connect(gain).connect(tone);
      return note;
    });
    // Each from its own place in the recording, or all five would waver together.
    for (const [i, note] of notes.entries()) note.start(0, (hum.duration * i) / notes.length);
    return { notes, tone, bright, wide };
  }

  /** Call a few times a second. Everything slides to its new level. */
  update(): void {
    const { context: ctx, aim } = this;
    if (!ctx || !aim) return;
    const { level, from, swell, held, freed } = this.heard();
    if (level < 0.01) {
      if (level <= 0) this.told = false;
      this.breath?.set(0, 1);
      this.stop(1.2);
      return;
    }
    if (!this.told && level > 0.12 && swell > 0.4 && freed < 0.5) {
      this.told = true;
      this.caption(
        held > 0.5
          ? 'One great steady chord fills the hall.'
          : 'A great chord swells and fades, a little out of tune.',
      );
    }
    const lift = swell + (0.75 - swell) * held;
    const voice = 1 - freed;
    this.breath?.set(0.08 * level * (0.08 + 0.92 * lift * voice), 0.5);
    this.aim?.point(from, 0.45);
    const hum = this.library?.get(HUM.take);
    if (!hum) return;
    this.nodes ??= this.start(ctx, aim.input, hum);
    const { notes, tone, bright } = this.nodes;
    const now = ctx.currentTime;
    tone.gain.setTargetAtTime(0.066 * level * voice * (0.16 + lift), now, 0.35);
    bright.frequency.setTargetAtTime(240 + 900 * level * (0.3 + lift), now, 0.4);
    for (const [i, note] of notes.entries())
      note.detune.setTargetAtTime((chord[i]?.[1] ?? 0) * (1 - held) - 500 * freed, now, 0.6);
  }

  stop(after = 0): void {
    if (!this.nodes || !this.context) return;
    const { notes, tone, wide } = this.nodes;
    this.nodes = null;
    const now = this.context.currentTime;
    tone.gain.setTargetAtTime(0, now, after / 4 + 0.01);
    for (const note of notes) note.stop(now + after);
    const [first] = notes;
    if (first)
      first.onended = () => {
        wide.disconnect();
      };
  }
}
