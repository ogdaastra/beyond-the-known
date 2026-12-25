import type { Vec2, Vec3 } from '../../contracts';
import type { Lines } from './hull';
import type { Berth } from './shape';

/** The stone carrier, and how much of it is under the sand. */
export const SUNK = 1.25;
const bed = -81.1;
export const carrier: Berth & { readonly lines: Lines } = {
  at: [-156, bed - SUNK, -444],
  turn: 0.79,
  roll: 0.045,
  pitch: 0.006,
  lines: { half: 26, beam: 6.7, deep: 6.8, sheer: 1.7, rake: 3.4, stem: 12.4 },
};
/** Its younger sister. The bed has moved under it since, along one line. */
export const parted = {
  lines: { half: 19, beam: 5.2, deep: 5.2, sheer: 1.4, rake: 2.7, stem: 9.6 } satisfies Lines,
  /** Metres from the middle of the hull to the cut. */
  cut: 2.2,
  halves: [
    { at: [215, -82, 474], turn: Math.PI / 2, roll: -0.03 },
    { at: [217, -81.8, 473.4], turn: Math.PI / 2, roll: 0.02, pitch: -0.008 },
  ] satisfies readonly [Berth, Berth],
} as const;

/** Three boats next to each other at the bottom of the lagoon. */
export const boat: Lines = {
  half: 3.3,
  beam: 1.02,
  deep: 1.05,
  sheer: 0.42,
  rake: 0.62,
  stem: 2.1,
};
export const landed: readonly Berth[] = [
  { at: [155.3, -11.1, 74.7], turn: 0.05 },
  { at: [155, -11.1, 77.6], turn: 0 },
  { at: [154.6, -11.1, 80.5], turn: -0.08 },
];
/** One that would still float, and the ring in the floor that holds it down. */
export const waiting: Berth & { readonly line: Vec3 } = {
  at: [-156, -251.4, -50],
  turn: 0.35,
  line: [-156, -256, -50],
};

export const slung: Berth = { at: [212, -17.1, -220], turn: 0.4 };
export const mooring: Berth = { at: [-404, -14.4, 139], turn: 0.62 };
/** A slab under the shallows, with nine sockets in each row. */
export const lamps: Berth & { readonly rows: number; readonly left: number } = {
  at: [-74, -240.65, 146],
  turn: -0.35,
  rows: 5,
  left: 4,
};
export const stranger: Berth = { at: [-324, -243.6, -532], turn: 0.5 };
/** Metres from the middle of the rings of gravel to the last of them. */
export const level = { at: [500, -31.6, -588] as Vec3, r: 11.5 } as const;

/** What has to stay clear: the middle of it, and metres from there. */
export const footprints: readonly {
  readonly at: Vec2;
  readonly y: number;
  readonly radius: number;
}[] = [
  ...[-20, -12, -4, 4, 12, 20].map((u) => ({
    at: [
      carrier.at[0] + u * Math.cos(carrier.turn),
      carrier.at[2] - u * Math.sin(carrier.turn),
    ] as Vec2,
    y: bed,
    radius: 9.5,
  })),
  ...[-14, -5, 5, 14].map((u) => ({
    at: [216, 474 - u] as Vec2,
    y: -80.8,
    radius: 8,
  })),
  { at: [155, 77.6], y: -11.6, radius: 5.6 },
  { at: [-156, -50], y: -256, radius: 4 },
  { at: [212, -220], y: -17.1, radius: 8.5 },
  { at: [-404, 139], y: -14.4, radius: 4.5 },
  { at: [-74, 146], y: -241, radius: 7.5 },
  { at: [-324, -532], y: -243.6, radius: 4 },
  { at: [500, -588], y: -34.9, radius: 8 },
];
