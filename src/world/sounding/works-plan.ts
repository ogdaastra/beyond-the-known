import type { Vec3 } from '../../contracts';
import { BRINE, chimneys, mouth, well } from './plan';

/**
 * Where the finds in the rooms under the trench stand. Heights are asked of the ground when a thing
 * is put down, and the ones here are only where to begin to look for it.
 */

/** The first line: a drum by the hole, the edge it goes over, and where the weight on it came down. */
export const reel = { at: [34, -318.9, -446], turn: Math.atan2(20, -14) } as const;
export const firstLine = {
  /** Over the ground, to the edge. */
  edge: [48, -458.3],
  /** It rests on the rock once more, at the narrowest place in the hole. */
  knee: [50.45, -344.4, -460.6] as Vec3,
  /** Straight down from here, along the side and clear of whatever swims up the middle. */
  hang: [50.9, -461],
  /** Where it stops lying on the rock and hangs free. */
  from: -346.5,
} as const;
export const lead: Vec3 = [51.9, -397.3, -461.4];

/** On the ledge in the first room: the slab with mistakes in it, and the horn. */
export const slab = { at: [125, -398, -473.5] as Vec3, turn: -Math.PI / 2 } as const;
export const horn = {
  at: [113.6, -398.1, -457] as Vec3,
  /** Down the way to the second room, where the sound comes up. */
  aim: [-18, -425, -584] as Vec3,
} as const;

/** The second line hangs from here, and goes down the straight hole. */
export const boom = {
  at: [-130.2, -551.7, -620] as Vec3,
  /** The end of it, over the hole. */
  tip: [-139.1, -546.3, -620.9] as Vec3,
} as const;

/** Where the last thing that anybody built here stands, and the seat beside it. */
export const stand = { at: [-86, -508.1, -604.5] as Vec3, turn: -Math.PI / 2 } as const;
export const seat = { at: [-101.4, -508, -606.6] as Vec3, turn: -Math.PI / 2 } as const;
/** Metres that a bar has to be long to sound once, twice, three and four times as high. */
export const lengths = [1.84, 1.3, 1.06, 0.92] as const;
/** Which bar hangs where, from left to right for somebody who looks out over the edge. */
export const order = [3, 1, 4, 2] as const;
/** How far a bar hangs from the middle of the frame, and how high its upper end is. */
export const hung = (place: number) => (place - 1.5) * 0.82;
export const HOOK = 2.5;
/** The lowest note that is called here, in hertz. The others are two, three and four times it. */
export const CALL = 82.41;

const eighth = chimneys[8] ?? [-404, -574, 4, 16];
/** A rib that was there before the chimney was. */
export const rib = { x: eighth[0], z: eighth[1], y: -645.6 } as const;

/** Two lay here, side by side, with their tails in the brine. The turn is the way that they faced. */
export const prints = {
  brine: BRINE,
  middle: [-416, -655, -489] as Vec3,
  large: { at: [-424.8, -655, -486.8] as Vec3, turn: 1.36, size: 1 },
  small: { at: [-414.9, -654.8, -492.3] as Vec3, turn: 1.24, size: 0.4 },
} as const;

/** The last floor: eleven of them with their heads together, and room for one more. */
export const ring = {
  x: 16,
  y: -745,
  z: -562,
  /** From the middle to the tips of the jaws. */
  head: 8,
  places: 12,
} as const;
/** The place that nobody lies in. It looks towards the straight hole. */
export const EMPTY = Math.atan2(well.x - ring.x, well.z - ring.z);
/** Which way each place lies from the middle, the empty one first. */
export const places: readonly number[] = Array.from(
  { length: ring.places },
  (_, i) => EMPTY + (i * 2 * Math.PI) / ring.places,
);
/** A point so far from the middle of the ring. */
export const spoke = (turn: number, far: number): readonly [x: number, z: number] => [
  ring.x + far * Math.sin(turn),
  ring.z + far * Math.cos(turn),
];
export { mouth, well };
