import type { Vec3 } from '../contracts';
import { Drops } from './drops';
import { lays, type Field } from './field';
import type { SoundLayer } from './layer';
import type { Library } from './library';
import { Strand } from './strand';

/** What a sea that stands open sounds like from the bottom of it. Each from 0 to 1. */
export interface WellSound {
  /** Water that runs down the inside of its walls. */
  readonly runs: number;
  /** What holds the walls up, low in the ground. */
  readonly holds: number;
  /** All of it on its way out, and all of it on its way back. */
  readonly draws: number;
  readonly breaks: number;
  /** Which way the nearest wall is, no longer than 1, and how much nearer than the others. */
  readonly from: Vec3;
  readonly near: number;
}

const DROPS = [1, 2, 3, 4, 5].map((n) => `world/drops-${String(n)}`);
/** One blow of the ground, and one of water on water. */
const BEAT = 'world/ground-swell-1';
const BURST = 'world/sea-burst-1';
const strands = {
  falls: ['world/stream-fall-1', lays.horizon],
  runs: ['world/stream-brook-1', lays.horizon],
  holds: ['world/water-draw-1', lays.underfoot],
  rolls: ['world/surf-1', lays.horizon],
  rushes: ['world/water-rush-1', lays.sea],
} as const;
type Name = keyof typeof strands;
/** How loud each is at the most. This is what the quiet was for, so nothing holds it back. */
const LOUD: Readonly<Record<Name, number>> = {
  falls: 0.022,
  runs: 0.06,
  holds: 0.028,
  rolls: 0.115,
  rushes: 0.185,
};

/** The sea round somebody who stands on its bed in the open air. All of it was recorded on a coast. */
export class WellVoice implements SoundLayer {
  readonly bus = 'loud';
  private context: AudioContext | null = null;
  private library: Library | null = null;
  private strands: Readonly<Record<Name, Strand>> | null = null;
  private drops: Drops | null = null;
  private blows: Readonly<Record<'beat' | 'burst', Drops>> | null = null;
  private caption: (text: string) => void = () => undefined;

  connect(
    context: AudioContext,
    _output: AudioNode,
    signal: AbortSignal,
    caption: (text: string) => void,
    library: Library,
    { round }: Field,
  ): void {
    this.context = context;
    this.library = library;
    this.caption = caption;
    const made = Object.entries(strands).map(([name, [recording, lay]]) => [
      name,
      new Strand(context, library, recording, round, { lay }),
    ]);
    this.strands = Object.fromEntries(made) as Record<Name, Strand>;
    this.drops = new Drops(context, library, DROPS, round, 0.8);
    this.blows = {
      beat: new Drops(context, library, BEAT, round, 2.45),
      burst: new Drops(context, library, BURST, round, 2.6),
    };
    signal.addEventListener(
      'abort',
      () => {
        this.context = this.library = this.strands = this.drops = this.blows = null;
      },
      { once: true },
    );
  }

  /** It is about to happen, so what it needs is fetched. */
  expect(): void {
    this.library?.prepare([...DROPS, BEAT, BURST, ...Object.values(strands).map(([name]) => name)]);
  }

  /** Call a few times a second. Everything slides to its new level. */
  set({ runs, holds, draws, breaks, from, near }: WellSound): void {
    const { strands: all } = this;
    if (!all) return;
    const loud = (name: Name, much: number, seconds: number, pace = 1) => {
      all[name].set(LOUD[name] * much, seconds, pace);
    };
    loud('falls', runs + 1.6 * draws, 0.9, 0.8);
    loud('runs', runs, 0.9, 0.92);
    loud('holds', holds, 1.6, 0.5);
    // Slower is larger. It gets a little faster as it comes.
    loud('rolls', breaks + 0.32 * draws, breaks > 0 ? 0.5 : 1.2, 0.55 + 0.2 * breaks);
    loud('rushes', breaks ** 2 + 0.3 * draws, 0.6, 0.6 + 0.35 * breaks);
    for (const name of ['falls', 'runs'] as const) all[name].lean(from, 0.8 * near);
    all.rolls.lean(from, 0.35 * near);
  }

  /** One drop, `way` metres from the ear. Large ones are lower. */
  drip(way: Vec3, size: number): void {
    const { context, drops } = this;
    if (!context || !drops) return;
    drops.one(context.currentTime + 0.01, 0.1 + 0.5 * Math.min(1, size * 4), {
      ...{ way, near: 1.4, pace: Math.max(0.55, 1.25 - 2.2 * size) },
    });
  }

  /** The beat, as it comes back up through the ground. Nothing has ever been so loud down here. */
  beat(level: number): void {
    const { context, blows } = this;
    if (context && blows)
      blows.beat.one(context.currentTime + 0.01, level, {
        ...{ way: [0, -1, 0], near: 1, pace: 0.36 },
      });
  }

  /** Water falls on water over there. */
  burst(way: Vec3, level: number, pace: number): void {
    const { context, blows } = this;
    if (context && blows)
      blows.burst.one(context.currentTime + 0.01, level, { way, near: 9, pace });
  }

  say(text: string): void {
    this.caption(text);
  }
}
