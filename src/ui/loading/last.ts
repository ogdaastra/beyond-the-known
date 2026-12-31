import type { Smoothness } from './leap/messages';

const KEY = 'beyond-the-known-loading';

/** How the last game was loaded from the title. Only the speed test tells about it. */
export interface LastLoading {
  /** The commit that it was built from. */
  readonly build: string;
  /** Seconds from the title until it could be entered. */
  readonly seconds: number;
  readonly smooth: Smoothness;
}

export function keepLoading(last: LastLoading): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(last));
  } catch {
    // Then the speed test says nothing about it.
  }
}

/** In words, or nothing if none is known. */
export function lastLoading(): string | null {
  try {
    const { build, seconds, smooth } = JSON.parse(
      localStorage.getItem(KEY) ?? 'null',
    ) as LastLoading;
    const { pictures, stops, stood, longest } = smooth;
    return [
      `${seconds.toFixed(1)} s, build ${build}`,
      `${(pictures / Math.max(0.1, smooth.seconds)).toFixed(0)} fps`,
      `stood still ${String(stops)} times for ${stood.toFixed(1)} s, at most ${longest.toFixed(1)} s`,
    ].join(', ');
  } catch {
    return null;
  }
}
