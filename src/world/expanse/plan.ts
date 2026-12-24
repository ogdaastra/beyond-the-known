import type { Vec3 } from '../../contracts';

/** Where things are in the deep water. The land is cut and the old work built by the same numbers. */

/** A bell on a pylon: a ring to stand on with the water open in the middle, under a dome of air. */
export interface Bell {
  readonly id: string;
  /** Level of the ring. The air goes down to just under it. */
  readonly y: number;
}
export interface Pylon {
  readonly id: string;
  readonly x: number;
  readonly z: number;
  /** Radius at the head. It is wider lower down. */
  readonly r: number;
  readonly head: number;
  /** Well under the rock that it stands in. */
  readonly foot: number;
  readonly turn: number;
  readonly bells: readonly Bell[];
}
export const pylons: readonly Pylon[] = [
  {
    id: 'brink',
    x: -64,
    z: -303,
    r: 4.2,
    head: -40,
    foot: -180,
    turn: 0.3,
    bells: [{ id: 'brink_watch', y: -71 }],
  },
  {
    id: 'tall',
    x: 26,
    z: -374,
    r: 5.4,
    head: 24,
    foot: -335,
    turn: 0.9,
    bells: [{ id: 'tall_high', y: -38 }],
  },
  {
    id: 'middle',
    x: -124,
    z: -388,
    r: 5,
    head: -84,
    foot: -335,
    turn: 0,
    bells: [
      { id: 'middle_high', y: -132 },
      { id: 'middle_low', y: -212 },
    ],
  },
  { id: 'inner', x: -46, z: -394, r: 4.6, head: -58, foot: -335, turn: 0.5, bells: [] },
  {
    id: 'far',
    x: 104,
    z: -452,
    r: 5.4,
    head: -66,
    foot: -335,
    turn: 0.2,
    bells: [{ id: 'far_low', y: -150 }],
  },
  { id: 'north', x: 118, z: -604, r: 5, head: -36, foot: -335, turn: 1.1, bells: [] },
  {
    id: 'west',
    x: -610,
    z: -150,
    r: 4.8,
    head: -30,
    foot: -335,
    turn: 0.4,
    bells: [{ id: 'west_bell', y: -92 }],
  },
  { id: 'edge', x: -574, z: 20, r: 4.4, head: -52, foot: -300, turn: 0.8, bells: [] },
  { id: 'corner', x: -300, z: -404, r: 4.8, head: -48, foot: -335, turn: 0.1, bells: [] },
  {
    id: 'south',
    x: 268,
    z: 530,
    r: 4.8,
    head: -24,
    foot: -270,
    turn: 0.6,
    bells: [{ id: 'south_bell', y: -66 }],
  },
];
export function pylonAt(id: string): Pylon {
  const found = pylons.find((each) => each.id === id);
  if (!found) throw new Error(`No pylon ${id}`);
  return found;
}

/** The room at the foot of the southern wall, where the rock has set round something older. */
export const vault = { at: [-120, -312, -346] as Vec3, long: 21, wide: 15, high: 13 } as const;
/** The ring at the back of it, across the way to the south. */
export const gate = { at: [-120, -312, -328] as Vec3, r: 5 } as const;
/** Slabs stand along the western side of the vault with the pictures on them. */
export const tablet = { at: [-134, -312, -342] as Vec3 } as const;

/** Crystal that came up through the floor of the deep: middle at its foot, size and lean. */
export const splinters: readonly (readonly [
  x: number,
  y: number,
  z: number,
  size: number,
  turn: number,
])[] = [
  [-153, -319, -380, 0.9, 5.1],
  [-125, -316, -359, 1.5, 4.9],
  [-182, -290, -356, 2.4, 3.6],
  [-117, -317, -391, 2.3, 5.1],
  [-94, -319, -424, 3.0, 0.9],
  [-65, -319, -389, 0.9, 5.1],
  [-84, -320, -386, 0.8, 5.2],
  [13, -319, -416, 1.4, 1.2],
  [43, -318, -415, 1.0, 2.8],
  [33, -318, -422, 3.1, 4.9],
  [46, -319, -374, 0.8, 4.8],
  [121, -320, -486, 0.9, 5.4],
  [117, -319, -497, 1.4, 0.5],
  [101, -318, -482, 2.9, 4.5],
  [142, -317, -501, 1.1, 5.2],
  [139, -293, -583, 1.7, 5.8],
  [141, -238, -609, 2.1, 3.8],
  [146, -293, -570, 3.1, 3.0],
  [-290, -252, -412, 1.9, 0.1],
  [-270, -317, -415, 0.8, 0.5],
  [-270, -318, -398, 0.8, 4.5],
  [-251, -321, -390, 1.4, 3.3],
  [-315, -245, -372, 3.0, 3.3],
  [-344, -245, -359, 1.2, 1.6],
  [-575, -306, -387, 3.4, 2.1],
  [-527, -244, -396, 1.0, 5.7],
  [-570, -243, -418, 2.3, 3.5],
  [-569, -286, -381, 3.3, 0.5],
  [-657, -245, -276, 0.8, 3.2],
  [-661, -245, -297, 2.2, 2.8],
  [-598, -242, -179, 0.9, 4.7],
  [-653, -244, -192, 1.3, 0.1],
  [-553, -242, -72, 2.5, 4.5],
  [-580, -243, -104, 1.6, 3.1],
  [-593, -243, 8, 2.5, 4.0],
  [-598, -236, 54, 2.6, 6.1],
  [-642, -245, 169, 0.9, 2.2],
  [-670, -244, 168, 1.3, 6.1],
  [-660, -318, 140, 2.3, 4.4],
  [262, -243, 507, 2.7, 5.2],
  [296, -245, 681, 0.8, 3.5],
  [301, -245, 691, 2.1, 0.6],
  [-285, -244, -650, 3.1, 1.9],
  [-281, -244, -618, 1.0, 1.0],
];
/** Where water comes out of the wall between old vanes, and which way it runs: along +X, turned. */
export const duct = { at: [-98, -168, -329.5] as Vec3, turn: 1.45 } as const;
