import { stands } from './field';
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
    /** Several drops in one file, each at the start of `slot` seconds. */
    private readonly name: string,
    output: AudioNode,
    private readonly slot: number,
  ) {
    this.all = context.createChannelMerger(stands.length);
    this.all.connect(output);
  }

  /** Call a few times a second, for as long as it rains. `rate` is drops in a second. */
  fall(rate: number, level: number, sheet: Sheet): void {
    if (!(rate > 0.05 && level > 0.0004)) return;
    const buffer = this.library.get(this.name);
    if (!buffer) return;
    const now = this.context.currentTime;
    let at = Math.max(this.until, now + 0.02);
    // They do not wait for each other, so two may fall at once and then none for a while.
    for (;;) {
      at -= Math.log(1 - Math.random()) / rate;
      if (at > now + AHEAD) break;
      this.one(buffer, at, level, sheet);
    }
    // The gap that ran over is drawn again next time, which changes nothing about such gaps.
    this.until = now + AHEAD;
  }

  private one(
    buffer: AudioBuffer,
    at: number,
    level: number,
    { above, reach, pace = 1 }: Sheet,
  ): void {
    const { context: ctx, all, slot } = this;
    const turn = 2 * Math.PI * Math.random();
    // As many on each piece of it as on any other.
    const aside = reach * Math.sqrt(Math.random());
    const far = Math.hypot(above, aside);
    const way = [(Math.sin(turn) * aside) / far, above / far, (-Math.cos(turn) * aside) / far];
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
    // The nearest is right overhead, and no two of them are the same size.
    const loud = level * (above / far) * (0.45 + 0.75 * Math.random());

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
    source.start(at, which * slot, slot);
  }
}
