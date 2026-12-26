import type { Vec2, Vec3 } from '../../contracts';

/**
 * Where the old stonework of the first region stands. The tool that bakes the land cuts the rock
 * from these numbers, and the game builds the walls and floors inside from the same ones.
 */

/** The faces of a room, from its north-west corner on the floor to the opposite corner above. */
export interface Room {
  readonly min: Vec3;
  readonly max: Vec3;
}

/** The round court at the bottom of the shaft in the headland. */
export const court = { at: [-160, 11.7, -40] as Vec3, r: 9, well: 2.3 } as const;
/** The room under it, round the foot of the same well. */
export const vault = { at: [-160, 1, -40] as Vec3, r: 6.4, high: 6 } as const;
/** From the court down to the hall. */
export const stairNorth = {
  from: [-160, 11.7, -50.4] as Vec3,
  to: [-160, 5, -64] as Vec3,
  half: 1.7,
  high: 3.5,
} as const;
/** Its steps begin at the paving of the court. */
export const stepsNorth = {
  half: 2.06,
  at: [
    [-160, 11.7, -49.3],
    [-160, 11.7, -50.4],
    [-160, 5, -64],
  ] as readonly Vec3[],
} as const;
export const hall: Room = { min: [-172, 5, -86], max: [-148, 11.4, -64] };
/** The slab of living rock in the middle of its floor. */
export const slab = { at: [-160, 5, -75] as Vec3, r: 3.4 } as const;
/** A room with one side open to the sea, high in the north face of the headland. */
export const loggia: Room = { min: [-167, 5, -99], max: [-153, 9.8, -86] };
/** From the hall down to the water. A channel runs beside the steps. */
export const stairEast = {
  from: [-144.6, 5, -69.4] as Vec3,
  to: [-144.6, 1, -59.4] as Vec3,
  half: 1.7,
  high: 3.4,
} as const;
/** What the steps there leave free is a way for the water. */
export const stepsEast = {
  half: 1.55,
  at: [
    [-145.4, 1.12, -59.4],
    [-145.4, 5, -67.4],
  ] as readonly Vec3[],
} as const;
/** The dry channel: from the living rock across the floor, down beside the steps, to the water. */
export const dryChannel: readonly Vec3[] = [
  [-158.5, 4.92, -71.6],
  [-158.5, 4.92, -70.4],
  [-143.25, 4.9, -70.4],
  [-143.25, 4.88, -67.4],
  [-143.25, 1.04, -59.4],
  [-143.25, 1.03, -57.2],
  [-135.9, 0.99, -57.2],
];
export const dock: Room = { min: [-142, 1, -66], max: [-114, 8.4, -45] };
/** The water inside it. The rest of the floor is quay. */
export const basin = { min: [-136, -53] as Vec2, max: [-117, -66] as Vec2, bed: -6.6 } as const;
/** The way in from the sea. */
export const gateway = { from: -133, to: -120, top: 5.6, bed: -7, z: [-76, -66] as Vec2 } as const;
/** Three pillars at the edge of the water, and the marks and the metal near them. */
export const controls = [-127, 1.12, -50.4] as Vec3;
export const plinth = [-139.4, 1.12, -49.6] as Vec3;
export const lip = [-131.6, 1.12, -52.6] as Vec3;
/** A straight channel through the rock to the bay, shut by a slab of stone that slides. */
export const conduit = {
  gate: [-115, -3.2, -59.5] as Vec3,
  half: 2.6,
  /** The middle of the water in it, and on along the bed of the bay to the north. */
  way: [
    [-117, -3.2, -59.5],
    [-101, -3.6, -60],
    [-86, -5, -68],
    [-66, -7, -92],
    [-44, -7.4, -122],
    [-30, -7, -146],
  ] as readonly Vec3[],
} as const;

/** The flat-topped hill in the south, and what stands on it. */
export const summit = [30, 49.6, 340] as Vec3;
/** The cave at the end of the long strand. */
export const breathing = [108, 0.7, -56] as Vec3;
/** What is left of a building on the bed of the bay. */
export const drowned = { at: [-33, -13.4, -72] as Vec3, dish: [-46, -20, -88] as Vec3 } as const;
/** The sloping stone in the first shallow water, with its face to whoever comes from the landing. */
export const pegs = { at: [4.5, -2.72, 1.5] as Vec3, turn: 0.12 } as const;
/** The seat on the eastern edge of the pit, looking out over the dish. */
export const seat = { at: [-34.8, -14.25, -89.2] as Vec3, turn: -1.52 } as const;
/** Half-way through the ridge. */
export const tunnel = [104, 6.9, 100] as Vec3;
/** A crack between two of the tall fins in the west. */
export const crack = [-300, 12.2, 132] as Vec3;
/** The dry gallery over the underground stream, and the pit at the end of it. */
export const gallery = [-136, 9.9, 142] as Vec3;
export const pit = [-103, 8.4, 170] as Vec3;

/** Ground that nothing new can be built on: round the mouth of the shaft, the stone and the crack. */
export const openGround = [
  { at: [court.at[0], court.at[2]], radius: 12.5 },
  { at: [summit[0], summit[2]], radius: 5 },
  { at: [crack[0], crack[2]], radius: 5 },
] as const;
