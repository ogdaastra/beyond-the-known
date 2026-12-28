import type { Vec3 } from '../../contracts';
import { PLUMB } from '../../world/flue/plan';

/** Where things are on the float and in the ball, in metres. The ball counts from its middle. */

/** The ball hangs over the pool in the float with its middle here, and that is as high as it goes. */
export const HUNG: Vec3 = [PLUMB.x, 3.05, PLUMB.z];
/** The deck of the float: how high its top is, half its width, and half the width of the pool. */
export const DECK = { top: 1.72, half: 4.4, pool: 2 } as const;
/** The wheel at the head of the frame that the cable goes over. */
export const SHEAVE: Vec3 = [0, 8.35, 0];
/** The drum, with its axle along X. */
export const DRUM = { at: [0, 2.95, 3.3] as Vec3, radius: 0.86, wide: 1.9 } as const;
/** The lamp and the bell on top of the frame. */
export const MAST: Vec3 = [0, 11.6, 0];
export const TOLL: Vec3 = [0, 9.9, 0];
/** Somebody who climbs out stands here and looks at the ball. The ladder is on this side as well. */
export const STEP: Vec3 = [0, DECK.top, -3.2];

/** The inside of the glass. */
export const GLASS = 1.28;
/** The eyes of whoever sits in it, before they turn on the seat. */
export const EYE: Vec3 = [0, 0.3, 0.12];
/** The lamp goes round the ball on a rail, this far out and this low, a little right of ahead. */
export const RAIL = { radius: 1.52, y: -0.56, aside: 0.5 } as const;
/** How far the lamp can be tipped up and down. */
export const TIPS = [-1.35, 0.9] as const;

/** The dials in front of the seat: where each has its middle and how wide it is. */
export const DIALS = [
  { name: 'depth', at: [-0.235, -0.205, -0.6], radius: 0.102 },
  { name: 'pull', at: [0, -0.18, -0.665], radius: 0.102 },
  { name: 'draught', at: [0.235, -0.205, -0.6], radius: 0.102 },
] as const satisfies readonly { name: string; at: Vec3; radius: number }[];
/** What the ends of their scales stand for: metres, tonnes, and metres a second of rising water. */
export const ENDS = { depth: 1000, pull: 8, draught: 6 } as const;

/** Where the lever of the winch turns, how long it is, and how far it goes to each side. */
export const LEVER = { at: [-0.33, -0.36, -0.3] as Vec3, long: 0.21, throw: 0.55 } as const;
/** The handle that the lamp and the scanner hang on. */
export const HANDLE: Vec3 = [0.33, -0.17, -0.36];
export const SOLES: readonly [Vec3, Vec3] = [
  [-0.15, -0.94, -0.46],
  [0.15, -0.94, -0.46],
];
