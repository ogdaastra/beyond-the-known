/** What each ear is left with of a sound. The left one is first. */
export type Both = readonly [left: number, right: number];

export interface Shelf {
  readonly type: 'lowshelf' | 'highshelf';
  readonly hertz: number;
}

/**
 * The last of the way to the eardrums, one for each ear, so that water in one of them leaves the other
 * as it is. With nothing in the way it changes nothing at all.
 */
export class TwoEars {
  readonly input: GainNode;
  private readonly sides: readonly {
    readonly filters: readonly BiquadFilterNode[];
    readonly level: GainNode;
  }[];
  private readonly nodes: readonly AudioNode[];

  constructor(
    private readonly context: BaseAudioContext,
    output: AudioNode,
    shelves: readonly Shelf[],
  ) {
    this.input = context.createGain();
    // Something in the middle of the head has one channel, and belongs to both ears.
    this.input.channelCount = 2;
    this.input.channelCountMode = 'explicit';
    const split = context.createChannelSplitter(2);
    const join = context.createChannelMerger(2);
    this.input.connect(split);
    join.connect(output);
    this.sides = [0, 1].map((side) => {
      const level = context.createGain();
      const filters = shelves.map(({ type, hertz }) => {
        const filter = context.createBiquadFilter();
        filter.type = type;
        filter.frequency.value = hertz;
        filter.gain.value = 0;
        return filter;
      });
      for (const [i, filter] of filters.entries()) filter.connect(filters[i + 1] ?? level);
      split.connect(filters[0] ?? level, side);
      level.connect(join, 0, side);
      return { filters, level };
    });
    this.nodes = [this.input, split, join];
  }

  /** For one ear: decibels for each of the shelves, and how much of all of it is left. */
  set(side: 0 | 1, bends: readonly number[], level: number, slide: number): void {
    const ear = this.sides[side];
    if (!ear) return;
    const now = this.context.currentTime;
    for (const [i, { gain }] of ear.filters.entries())
      gain.setTargetAtTime(bends[i] ?? 0, now, slide);
    ear.level.gain.setTargetAtTime(level, now, slide);
  }

  disconnect(): void {
    for (const node of this.nodes) node.disconnect();
    for (const { filters, level } of this.sides)
      for (const node of [...filters, level]) node.disconnect();
  }
}
