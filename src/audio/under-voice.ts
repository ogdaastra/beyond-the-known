import { hush, type SoundLayer } from './layer';

/** What the hall under the hill sounds like from where somebody stands. */
export interface Under {
  /** 0 out of earshot, and 1 beside the middle of it. */
  readonly level: number;
  /** -1 on the left, and 1 on the right. */
  readonly side: number;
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

/**
 * The hall breathes in time with its own light. The notes do not agree with each other until
 * somebody makes them.
 */
export class UnderVoice implements SoundLayer {
  private context: AudioContext | null = null;
  private output: AudioNode | null = null;
  private caption: (text: string) => void = () => undefined;
  private told = false;
  private nodes: {
    readonly sources: readonly AudioScheduledSourceNode[];
    readonly notes: readonly OscillatorNode[];
    readonly tone: GainNode;
    readonly breath: GainNode;
    readonly bright: BiquadFilterNode;
    readonly pan: StereoPannerNode;
  } | null = null;

  constructor(private readonly heard: () => Under) {}

  connect(
    context: AudioContext,
    output: AudioNode,
    signal: AbortSignal,
    caption: (text: string) => void,
  ): void {
    this.context = context;
    this.output = output;
    this.caption = caption;
    signal.addEventListener(
      'abort',
      () => {
        this.stop();
        this.context = this.output = null;
      },
      { once: true },
    );
  }

  private start(ctx: AudioContext, output: AudioNode) {
    const pan = ctx.createStereoPanner();
    pan.connect(output);
    const bright = ctx.createBiquadFilter();
    bright.type = 'lowpass';
    bright.Q.value = 0.4;
    bright.connect(pan);
    const [tone, breath] = [ctx.createGain(), ctx.createGain()];
    tone.gain.value = breath.gain.value = 0;
    tone.connect(bright);
    breath.connect(bright);
    const notes = chord.map(([hertz, , level]) => {
      const note = ctx.createOscillator();
      note.type = 'triangle';
      note.frequency.value = hertz;
      const gain = ctx.createGain();
      gain.gain.value = level;
      note.connect(gain).connect(tone);
      return note;
    });
    const air = ctx.createBufferSource();
    air.buffer = hush(ctx, 61, 5.3);
    air.loop = true;
    air.connect(breath);
    const sources = [...notes, air];
    for (const source of sources) source.start();
    return { sources, notes, tone, breath, bright, pan };
  }

  /** Call a few times a second. Everything slides to its new level. */
  update(): void {
    const { context: ctx, output } = this;
    if (!ctx || !output) return;
    const { level, side, swell, held, freed } = this.heard();
    if (level < 0.01) {
      if (level <= 0) this.told = false;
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
    this.nodes ??= this.start(ctx, output);
    const { notes, tone, breath, bright, pan } = this.nodes;
    const now = ctx.currentTime;
    const lift = swell + (0.75 - swell) * held;
    const voice = 1 - freed;
    tone.gain.setTargetAtTime(0.03 * level * voice * (0.16 + lift), now, 0.35);
    breath.gain.setTargetAtTime(0.03 * level * (0.35 + 0.65 * lift * voice), now, 0.5);
    bright.frequency.setTargetAtTime(240 + 900 * level * (0.3 + lift), now, 0.4);
    pan.pan.setTargetAtTime(side * 0.6, now, 0.15);
    for (const [i, note] of notes.entries())
      note.detune.setTargetAtTime((chord[i]?.[1] ?? 0) * (1 - held) - 500 * freed, now, 0.6);
  }

  stop(after = 0): void {
    if (!this.nodes || !this.context) return;
    const { sources, tone, breath, pan } = this.nodes;
    this.nodes = null;
    const now = this.context.currentTime;
    for (const { gain } of [tone, breath]) gain.setTargetAtTime(0, now, after / 4 + 0.01);
    for (const source of sources) source.stop(now + after);
    const [first] = sources;
    if (first)
      first.onended = () => {
        pan.disconnect();
      };
  }
}
