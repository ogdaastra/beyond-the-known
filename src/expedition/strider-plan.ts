import { AXLES, RADIUS, TRACK } from './strider';

export type Triple = readonly [number, number, number];

/**
 * Where everything in and on the Strider is. It is drawn with its nose along +X, the right side
 * along +Z and the axles at 0, and turned to face -Z at the end.
 */

/** Metres above the axles that somebody inside stands on, and the lining over their head. */
export const FLOOR = 0.42;
export const CEILING = 2.64;
/** Half the width of the aisle, up to the lockers and the bunk. */
export const AISLE = 0.97;

/** Turns a place on the plan into the rover's own frame. */
export const place = ([x, y, z]: Triple): Triple => [z, y, -x];

/** The driver's eyes, and the places that hands reach for. */
export const EYE = place([1.02, 1.8, 0]);
export const COLUMN: Triple = [1.47, 1.26, 0.33];
/** The drawer that opens when somebody looks into the hold, on the plan. */
export const DRAWER: Triple = [-0.7, 1.32, -0.985];
/** The switch of the lamps in the cabin, on the plan. */
export const ROCKER: Triple = [-2.36, 1.62, -0.6];
export const LEVER = place([0.42, 1.06, 0.98]);
export const BUNK = place([-0.86, 1.08, 1.02]);
export const LOCKER = place([-0.56, 1.2, -0.98]);
export const CRADLE = place([-1.86, 1.2, -1.02]);
export const SWITCH = place([-2.3, 1.62, -0.66]);
export const DOOR = place([-2.42, 1.3, 0]);
export const SEAT = place([0.86, 1.12, 0]);
export const LANTERN = place([-0.35, CEILING, 0.52]);
/** Where feet go: inside the door, beside the seat, and down on the ground behind. */
export const THRESHOLD = place([-1.75, FLOOR, 0]);
/** The eyes of somebody who has their head out of the door. */
export const DOORWAY = place([-2.7, FLOOR + 1.25, 0]);
export const BESIDE = place([0.3, FLOOR, 0]);
export const OUTSIDE = place([-3.35, -RADIUS, 0]);
export const HINGE = place([-2.45, 0, -0.46]);
export const HEADLAMPS: readonly Triple[] = [place([2.55, 0.93, -0.93]), place([2.55, 0.93, 0.93])];
/** The foot of the radio mast on the roof, and how tall it stands. */
export const MAST = place([-2.05, 2.86, 0.8]);
export const MAST_TALL = 1.44;
/** Along the arm from its pivot to the wheel. */
export const ARM = 0.62;

/** Everything in the cabin that stops a person, as boxes in the rover's own frame. */
export const solids: readonly { readonly at: Triple; readonly half: Triple }[] = (
  [
    // Floor, ceiling, sides, the rear wall and the dashboard.
    [-2.6, 2.6, FLOOR - 0.4, FLOOR, -1.6, 1.6],
    [-2.6, 2.6, CEILING, CEILING + 0.4, -1.6, 1.6],
    [-2.6, 2.6, FLOOR, CEILING, -1.6, -AISLE],
    [-2.6, 2.6, FLOOR, CEILING, AISLE, 1.6],
    [-2.9, -2.4, FLOOR, CEILING, -1.6, 1.6],
    [1.52, 2.6, FLOOR, CEILING, -1.6, 1.6],
    // The seat.
    [0.62, 1.12, FLOOR, 1.6, -0.27, 0.27],
  ] as const
).map(([x0, x1, y0, y1, z0, z1]) => ({
  at: place([(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2]),
  half: [(z1 - z0) / 2, (y1 - y0) / 2, (x1 - x0) / 2],
}));

/** Where each wheel's arm is held on the frame, for the wheels in the order they are listed. */
export const pivots = AXLES.flatMap((z, i) =>
  // The front pair reaches forward and the others back, so that nothing hangs out at either end.
  [-TRACK, TRACK].map((x): Triple => [Math.sign(x) * 1.02, 0, z + (i ? -ARM : ARM)]),
);

/** Colours of the expedition's kit. */
export const ivory = 0xe7dec3;
export const pale = 0xf3ecd8;
export const accent = 0xf47736;
export const slate = 0x39505c;
export const deep = 0x26363f;
export const seal = 0x17222d;
export const steel = 0x8b9aa2;
export const cloth = 0x345368;
export const quilt = 0x44687e;
export const cream = 0xd8d0ba;
export const timber = 0x8d8468;
export const mint = 0x6fe8d2;
export const amber = 0xffb35c;
