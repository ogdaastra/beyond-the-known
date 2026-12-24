import type { Vec3 } from '../contracts';

/** What the rooms under the trench are to those that live in them. The place itself says how it is. */
export interface Deep {
  /** Seconds from one call to the next. */
  readonly beat: number;
  /** Seconds into a call at which each of its notes begins. */
  readonly notes: readonly number[];
  /** Whether this is in the rooms, and not in the open sea over them. */
  inside(at: Vec3): boolean;
  /** How hard the water is drawn down through the first of them now, from 0 to 1. */
  draught(seconds: number): number;
  /** Chimneys that boil over. Each works up to it from -1 to 0, boils from 0 to 1, and then rests. */
  readonly vents: readonly {
    readonly at: Vec3;
    readonly boiling: (seconds: number) => number | null;
  }[];
  /** Water too heavy to mix with the rest: middle and reach of each lake, and how high it stands. */
  readonly lakes: readonly (readonly [x: number, z: number, r: number])[];
  readonly brine: number;
  /**
   * The way that the great one takes. When it is called it goes by `way` instead, which leaves that
   * one for a while, and waits where it comes to `stop`.
   */
  readonly round: readonly Vec3[];
  readonly visit: { readonly way: readonly Vec3[]; readonly stop: Vec3 };
  /** The puzzle that calls it there, once that is solved. */
  readonly answer: string;
}

/** How far a chimney near here has come, or null while all of them are at rest. */
export function stirring(
  { vents }: Pick<Deep, 'vents'>,
  [x, , z]: Vec3,
  metres: number,
  seconds: number,
): { readonly at: Vec3; readonly heat: number } | null {
  for (const { at, boiling } of vents) {
    if (Math.hypot(at[0] - x, at[2] - z) > metres) continue;
    const heat = boiling(seconds);
    if (heat !== null) return { at, heat };
  }
  return null;
}
