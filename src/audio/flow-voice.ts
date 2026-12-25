import type { SoundLayer } from './layer';
import type { Library } from './library';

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

/** Each is a recording that goes round, and how loud it is at the most. */
const loops = {
  water: { name: 'body/flow-water-1', loud: 0.09 },
  hull: { name: 'body/flow-hull-1', loud: 0.075 },
  air: { name: 'body/flow-wind-1', loud: 0.17 },
  weight: { name: 'body/flow-weight-1', loud: 0.2 },
} as const;
/** How far to its own side each of the two copies is. */
const EAR = 0.9;
type Band = keyof typeof loops;
const bands = Object.keys(loops) as Band[];

interface Loop {
  readonly sources: readonly AudioBufferSourceNode[];
  readonly filter: BiquadFilterNode;
  readonly gain: GainNode;
}

/**
 * The sounds with no beginning: water along a hull, wind past a visor, and the low strain of
 * depth. They follow the explorer's own movement, so standing still is always quiet.
 */
export class FlowVoice implements SoundLayer {
  readonly bus = 'near';
  private context: AudioContext | null = null;
  private output: AudioNode | null = null;
  private library: Library | null = null;
  private readonly playing = new Map<Band, Loop>();
  private quiet = 0;

  connect(
    context: AudioContext,
    output: AudioNode,
    signal: AbortSignal,
    _caption: (text: string) => void,
    library: Library,
  ): void {
    this.context = context;
    this.output = output;
    this.library = library;
    library.prepare(bands.map((band) => loops[band].name));
    signal.addEventListener(
      'abort',
      () => {
        this.stop();
        this.context = this.output = this.library = null;
      },
      { once: true },
    );
  }

  private start(band: Band): Loop | null {
    const { context: ctx, output } = this;
    const buffer = this.library?.get(loops[band].name);
    if (!ctx || !output || !buffer) return null;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    const gain = ctx.createGain();
    gain.gain.value = 0;
    filter.connect(gain).connect(output);
    // It goes past both ears, and neither hears quite the same of it.
    const sources = [-EAR, EAR].map((side) => {
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      const ear = ctx.createStereoPanner();
      ear.pan.value = side;
      source.connect(ear).connect(filter);
      // Never the same stretch of it at the start of every swim.
      source.start(0, Math.random() * buffer.duration);
      return source;
    });
    const loop = { sources, filter, gain };
    this.playing.set(band, loop);
    return loop;
  }

  /** Faster is louder, brighter and a little higher. */
  private slide(band: Band, level: number, bright: number, rate: number, seconds: number): void {
    const loop = this.playing.get(band) ?? (level > 0.001 ? this.start(band) : null);
    if (!loop || !this.context) return;
    const now = this.context.currentTime;
    loop.gain.gain.setTargetAtTime(loops[band].loud * level, now, seconds);
    loop.filter.frequency.setTargetAtTime(bright, now, seconds);
    for (const { playbackRate } of loop.sources) playbackRate.setTargetAtTime(rate, now, seconds);
  }

  /** Call as often as is convenient. Everything slides to its new level. */
  set({ water, air, weight, hull }: Flow, dt: number): void {
    if (!this.context) return;
    if (Math.max(water, air, weight) < 0.01) {
      if (!this.playing.size) return;
      this.quiet += dt;
      if (this.quiet > 3) {
        this.stop();
        return;
      }
    } else this.quiet = 0;
    this.slide('water', hull ? 0 : water, 500 + 2200 * water, 0.85 + 0.3 * water, 0.18);
    this.slide('hull', hull ? water : 0, 220 + 700 * water, 0.8 + 0.3 * water, 0.25);
    this.slide('air', air * air, 700 + 3600 * air, 0.85 + 0.35 * air, 0.14);
    this.slide('weight', weight * weight, 400, 0.8, 0.9);
  }

  stop(): void {
    this.quiet = 0;
    for (const { sources, gain } of this.playing.values()) {
      for (const source of sources) source.stop();
      gain.disconnect();
    }
    this.playing.clear();
  }
}
