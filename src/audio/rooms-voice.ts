import { hush, type SoundLayer } from './layer';

/** What the water of a great room under the sea floor is doing round the explorer. Each from 0 to 1. */
export interface Rooms {
  /** Inside at all. Less of it comes through a hull. */
  readonly level: number;
  /** Sand coming down, and on which side of them: -1 on the left, and 1 on the right. */
  readonly sand: number;
  readonly side: number;
  /** Water being drawn past them, down through a narrow place. */
  readonly draw: number;
  /** A forest that moves overhead. */
  readonly leaves: number;
  /** Rock that is hot from below. */
  readonly heat: number;
  /** Something is said about each room once. The name of this one, and the words. */
  readonly room: string | null;
  readonly words: string | null;
}

const LOUD = { sand: 0.075, draw: 0.17, leaves: 0.05, heat: 0.22, simmer: 0.03 } as const;

/**
 * The sounds with no beginning in the rooms under the trench. There is no hum of the open sea down
 * here. Whatever is heard comes from something, and on the last floor there is nothing.
 */
export class RoomsVoice implements SoundLayer {
  private context: AudioContext | null = null;
  private output: AudioNode | null = null;
  private caption: (text: string) => void = () => undefined;
  private readonly told = new Set<string>();
  private nodes: {
    readonly sources: readonly AudioScheduledSourceNode[];
    readonly out: GainNode;
    readonly pan: StereoPannerNode;
    readonly sand: GainNode;
    readonly draw: GainNode;
    readonly pull: BiquadFilterNode;
    readonly leaves: GainNode;
    readonly heat: GainNode;
    readonly simmer: GainNode;
  } | null = null;

  constructor(private readonly heard: () => Rooms) {}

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
    const out = ctx.createGain();
    out.gain.value = 0;
    out.connect(output);
    const pan = ctx.createStereoPanner();
    pan.connect(out);
    const noise = hush(ctx, 97, 6.1);
    const sources: AudioScheduledSourceNode[] = [];
    const band = (
      type: BiquadFilterType,
      hertz: number,
      q: number,
      from: number,
      to: AudioNode = out,
    ) => {
      const source = ctx.createBufferSource();
      source.buffer = noise;
      source.loop = true;
      // Each of them starts somewhere else in the same noise, or they would move as one.
      source.start(0, from);
      sources.push(source);
      const filter = ctx.createBiquadFilter();
      filter.type = type;
      filter.frequency.value = hertz;
      filter.Q.value = q;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      source.connect(filter).connect(gain).connect(to);
      return { filter, gain };
    };
    /** Rises and falls by itself, so that it is never quite the same. */
    const wander = (param: AudioParam, hertz: number, reach: number) => {
      const slow = ctx.createOscillator();
      slow.frequency.value = hertz;
      const depth = ctx.createGain();
      depth.gain.value = reach;
      slow.connect(depth).connect(param);
      slow.start();
      sources.push(slow);
    };
    const sand = band('bandpass', 1900, 0.35, 0, pan);
    wander(sand.filter.frequency, 0.21, 420);
    const draw = band('bandpass', 170, 0.9, 1.3);
    const leaves = band('bandpass', 430, 1.4, 2.6);
    wander(leaves.filter.frequency, 0.083, 160);
    const heat = band('lowpass', 62, 1.1, 3.9);
    wander(heat.filter.frequency, 0.13, 11);
    const simmer = band('bandpass', 1050, 2.2, 5);
    wander(simmer.filter.frequency, 0.31, 260);
    return {
      sources,
      out,
      pan,
      sand: sand.gain,
      draw: draw.gain,
      pull: draw.filter,
      leaves: leaves.gain,
      heat: heat.gain,
      simmer: simmer.gain,
    };
  }

  /** Call a few times a second. Everything slides to its new level. */
  update(): void {
    const { context: ctx, output } = this;
    if (!ctx || !output) return;
    const { level, sand, side, draw, leaves, heat, room, words } = this.heard();
    if (level <= 0) {
      this.stop(1.5);
      return;
    }
    if (room && words && level > 0.5 && !this.told.has(room)) {
      this.told.add(room);
      this.caption(words);
    }
    this.nodes ??= this.start(ctx, output);
    const { nodes } = this;
    const now = ctx.currentTime;
    nodes.out.gain.setTargetAtTime(level, now, 0.5);
    nodes.pan.pan.setTargetAtTime(side * 0.7, now, 0.15);
    nodes.sand.gain.setTargetAtTime(LOUD.sand * sand, now, 0.3);
    nodes.draw.gain.setTargetAtTime(LOUD.draw * draw, now, 0.35);
    nodes.pull.frequency.setTargetAtTime(130 + 210 * draw, now, 0.4);
    nodes.leaves.gain.setTargetAtTime(LOUD.leaves * leaves, now, 0.8);
    nodes.heat.gain.setTargetAtTime(LOUD.heat * heat, now, 0.8);
    nodes.simmer.gain.setTargetAtTime(LOUD.simmer * heat ** 2, now, 0.8);
  }

  stop(after = 0): void {
    if (!this.nodes || !this.context) return;
    const { sources, out } = this.nodes;
    this.nodes = null;
    const now = this.context.currentTime;
    out.gain.setTargetAtTime(0, now, after / 4 + 0.01);
    for (const source of sources) source.stop(now + after);
    const [first] = sources;
    if (first)
      first.onended = () => {
        out.disconnect();
      };
  }
}
