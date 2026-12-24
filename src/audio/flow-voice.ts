import { hush, type SoundLayer } from './layer';

/** What is moving past the explorer, or pressing on them. Each from 0 to 1. */
export interface Flow {
  /** Water over a suit or a hull. */
  readonly water: number;
  /** Air, on a run or a long fall. */
  readonly air: number;
  /** The weight of the sea, as a share of what the suit or the hull can take. */
  readonly weight: number;
  /** Heard through a hull: lower, and further off. */
  readonly hull: boolean;
}

const LOUD = { water: 0.13, air: 0.12, weight: 0.13 } as const;

/**
 * The sounds with no beginning: water along a hull, wind past a visor, and the low strain of
 * depth. They follow the explorer's own movement, so standing still is always quiet.
 */
export class FlowVoice implements SoundLayer {
  readonly bus = 'near';
  private context: AudioContext | null = null;
  private output: AudioNode | null = null;
  private nodes: {
    readonly sources: readonly AudioScheduledSourceNode[];
    readonly water: GainNode;
    readonly stream: BiquadFilterNode;
    readonly air: GainNode;
    readonly gust: BiquadFilterNode;
    readonly weight: GainNode;
    readonly out: GainNode;
  } | null = null;
  private quiet = 0;

  connect(context: AudioContext, output: AudioNode, signal: AbortSignal): void {
    this.context = context;
    this.output = output;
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
    const out = ctx.createGain();
    out.connect(output);
    const noise = hush(ctx, 23, 5.1);
    const band = (type: BiquadFilterType, frequency: number, q: number) => {
      const source = ctx.createBufferSource();
      source.buffer = noise;
      source.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = type;
      filter.frequency.value = frequency;
      filter.Q.value = q;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      source.connect(filter).connect(gain).connect(out);
      return { source, filter, gain };
    };
    const water = band('bandpass', 260, 0.6);
    const air = band('bandpass', 700, 0.5);
    const press = band('lowpass', 74, 0.8);
    // Two notes too low to be music, a little apart, so the weight leans in and out.
    const strain = [31, 34.3].map((frequency) => {
      const tone = ctx.createOscillator();
      tone.frequency.value = frequency;
      const level = ctx.createGain();
      level.gain.value = 0.55;
      tone.connect(level).connect(press.gain);
      return tone;
    });
    const sources = [water.source, air.source, press.source, ...strain];
    // Start each band somewhere else in the same noise, or they would move as one.
    water.source.start(0, 0);
    air.source.start(0, 1.7);
    press.source.start(0, 3.3);
    for (const tone of strain) tone.start();
    return {
      sources,
      water: water.gain,
      stream: water.filter,
      air: air.gain,
      gust: air.filter,
      weight: press.gain,
      out,
    };
  }

  /** Call as often as is convenient. Everything slides to its new level. */
  set({ water, air, weight, hull }: Flow, dt: number): void {
    const { context: ctx, output } = this;
    if (!ctx || !output) return;
    if (Math.max(water, air, weight) < 0.01) {
      if (!this.nodes) return;
      this.quiet += dt;
      if (this.quiet > 3) {
        this.stop();
        return;
      }
    } else this.quiet = 0;
    this.nodes ??= this.start(ctx, output);
    const { nodes } = this;
    const now = ctx.currentTime;
    nodes.water.gain.setTargetAtTime(LOUD.water * water * (hull ? 0.8 : 1), now, 0.18);
    nodes.stream.frequency.setTargetAtTime((hull ? 130 : 240) + 420 * water, now, 0.25);
    nodes.air.gain.setTargetAtTime(LOUD.air * air * air, now, 0.12);
    nodes.gust.frequency.setTargetAtTime(420 + 900 * air, now, 0.16);
    nodes.weight.gain.setTargetAtTime(LOUD.weight * weight * weight, now, 0.9);
  }

  stop(): void {
    this.quiet = 0;
    if (!this.nodes) return;
    const { sources, out } = this.nodes;
    this.nodes = null;
    for (const source of sources) source.stop();
    out.disconnect();
  }
}
