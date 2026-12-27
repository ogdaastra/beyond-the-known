import type { Vec3 } from '../../contracts';
import { seeps } from '../deep/mouths';

/**
 * What ties the regions together under water. Three streams run round the outside of the land, one old
 * river still runs under it, and gas comes up out of the deep in columns that carry whoever is in them.
 * From the edge of one place each of these, or what stands beside it, is the first thing seen of the next.
 */

/** The middle of a stream, and metres from there to where the water stands still again. */
export type Reach = readonly [x: number, y: number, z: number, r: number];
export interface Stream {
  readonly id: string;
  /** Metres a second in the middle, where it is as wide as `narrow`. Slower where it is wider. */
  readonly pace: number;
  readonly narrow: number;
  /** It has rock all round it. */
  readonly under?: boolean;
  readonly line: readonly Reach[];
}

export const streams: readonly Stream[] = [
  {
    // In through the bed of the bay, under the land, and out in the wall of the cleft.
    id: 'river',
    pace: 5.6,
    narrow: 5.5,
    under: true,
    line: [
      [-74, -8, -116, 9],
      [-74, -24, -116, 7],
      [-73.5, -39, -110, 7],
      [-71, -41, -84, 5.5],
      [-58, -41, -46, 5.5],
      [-38, -41, -6, 5.5],
      [-23, -40, 26, 7.5],
      [-21, -39, 44, 9],
      [-17, -40, 64, 7.5],
      [-4, -40, 96, 5.5],
      [-15, -40, 132, 5.5],
      [-14, -40, 172, 7.5],
      [-11, -39, 196, 9],
      [-7, -40, 218, 7.5],
      [9, -40, 254, 5.5],
      [6, -40, 292, 5.5],
      [0, -40, 326, 7.5],
      [0, -39, 344, 9],
      [2, -40, 364, 7.5],
      [13, -38, 400, 5.5],
      [19, -32, 432, 5.5],
      [16, -26, 456, 6],
      [14, -23, 473, 6],
      [14, -15, 481, 7],
    ],
  },
  {
    // Along the south, from the deep between the coasts to the far end of the red country.
    id: 'south',
    pace: 6.4,
    narrow: 6,
    line: [
      [190, -13, 664, 6],
      [146, -12, 692, 7],
      [96, -10.5, 702, 6],
      [40, -11.5, 702, 7],
      [-30, -12, 701, 7],
      [-100, -12, 701, 7],
      [-180, -12, 702, 7],
      [-250, -12.5, 698, 7],
      [-316, -14, 682, 7],
      [-368, -13, 650, 7],
      [-420, -12, 612, 6.5],
      [-468, -14, 584, 6.5],
      [-502, -14, 560, 6],
    ],
  },
  {
    // Up the west, along the line where the shelf goes down into the deep.
    id: 'west',
    pace: 6.4,
    narrow: 6,
    line: [
      [-520, -14, 522, 6],
      [-514, -12, 474, 7],
      [-508, -10.5, 430, 6.5],
      [-508, -10.5, 380, 6.5],
      [-517, -15, 330, 7],
      [-520, -19, 280, 7],
      [-520, -19, 226, 7],
      [-540, -15.5, 166, 6.5],
      [-546, -18, 110, 7],
      [-542, -19, 60, 7],
      [-538, -19, 0, 7],
      [-536, -19, -60, 7],
      [-526, -18, -120, 7],
      [-508, -15, -166, 6.5],
      [-484, -11, -194, 5.5],
      [-450, -11, -206, 6],
    ],
  },
  {
    // Down the east: past the bank, outside of the old roads, and on to the broken ring.
    id: 'east',
    pace: 6.4,
    narrow: 6,
    line: [
      [232, -9.5, -206, 5],
      [290, -10.5, -220, 6],
      [350, -10, -216, 6],
      [400, -7.8, -193, 5.2],
      [462, -6.6, -187, 4.8],
      [530, -7.8, -175, 5.2],
      [592, -11, -170, 6.5],
      [642, -13, -154, 7],
      [679, -12.4, -118, 6.5],
      [690, -16, -60, 7],
      [690, -16, 0, 7],
      [694, -15, 60, 7],
      [696, -14, 104, 6.8],
      [682, -16, 180, 7],
      [668, -15, 240, 7],
      [654, -14, 300, 7],
      [644, -13, 350, 7],
      [632, -11.5, 392, 6.5],
      [610, -8.6, 416, 5],
    ],
  },
];

/** Gas that comes up through the bed: its foot, how wide the column is there, and how hard it lifts. */
export interface Plume {
  readonly at: Vec3;
  readonly r: number;
  /** Metres a second in the middle of it. 0 for one that is only to be seen. */
  readonly lift: number;
}
export const plumes: readonly Plume[] = [
  // Out of the rift in the north, and in a row up its slope towards the old works.
  { at: [62, -318, -426], r: 6, lift: 4.6 },
  { at: [-20, -84, -297], r: 4.4, lift: 4 },
  { at: [-7, -54.9, -283], r: 2, lift: 0 },
  { at: [5, -43.5, -272.5], r: 1.4, lift: 0 },
  // Out of the throats of the tallest chimneys on the hot crack nearer the shore.
  { at: [-172, -38.8, -237], r: 1.4, lift: 0 },
  { at: [-132.5, -43.6, -238], r: 1.2, lift: 0 },
  { at: [-205, -39.6, -236], r: 1.1, lift: 0 },
  // Out of the gallery in the west that lost its roof, and up to the edge of the shelf.
  { at: [-566, -189, -50], r: 5, lift: 4.4 },
  { at: [-519, -76.8, -39], r: 2.2, lift: 0 },
  { at: [-503, -42, -14], r: 1.5, lift: 0 },
  // Out of the longest crack in the south-east, and along the line that it is still tearing.
  { at: [266, -242, 528], r: 5, lift: 4.4 },
  { at: [218, -81.2, 486], r: 2.2, lift: 0 },
  { at: [196, -80.2, 452], r: 1.7, lift: 0 },
  // A thread of it out of the mouth of every cave that has some under its roof.
  ...seeps.map((at): Plume => ({ at, r: 0.6, lift: 0 })),
];
/** Metres under the surface at which a column has come apart. */
export const SPENT = 1.4;

/** Metres that a post of the old road is high, where nothing has broken off. */
export const WHOLE = 12.5;
/** Metres that the old road was wide. */
const WIDE = 13;
/**
 * A road from the shore of the city to the old works in the east, before the sea came over it. Posts
 * stood along both sides: the ground under the northern and the southern one, and how high what is
 * left of it is.
 */
const road: readonly {
  readonly x: number;
  readonly z: number;
  readonly north: readonly [ground: number, high: number];
  readonly south?: readonly [ground: number, high: number];
}[] = [
  { x: 424, z: -8, north: [-17, 12.5], south: [-16.9, 12.5] },
  { x: 455, z: -11, north: [-15.7, 12.5], south: [-15.8, 6.4] },
  { x: 486, z: -12, north: [-16.2, 13], south: [-15.8, 12.5] },
  // The other one fell in when the ground opened.
  { x: 512, z: -12, north: [-14.8, 5.2] },
  { x: 547, z: -7, north: [-16.1, 12.7], south: [-17.5, 13] },
];
export interface Post {
  readonly at: Vec3;
  readonly high: number;
  /** Which way along z the road is from it. */
  readonly inward: 1 | -1;
}
export const posts: readonly Post[] = road.flatMap(({ x, z, north, south }): Post[] => [
  { at: [x, north[0], z - WIDE / 2], high: north[1], inward: 1 },
  ...(south
    ? [{ at: [x, south[0], z + WIDE / 2], high: south[1], inward: -1 } satisfies Post]
    : []),
]);

/** The upper parts of the broken ones: the middle of the end that broke, and of the head. */
export const fallen: readonly {
  readonly from: Vec3;
  readonly to: Vec3;
  /** How high up it broke. */
  readonly broke: number;
  /** Its light has not gone out. */
  readonly lit: boolean;
}[] = [
  { from: [457.6, -15.2, -1.6], to: [463.4, -15.3, 0.2], broke: 6.4, lit: true },
  { from: [509.4, -14.3, -21.4], to: [502.4, -14.65, -23.6], broke: 5.2, lit: false },
];
