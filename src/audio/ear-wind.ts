import type { Vec2 } from '../contracts';
import type { SoundLayer } from './layer';
import type { Library } from './library';

/** Wind that reaches the head. `force` is that of this second, and 0 where none gets to it. */
export interface Blowing {
  readonly force: number;
  /** Where it is going, along x and z. */
  readonly drift: Vec2;
  /** Which way the face is turned, along x and z. */
  readonly face: Vec2;
}

const { cos, max, min } = Math;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** Radians to the side of the face from which wind is loudest in the ear on that side. */
const OPEN = 0.8;
/** What is left in an ear that the head keeps out of the wind. */
const LEE = 0.13;

/** How much of the wind each ear gets, left and right. The head stands in the way of one or both. */
export function atEars([dx, dz]: Vec2, [fx, fz]: Vec2): readonly [number, number] {
  // The side that it comes from: 0 is ahead, and to the right is above 0.
  const angle = Math.atan2(-dz * fx + dx * fz, -(dx * fx + dz * fz));
  const ear = (side: number) => LEE + (1 - LEE) * ((1 + cos(angle - side * OPEN)) / 2) ** 1.8;
  return [ear(-1), ear(1)];
}

/** Below this wind makes no sound of its own in an ear. */
const HEARD = 0.16;
/** From here on it comes in blows. */
const BLOWS = 0.36;
const LOUD = { roar: 0.4, beat: 0.62 } as const;
/** Hertz of the roar that an ear in the lee gets, and one that is full in a gale. */
const [DULL, BRIGHT] = [320, 5200];
/** Seconds to follow a head that turns. */
const TURNING = 0.05;

/** How loud the roar and the blows are in an ear that so much of the wind gets to. */
export function earLevels(force: number, share: number) {
  const roar = max(0, (force * share ** 0.4 - HEARD) / (1 - HEARD));
  const beat = max(0, (force - BLOWS) / (1 - BLOWS));
  return { roar: LOUD.roar * share * roar ** 1.5, beat: LOUD.beat * share * min(1.3, beat) };
}

interface Ear {
  readonly roar: GainNode;
  readonly beat: GainNode;
  readonly air: BiquadFilterNode;
}

/**
 * The wind in somebody's own ears. It is made there, by the head that stands in it, and so it is the
 * one sound that turns with the head: loud on both sides for whoever faces the wind, in one ear when
 * it comes from there, and low for whoever turns their back.
 */
export class EarWind implements SoundLayer {
  private context: AudioContext | null = null;
  private output: AudioNode | null = null;
  private library: Library | null = null;
  private caption: ((text: string) => void) | null = null;
  private playing: {
    ears: readonly Ear[];
    sources: AudioBufferSourceNode[];
    out: GainNode;
  } | null = null;
  private idle = 0;
  private told = false;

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
        this.playing = null;
        this.context = this.output = this.library = this.caption = null;
      },
      { once: true },
    );
  }

  /** Call in every frame, or the ears are behind the head. */
  update(dt: number, { force, drift, face }: Blowing): void {
    const { context: ctx } = this;
    if (!ctx || ctx.state !== 'running') return;
    if (force < 0.3) this.told = false;
    if (force > 0.72 && !this.told) {
      this.told = true;
      this.caption?.('Wind beats at your ears.');
    }
    if (force <= HEARD) {
      if (!this.playing) return;
      this.idle += dt;
      if (this.idle > 4) {
        this.stop();
        return;
      }
    } else this.idle = 0;
    this.playing ??= this.begin(ctx);
    if (!this.playing) return;
    const now = ctx.currentTime;
    const shares = atEars(drift, face);
    for (const [i, { roar, beat, air }] of this.playing.ears.entries()) {
      const share = shares[i as 0 | 1];
      const levels = earLevels(force, share);
      roar.gain.setTargetAtTime(levels.roar, now, TURNING);
      beat.gain.setTargetAtTime(levels.beat, now, TURNING);
      const open = min(1, share * (0.25 + 0.75 * force));
      air.frequency.setTargetAtTime(DULL * (BRIGHT / DULL) ** open, now, TURNING);
    }
    for (const source of this.playing.sources)
      source.playbackRate.setTargetAtTime(mix(0.86, 1.08, min(1, force)), now, 0.4);
  }

  /** The same two recordings in both ears, but never the same moment of them. */
  private begin(ctx: AudioContext) {
    const { library, output } = this;
    const [roaring, beating] = [library?.get('world/ear-roar-1'), library?.get('world/ear-beat-1')];
    if (!roaring || !beating || !output) return null;
    const out = ctx.createGain();
    const both = ctx.createChannelMerger(2);
    both.connect(out).connect(output);
    const sources: AudioBufferSourceNode[] = [];
    const from = Math.random();
    const ears = [0, 1].map((side) => {
      const air = ctx.createBiquadFilter();
      air.type = 'lowpass';
      air.Q.value = 0.3;
      air.frequency.value = DULL;
      air.connect(both, 0, side);
      const [roar, beat] = [roaring, beating].map((buffer) => {
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.loop = true;
        const gain = ctx.createGain();
        gain.gain.value = 0;
        source.connect(gain);
        source.start(0, ((from + 0.41 * side) % 1) * buffer.duration);
        sources.push(source);
        return gain;
      }) as [GainNode, GainNode];
      roar.connect(air);
      beat.connect(both, 0, side);
      return { roar, beat, air };
    });
    return { ears, sources, out };
  }

  private stop(): void {
    if (!this.playing) return;
    const { sources, out } = this.playing;
    this.playing = null;
    for (const source of sources) source.stop();
    out.disconnect();
  }
}
