import type { Vec3 } from '../contracts';
import { stands } from './field';
import { lasting } from './fine';
import type { Library } from './library';

/** Seconds that are laid out ahead. It is asked for more a few times in each of them. */
const AHEAD = 0.6;
/** How far a drop is from any other in pitch. */
const VARY = 0.16;
/** Below this share of the loudest a direction is left out. */
const FAINT = 0.12;

/** What the drops come down on: a sheet over the head, as they are heard from under it. */
export interface Sheet {
  /** Metres from the ear up to it. */
  readonly above: number;
  /** Metres to every side from which a drop is still heard by itself. */
  readonly reach: number;
  /** How fast each is played, where 1 is as it was recorded. */
  readonly pace?: number;
}

/** One of them: metres from the ear to where it falls, and metres within which it is no louder. */
export interface Fall {
  readonly way: Vec3;
  readonly near: number;
  readonly pace?: number;
}

/** Anywhere on a sheet, as many on each piece of it as on any other. The nearest is right overhead. */
const on =
  ({ above, reach, pace = 1 }: Sheet) =>
  (): Fall => {
    const turn = 2 * Math.PI * Math.random();
    const aside = reach * Math.sqrt(Math.random());
    return { way: [Math.sin(turn) * aside, above, -Math.cos(turn) * aside], near: above, pace };
  };

/**
 * Single drops, each of them somewhere else. A recording of rain that plays from a few directions has
 * all of its drops in those directions, and somebody who turns round can point at them. Here every
 * drop falls at a place of its own, and no place gets a second one.
 */
export class Drops {
  private readonly all: ChannelMergerNode;
  private until = 0;

  constructor(
    private readonly context: BaseAudioContext,
    private readonly library: Library,
    /** Several drops in one file, or in each of them, all at the start of `slot` seconds. */
    private readonly names: string | readonly string[],
    output: AudioNode,
    private readonly slot: number,
  ) {
    this.all = context.createChannelMerger(stands.length);
    this.all.connect(output);
  }

  /**
   * Call a few times a second, for as long as it rains. `rate` is drops in a second, and `where` is
   * asked anew for each of them.
   */
  fall(rate: number, level: number, where: Sheet | (() => Fall)): void {
    if (!(rate > 0.05 && level > 0.0004)) return;
    const now = this.context.currentTime;
    const next = typeof where === 'function' ? where : on(where);
    let at = Math.max(this.until, now + 0.02);
    // They do not wait for each other, so two may fall at once and then none for a while.
    for (;;) {
      at -= Math.log(1 - Math.random()) / rate;
      if (at > now + AHEAD) break;
      this.one(at, level, next());
    }
    // The gap that ran over is drawn again next time, which changes nothing about such gaps.
    this.until = now + AHEAD;
  }

  /** A single one, `at` a moment of the audio clock. */
  one(at: number, level: number, { way: [x, y, z], near, pace = 1 }: Fall): void {
    const { context: ctx, all, slot, names } = this;
    const name =
      typeof names === 'string' ? names : names[Math.floor(Math.random() * names.length)];
    const buffer = name && this.library.get(name);
    if (!buffer) return;
    const far = Math.hypot(x, y, z) || 1;
    const way = [x / far, y / far, z / far];
    const shares = stands.map(
      (stand) =>
        Math.max(
          0,
          stand.reduce((sum, value, i) => sum + value * (way[i] ?? 0), 0),
        ) ** 10,
    );
    const most = Math.max(...shares);
    const kept = shares.map((share) => (share < FAINT * most ? 0 : share));
    const whole = Math.hypot(...kept) || 1;
    // No two of them are the same size.
    const loud = level * Math.min(1, near / far) * (0.45 + 0.75 * Math.random());

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const speed = pace * (1 + VARY * (2 * Math.random() - 1));
    source.playbackRate.value = speed;
    const gains = kept.flatMap((share, channel) => {
      if (!share) return [];
      const gain = ctx.createGain();
      gain.gain.value = (loud * share) / whole;
      source.connect(gain);
      gain.connect(all, 0, channel);
      return [gain];
    });
    source.onended = () => {
      for (const gain of gains) gain.disconnect();
    };
    const which = Math.floor(Math.random() * Math.round(buffer.duration / slot));
    // It is stopped by the clock, because a slower one takes longer and the next drop is right behind.
    source.start(at, which * slot, lasting(slot, speed));
    source.stop(at + slot / speed);
  }
}
