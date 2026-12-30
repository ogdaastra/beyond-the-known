/**
 * Goes up and down between -1 and 1 about as often as a sine does, but no two swings last as long
 * or reach as far. For whatever breathes, bobs, looks about or hangs in the water, since the same
 * swing over and over looks like clockwork.
 */
export const uneven = (t: number): number =>
  Math.sin(t + 0.9 * Math.sin(0.37 * t + 0.8)) * (0.86 + 0.14 * Math.sin(0.23 * t + 2.1));
