import { noise } from './field-sounds';
import { hush, type SoundLayer } from './layer';

/** Running water, as it comes to the ear from all of a stream at once. */
export interface Running {
  /** 0 out of earshot, and 1 beside it. */
  readonly level: number;
  /** -1 on the left, 1 on the right, and 0 ahead, behind or all round. */
  readonly side: number;
  /** 0 for a brook over stones, and 1 for a fall. */
  readonly rush: number;
}

/**
 * A brook is a great many small bubbles, each a short rising note. A fall is the same with no gaps
 * left in it, down to a roar. It is one of the ways to find water without seeing it.
 */
export class BrookVoice implements SoundLayer {
  private context: AudioContext | null = null;
  private output: AudioNode | null = null;
  private caption: (text: string) => void = () => undefined;
  private told = false;
  private nodes: {
    readonly sources: readonly AudioBufferSourceNode[];
    readonly babble: GainNode;
    readonly roar: GainNode;
    readonly tone: BiquadFilterNode;
    readonly pan: StereoPannerNode;
  } | null = null;

  constructor(
    private readonly heard: () => Running,
    private readonly words = (rush: number): string =>
      rush > 0.6 ? 'Water falls a long way.' : 'Water runs over stones.',
  ) {}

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
    const seconds = 6.1;
    const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
    const samples = buffer.getChannelData(0);
    const random = noise(811);
    for (let n = 0; n < 620; n++) {
      const at = Math.floor(Math.abs(random()) * samples.length);
      const pitch = 330 + 1250 * Math.abs(random()) ** 2;
      const level = 0.1 + 0.6 * Math.abs(random()) ** 3;
      const span = 0.018 + 0.05 * (420 / pitch);
      const length = Math.floor(ctx.sampleRate * span * 3);
      for (let i = 0; i < length; i++) {
        const t = i / ctx.sampleRate;
        const place = (at + i) % samples.length;
        samples[place] =
          (samples[place] ?? 0) +
          level *
            Math.min(1, t / 0.003) *
            Math.sin(2 * Math.PI * pitch * t * (1 + 3.4 * t)) *
            Math.exp(-t / span);
      }
    }
    const pan = ctx.createStereoPanner();
    pan.connect(output);
    const bubbles = ctx.createBufferSource();
    bubbles.buffer = buffer;
    const spray = ctx.createBufferSource();
    spray.buffer = hush(ctx, 57, 4.7);
    const babble = ctx.createGain();
    const roar = ctx.createGain();
    const tone = ctx.createBiquadFilter();
    tone.type = 'lowpass';
    tone.Q.value = 0.3;
    babble.gain.value = roar.gain.value = 0;
    bubbles.connect(babble).connect(pan);
    spray.connect(tone).connect(roar).connect(pan);
    const sources = [bubbles, spray];
    for (const source of sources) {
      source.loop = true;
      source.start();
    }
    return { sources, babble, roar, tone, pan };
  }

  /** Call a few times a second. Everything slides to its new level. */
  update(): void {
    const { context: ctx, output } = this;
    if (!ctx || !output) return;
    const { level, side, rush } = this.heard();
    if (level < 0.012) {
      if (level < 0.004) this.told = false;
      this.stop(0.8);
      return;
    }
    if (!this.told && level > 0.16) {
      this.told = true;
      this.caption(this.words(rush));
    }
    this.nodes ??= this.start(ctx, output);
    const { babble, roar, tone, pan } = this.nodes;
    const now = ctx.currentTime;
    babble.gain.setTargetAtTime(0.13 * level * (1 - 0.5 * rush), now, 0.3);
    roar.gain.setTargetAtTime((0.018 + 0.12 * rush) * level, now, 0.3);
    // Air takes the top off anything far away.
    tone.frequency.setTargetAtTime(260 + 2100 * level * (0.4 + 0.6 * rush), now, 0.3);
    pan.pan.setTargetAtTime(side, now, 0.12);
  }

  stop(after = 0): void {
    if (!this.nodes || !this.context) return;
    const { sources, babble, roar, pan } = this.nodes;
    this.nodes = null;
    const now = this.context.currentTime;
    for (const gain of [babble.gain, roar.gain]) gain.setTargetAtTime(0, now, after / 4 + 0.01);
    for (const source of sources) source.stop(now + after);
    const [first] = sources;
    if (first)
      first.onended = () => {
        pan.disconnect();
      };
  }
}
