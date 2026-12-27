import type { Vec3 } from '../contracts';
import type { Field } from './field';
import type { SoundLayer } from './layer';
import type { Library } from './library';

/** A gust or a push of water: something without a body that goes by. */
export interface Passer {
  /** A long recording that a stretch is taken out of. */
  readonly take: string;
  readonly level: number;
  /** How fast it is played, where 1 is as it was recorded. */
  readonly pace: number;
  /** Metres it begins and ends from where it is nearest. */
  readonly run: number;
  readonly seconds: number;
  /** Hertz that are heard far off, and close by. */
  readonly bright: readonly [far: number, near: number];
}

export const gust: Passer = {
  take: 'world/wind-strong-1',
  level: 0.15,
  pace: 1,
  run: 34,
  seconds: 5.5,
  bright: [420, 6500],
};
export const push: Passer = {
  take: 'world/water-rush-1',
  level: 0.2,
  pace: 0.55,
  run: 20,
  seconds: 7,
  bright: [160, 1300],
};

/** Something small that all but touches an ear. Only its last half metre is really heard. */
export const flick: Passer = {
  take: 'world/water-rush-1',
  level: 0.62,
  pace: 1.5,
  run: 0,
  seconds: 2.2,
  bright: [900, 7500],
};

/** Metres from which it is at its loudest. */
const NEAR = 5;
/** The same for one that has a way of its own, past an ear. */
const RIGHT_HERE = 0.3;

/**
 * Air and water that move past somebody. Each comes from one side, is loudest where it is nearest,
 * and is gone on the other side a few seconds later.
 */
export class Passers implements SoundLayer {
  private context: AudioContext | null = null;
  private library: Library | null = null;
  private field: Field | null = null;

  connect(
    context: AudioContext,
    _output: AudioNode,
    signal: AbortSignal,
    _caption: (text: string) => void,
    library: Library,
    field: Field,
  ): void {
    this.context = context;
    this.library = library;
    this.field = field;
    signal.addEventListener('abort', () => (this.context = this.library = this.field = null), {
      once: true,
    });
  }

  /** `middle` is the nearest point of its way, and `heading` a unit vector along that way. */
  go(passer: Passer, middle: Vec3, heading: Vec3, volume = 1): boolean {
    const { run } = passer;
    return this.follow(passer, volume, NEAR, (on) => [
      middle[0] + heading[0] * run * on,
      middle[1] + heading[1] * run * on,
      middle[2] + heading[2] * run * on,
    ]);
  }

  /** It is wherever that says it is at any moment. */
  past(passer: Passer, where: () => Vec3, volume = 1): boolean {
    return this.follow(passer, volume, RIGHT_HERE, where);
  }

  /** `way` is asked with how far on it is, from -1 to 1. */
  private follow(passer: Passer, volume: number, near: number, way: (on: number) => Vec3): boolean {
    const { context: ctx, library, field } = this;
    const buffer = library?.get(passer.take);
    if (!ctx || !field || !buffer || ctx.state !== 'running') return false;
    const { level, pace, seconds, bright } = passer;
    const now = ctx.currentTime;
    const [half, end] = [now + seconds / 2, now + seconds];
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    // It is a little higher as it comes, and lower as it goes.
    source.playbackRate.setValueAtTime(pace * 1.05, now);
    source.playbackRate.linearRampToValueAtTime(pace * 0.93, end);
    const air = ctx.createBiquadFilter();
    air.type = 'lowpass';
    air.Q.value = 0.3;
    air.frequency.setValueAtTime(bright[0], now);
    air.frequency.exponentialRampToValueAtTime(bright[1], half);
    air.frequency.exponentialRampToValueAtTime(bright[0], end);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(level * volume, now + 0.3 * seconds);
    gain.gain.setValueAtTime(level * volume, now + 0.65 * seconds);
    gain.gain.linearRampToValueAtTime(0, end);
    const point = field.point();
    point.refDistance = near;
    point.along((at) => way(Math.max(-1, Math.min(1, (at - half) / (end - half)))));
    source.connect(air).connect(gain).connect(point.input);
    source.onended = () => {
      point.drop();
    };
    source.start(now, Math.random() * buffer.duration);
    source.stop(end + 0.05);
    return true;
  }
}
