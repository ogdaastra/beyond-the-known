import type { Room } from '../deep/halls';

/**
 * The caves in the slope between the shelf and the deep. Each goes from one hollow, ledge or valley to
 * another, so that nobody has to turn round in one, and several of them make a way along the slope
 * without coming out for long. The land is cut by these numbers, and what lives and shines in there
 * goes by them too. `tools/terrain/land/ledges.ts` has the open ground that they lead to.
 */
export type Stone =
  /** Old sand, in the north and under the plains. */
  | 'sand'
  /** The hard and soft beds of the cape. */
  | 'beds'
  /** Rock that water ran through. */
  | 'flutes'
  /** Blocks that have come apart, with flat walls. */
  | 'joints';
export interface Link {
  readonly rock: Stone;
  /** `[x, floor, z, half its width, height]` all along it. */
  readonly points: readonly (readonly [number, number, number, number, number])[];
  /** Where it opens out: middle, how far the walls are, the floor and the top of the roof. */
  readonly rooms?: readonly Room[];
  /** Holes in its roof that light comes down through: middle, how wide, and the floor under it. */
  readonly shafts?: readonly (readonly [x: number, z: number, r: number, floor: number])[];
}

export const links = {
  // ---- The north: the sea still wears back what is soft between the hard beds -------------------
  // Through a spur, from one valley to the next.
  spur_north: {
    rock: 'sand',
    points: [
      [-239, -65, -253, 7.5, 6.6],
      [-227, -63, -247, 4.4, 6.4],
      [-211, -62, -243, 5.5, 7.5],
      [-199, -61.5, -247, 4, 6.2],
      [-187, -61.5, -255, 4.2, 9],
    ],
    rooms: [[-211, -242, 9, -62.5, -53.5]],
    shafts: [[-218, -239, 2.6, -61]],
  },
  // Out of the bottom of the pit by the hot water, and into the head of a valley.
  pit_valley: {
    rock: 'sand',
    points: [
      [-151, -63, -218, 5, 7.5],
      [-157, -63.5, -230, 4.2, 6.4],
      [-153, -66, -243, 4.6, 7],
      [-148, -70, -256, 8, 6.6],
    ],
  },
  // Under the dunes there is a room with sand running down into it.
  dune_room: {
    rock: 'sand',
    points: [
      [159, -63, -257, 4.6, 9.4],
      [171, -61.5, -251, 4.4, 6.6],
      [185, -61, -247, 6, 8],
      [198, -61.5, -249, 4.2, 6.6],
      [210, -63, -252, 8.5, 6.6],
    ],
    rooms: [[185, -246, 11.5, -61.5, -50.5]],
    shafts: [[188, -238, 3, -60]],
  },
  // The old hall in the north-west has a side door.
  near_side: {
    rock: 'sand',
    points: [
      [-337, -66.5, -297, 5, 8],
      [-346, -67.5, -304, 4, 6.6],
      [-354, -71.5, -313, 5, 7.4],
      [-360, -78, -322, 7.5, 7],
    ],
  },
  first_side: {
    rock: 'sand',
    points: [
      [-349, -44, -245, 5, 7],
      [-356, -44.5, -255, 4, 6],
      [-361, -44, -266, 5, 8],
    ],
  },

  // ---- The west: a shore from long ago, and the water that came out along it ---------------------
  // From the bench round to the first valley.
  bench_valley: {
    rock: 'flutes',
    points: [
      [-503, -50, -126, 8, 5.8],
      [-495, -48.5, -137, 4.4, 6.4],
      [-493, -48, -152, 5, 7.5],
      [-500, -49, -164, 4.2, 6.6],
      [-510, -52, -173, 5, 9.4],
    ],
    rooms: [[-490, -148, 8, -48.5, -39]],
  },
  // And from its head up through the floor of a hole in the plain.
  valley_sink: {
    rock: 'flutes',
    points: [
      [-507, -49.5, -176, 7.6, 9],
      [-497, -46.5, -172, 4.6, 7],
      [-487, -42, -168, 6, 8.5],
      [-478, -35, -164, 4, 6.5],
      [-469, -27, -160, 5, 7],
    ],
  },
  // Two mouths on the bench, and one cave behind them.
  bench_arch: {
    rock: 'flutes',
    points: [
      [-502, -50, -118, 4, 9],
      [-490, -48.5, -114, 4.6, 6.8],
      [-481, -48, -106, 5.5, 7.6],
      [-483, -48.5, -97, 4.6, 6.6],
      [-493, -50.4, -90, 9, 5.4],
    ],
  },
  // The swell blew up through the roof of this one.
  bench_blow: {
    rock: 'flutes',
    points: [
      [-492, -50, -55, 5.4, 11],
      [-480, -48, -53, 5, 7.4],
      [-469, -46, -48, 6, 8.5],
    ],
    rooms: [[-468, -47, 8, -46.5, -36]],
    shafts: [[-464, -45, 3.2, -45]],
  },
  // On from the south end of the bench to the next valley, which has two heads.
  bench_south: {
    rock: 'flutes',
    points: [
      [-505, -50.4, -22, 8, 5.6],
      [-494, -47.5, -13, 4.2, 6.6],
      [-488, -45, 0, 5, 7.4],
      [-492, -42.5, 11, 4, 6.4],
      [-502, -41, 21, 4.6, 8.4],
    ],
  },
  two_heads: {
    rock: 'flutes',
    points: [
      [-499, -40, 23, 4.4, 8.4],
      [-488, -37, 21, 4, 6.2],
      [-479, -35.5, 30, 6, 8],
      [-484, -37.5, 41, 4.4, 6.6],
      [-497, -43, 45, 8, 7],
    ],
    shafts: [[-473, 31, 2.8, -34.5]],
  },
  sink_valley: {
    rock: 'flutes',
    points: [
      [-543, -51, 127, 6, 10],
      [-531, -46.5, 124, 4.4, 6.8],
      [-522, -41.5, 121, 5.5, 7.6],
      [-514, -35, 118, 4, 6.4],
      [-508, -29.5, 116, 5, 7],
    ],
  },
  // Through the cape from one side of it to the other.
  bench_cape: {
    rock: 'flutes',
    points: [
      [-558, -50.4, 183, 9, 5.8],
      [-546, -48.5, 184, 4.4, 6.6],
      [-535, -48, 187, 6, 8.2],
      [-526, -47.5, 196, 4.2, 6.6],
      [-520, -49, 209, 4.6, 9],
    ],
  },
  last_valley: {
    rock: 'flutes',
    points: [
      [-472, -48, 246, 8, 7],
      [-466, -45, 234, 4.4, 6.6],
      [-464, -43.5, 224, 5.5, 7.8],
      [-474, -42, 214, 4, 6.2],
      [-488, -42, 210, 4.4, 8],
    ],
    rooms: [[-463, 226, 8, -44, -35]],
  },

  // ---- The south-east: blocks that are sliding, and the slits between them ------------------------
  slit_plain: {
    rock: 'joints',
    points: [
      [234, -55, 418, 4.6, 8],
      [240, -49.5, 407, 3.4, 7.5],
      [250, -44.5, 399, 4, 8],
      [257, -42.5, 394, 3.6, 7.5],
    ],
    shafts: [[258, 393, 3, -41.5]],
  },
  slit_blocks: {
    rock: 'joints',
    points: [
      [403, -29.5, 492, 4.4, 8],
      [410, -36, 507, 3.4, 7.5],
      [417, -41, 520, 4.2, 8.5],
      [419, -43, 533, 3.4, 7.5],
      [423, -44.5, 549, 4.6, 8],
    ],
  },
  slit_mouth: {
    rock: 'joints',
    points: [
      [421, -50, 604, 4.6, 8],
      [419, -54, 617, 3.4, 7],
      [410, -58.5, 627, 4, 7.5],
      [397, -62, 631, 5, 8],
    ],
  },

  // ---- The north-east: a river that lost its water into the ground --------------------------------
  river_gorge: {
    rock: 'beds',
    points: [
      [439, -46.5, -597, 8.5, 6],
      [425, -48.5, -600, 4.2, 6.4],
      [409, -54, -606, 5, 7.5],
      [391, -61, -612, 5.4, 9.6],
    ],
  },
  gorge_sink: {
    rock: 'beds',
    points: [
      [327, -64, -549, 5.5, 8],
      [334, -58.5, -533, 4.2, 6.6],
      [343, -55, -516, 5.5, 8],
      [345, -53, -499, 4.2, 6.6],
      [351, -51.5, -482, 8, 7.6],
    ],
  },
  sink_river: {
    rock: 'beds',
    points: [
      [353, -51.5, -473, 4.8, 8.4],
      [358, -51.5, -462, 4, 6.2],
      [352, -51.5, -451, 4.6, 6.6],
      [346, -52, -437, 8.5, 7],
    ],
  },

  // ---- Out on the plains: gas went from one hole to the next before it found a way up -------------
  blown_slope: {
    rock: 'sand',
    points: [
      [-522, -52.5, -523, 5.5, 7.5],
      [-517, -58, -510, 4, 6.2],
      [-512, -62, -498, 4, 6.2],
      [-506, -65, -484, 8, 6.6],
    ],
  },
  blown_pair: {
    rock: 'sand',
    points: [
      [-664, -45.5, 524, 5, 6.8],
      [-655, -47, 528, 4, 5.6],
      [-648, -45, 532, 3.8, 5.4],
      [-640, -39.5, 537, 5.4, 6],
    ],
  },
  blown_crack: {
    rock: 'sand',
    points: [
      [-668, -45, 526, 7.4, 6.8],
      [-674, -48.5, 543, 4, 6.4],
      [-669, -50, 560, 5.5, 7.6],
      [-671, -50, 576, 4, 6.4],
      [-664, -52, 592, 5, 8],
    ],
    shafts: [[-666, 558, 2.8, -49]],
  },
  // In at the broken edge of a bed that stands out of the plain, and out of it again further along.
  bank_west: {
    rock: 'sand',
    points: [
      [-687, -36, 489, 4.6, 6],
      [-696, -35.9, 477, 3.8, 4.8],
      [-686, -36.6, 469, 5, 5.8],
      [-675, -37.3, 465, 3.8, 5],
      [-661, -38.2, 471, 4.6, 6.2],
    ],
  },
  bank_east: {
    rock: 'sand',
    points: [
      [706, -40.2, -74, 4.6, 6.2],
      [697, -39.4, -82, 3.8, 5],
      [704, -38.8, -92, 5.4, 7],
      [716, -38.6, -99, 3.8, 5.2],
      [730, -38.8, -95, 4.8, 6.4],
    ],
    shafts: [[703, -91, 2.4, -37]],
  },
  blown_east: {
    rock: 'sand',
    points: [
      [704, -45, 357, 7.4, 6.6],
      [713, -46.5, 366, 4, 6],
      [724, -46, 375, 4.4, 6.4],
      [733, -42, 381, 4.6, 8],
    ],
  },
} as const satisfies Readonly<Record<string, Link>>;
