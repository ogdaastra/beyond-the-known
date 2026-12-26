import { Drops } from './drops';
import { lays } from './field';
import type { Library } from './library';
import { Strand } from './strand';

/** What is between somebody and the rain: nothing, a roof that somebody built, or rock. */
export type Cover = 'none' | 'roof' | 'rock';

/** `open` is the rain outside, `drum` the whole roof under it, and `patter` one drop on it. */
const LOUD: Readonly<Record<Cover, Readonly<Record<'open' | 'drum' | 'patter', number>>>> = {
  none: { open: 0.6, drum: 0, patter: 0 },
  // A wall takes the edge off what is left of the open rain. See `cutoff` of the mix.
  roof: { open: 0.34, drum: 0.04, patter: 0.17 },
  rock: { open: 0.14, drum: 0, patter: 0.17 },
};
/** Seconds to go from one side of a door to the other. */
const DOOR = 0.6;
/** Drops in a second that are heard one by one, in the hardest rain. */
const PATTER = 16;
/** Low over the head, and wide enough that some of them come down beside it. */
const ROOF = { above: 1.3, reach: 3 };
/** Heavy stone answers a drop lower than a thin plate does. */
const HEAVY = 0.72;

/**
 * Rain on open ground, or on what is overhead. The open rain is part of the world outside, which walls
 * and water dull. The roof is on this side of the wall, so nothing dulls that.
 */
export class RainVoice {
  private readonly open: Strand;
  private readonly drum: Strand;
  private readonly patter: Drops;

  constructor(context: AudioContext, outside: AudioNode, inside: AudioNode, library: Library) {
    this.open = new Strand(context, library, 'world/rain-open-1', outside, { lay: lays.falling });
    this.drum = new Strand(context, library, 'world/rain-roof-1', inside, { lay: lays.falling });
    this.patter = new Drops(context, library, 'world/rain-tin-1', inside, 0.25);
  }

  /**
   * `amount` from 0 to 1, and `above` how much of it comes down on the roof there. Call a few times
   * a second.
   */
  set(amount: number, cover: Cover, above = 1): void {
    const { open, drum, patter } = LOUD[cover];
    // Even a little rain is heard under a roof.
    const drops = above * amount ** 0.6;
    this.open.set(open * amount, DOOR);
    this.drum.set(drum * drops * amount, DOOR);
    this.patter.fall(PATTER * drops, patter * Math.sqrt(drops), {
      ...ROOF,
      pace: cover === 'rock' ? HEAVY : 1,
    });
  }
}
