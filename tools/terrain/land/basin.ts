import { clamp, noise, rough, smooth } from '../noise';
import type { Line } from '../ground';
import {
  blob,
  bore,
  boulder,
  causeway,
  chamber,
  cutting,
  mesa,
  passage,
  pavement,
  road,
  scree,
  shaft,
  type P2,
  type Piece,
  type Step,
} from '../shapes';
import type { Cover } from '../world';
import * as plan from '../../../src/world/basin/plan';
import { climber } from './climbs';
import { fallen as blocks, finShape, stack, tor, type Fin } from './parts';

type Fallen = Parameters<typeof blocks> extends [unknown, ...infer Rest] ? Rest : never;

/**
 * The first region. Hard dark rock lies over softer pale rock all through it, so water and weather
 * have worked in underneath: that is where the caves, the overhangs and the fallen blocks are.
 *
 * Going round it: the landing lies between a sandy bay and a terrace, with a gorge to the west of
 * it and a high ridge to the east. South of the terrace are a flat-topped hill and a wide meadow
 * with a tarn. The tarn drains into a hole and runs under a limestone pavement to a drowned pit and
 * the sea. Further west the land opens out into ash flats, breaks up into tall fins, and ends in
 * sea cliffs.
 */

/** Open ground, as [x, z, level]. */
export const lines: readonly Line[] = [
  // The shore, from west to east.
  [
    [-384, -52, -12],
    [-330, -72, -10],
    [-290, -78, -10],
    [-240, -100, -11],
    [-170, -112, -12],
    [-110, -100, -12],
  ],
  [
    [-84, -20, -4],
    [-74, 8, 0],
    [-60, 30, 0],
    [-42, 43, 0],
    [-14, 47, 0],
    [9, 38, 0],
    [22, 18, 0],
    [27, -8, 0],
    [40, -34, 0],
    [56, -62, 0],
    [78, -88, 0],
    [104, -100, -2],
    [140, -104, -6],
  ],
  // The floor of the bay, and the channel that leads out of it.
  [
    [-30, 26, -2.5],
    [-34, 6, -5.5],
    [-36, -20, -9.5],
    [-34, -50, -12.5],
    [-30, -80, -14],
    [-30, -110, -15],
    [-30, -128, -15.5],
  ],
  [
    [0, -20, -6],
    [6, -60, -9],
    [30, -100, -11],
    [40, -128, -12],
  ],
  [
    [-66, -20, -8],
    [-70, -60, -11],
    [-84, -100, -14],
  ],
  // Beach, then the dunes of the long strand.
  [
    [-60, 48, 2],
    [-30, 56, 2.6],
    [0, 55, 2.8],
    [24, 40, 2.4],
    [40, 6, 2.4],
    [56, -24, 2.6],
    [76, -58, 2.2],
    [92, -78, 1.8],
  ],
  [
    [34, 50, 5],
    [54, 22, 5.5],
    [66, -10, 4.6],
    [80, -44, 4],
  ],
  [
    [78, 34, 9],
    [80, 6, 7],
    [90, -30, 6],
  ],
  // The landing.
  [
    [-6, 74, 7.6],
    [6, 72, 8],
    [30, 70, 8],
    [52, 76, 8.4],
    [66, 84, 9.4],
  ],
  [
    [2, 88, 8],
    [30, 90, 8],
    [50, 96, 8.6],
  ],
  // River: under the hill, across the terrace, through the gorge and over the beach.
  [
    [6, 244, 17],
    [-14, 236, 16],
    [-40, 222, 14.6],
    [-58, 200, 13],
    [-60, 170, 10],
    [-57, 140, 7.4],
    [-54, 110, 4.4],
    [-50, 86, 2.6],
    [-46, 62, 1.1],
    [-42, 46, 0.1],
  ],
  // Behind the terrace cliffs the ground comes up level with their tops.
  [
    [24, 214, 17.6],
    [60, 216, 18.6],
    [84, 220, 21],
  ],
  [
    [-86, 226, 16.8],
    [-130, 236, 16.4],
    [-190, 236, 17],
    [-236, 226, 18],
  ],
  // The meadow and the tarn in the middle of it.
  [
    [-150, 318, 12.4],
    [-162, 300, 12],
    [-146, 288, 12.6],
  ],
  [
    [-150, 262, 14.6],
    [-104, 276, 15.4],
    [-92, 316, 16],
    [-130, 344, 16.4],
    [-184, 344, 16.8],
    [-206, 312, 16.2],
    [-196, 274, 15.4],
    [-150, 262, 14.6],
  ],
  [
    [-60, 268, 17.4],
    [-58, 310, 19],
    [-70, 350, 21],
  ],
  // The ash flats, higher and higher to the south.
  [
    [-250, 214, 17],
    [-250, 260, 18],
    [-252, 306, 20],
  ],
  [
    [-300, 214, 15],
    [-304, 250, 18],
    [-308, 284, 22],
  ],
  [
    [-340, 214, 14],
    [-344, 260, 19],
    [-346, 310, 27],
  ],
  // Under the fins.
  [
    [-272, 80, 13],
    [-300, 130, 12],
    [-324, 180, 13],
  ],
  [
    [-262, 200, 16.4],
    [-262, 140, 14.6],
    [-262, 78, 12],
  ],
  // Saddle between the pavement and the headland, and the slot that runs down west of it.
  [
    [-96, 36, 3],
    [-120, 26, 6.6],
    [-150, 22, 8.4],
    [-186, 20, 7],
    [-216, 14, 4.4],
    [-234, -6, 1],
    [-240, -30, -3],
  ],
  [
    [-90, 64, 4],
    [-150, 44, 9],
    [-205, 44, 8],
    [-246, 44, 8.6],
  ],
  // West of the land there is only sea.
  [
    [-364, -40, -14],
    [-368, 40, -13],
    [-368, 130, -13],
    [-366, 220, -12],
    [-368, 300, -11],
    [-370, 384, -10],
  ],
  [
    [-352, 214, 8],
    [-354, 270, 11],
    [-356, 330, 15],
  ],
  // Under the ridge and the hills in the south.
  [
    [118, -70, 4],
    [112, 0, 8],
    [112, 80, 10],
    [112, 160, 18],
    [110, 260, 22],
    [110, 384, 24],
  ],
  // The strait between the ridge and the city.
  [
    [156, -128, -9],
    [152, -60, -11],
    [152, 0, -12],
    [153, 90, -12],
    [157, 180, -12],
    [156, 256, -13],
    [158, 330, -13],
    [160, 448, -14],
  ],
  [
    [-340, 372, 28],
    [-260, 372, 26],
    [-150, 372, 22],
    [-60, 376, 24],
    [40, 380, 26],
  ],
  [
    [-340, 440, 34],
    [-100, 440, 34],
    [110, 440, 34],
  ],
];

/** Small shapes on the open ground: dunes, ripples of ash, hummocks and hollows. */
export function detail(x: number, z: number, y: number): number {
  let more = 0.5 * rough(x / 26, 2, z / 26) * smooth(Math.abs(y), 0.4, 3);
  more += 0.16 * rough(x / 7, 3, z / 7);
  // The landing itself is level.
  const pad = 1 - smooth(Math.hypot((x - 18) / 1.25, z - 80), 9, 20);
  // Dunes lie across the wind on the strand, with a long side and a steep one.
  const strand =
    smooth(x, 28, 44) * (1 - smooth(x, 78, 92)) * (1 - smooth(z, 34, 52)) * smooth(y, 1.2, 3);
  if (strand > 0) {
    const run = (0.86 * x - 0.51 * z + 5 * noise(x / 31, 4, z / 31)) / 19;
    const part = run - Math.floor(run);
    more += strand * 2.1 * (part < 0.7 ? part / 0.7 : (1 - part) / 0.3) - strand * 0.8;
  }
  const flats =
    smooth(-x, 236, 262) * smooth(z, 206, 226) * (1 - smooth(z, 350, 372)) * smooth(y, 6, 10);
  if (flats > 0) {
    const run = (0.42 * x + 0.91 * z + 9 * noise(x / 47, 5, z / 47)) / 34;
    const part = run - Math.floor(run);
    more += flats * (3.2 * (part < 0.74 ? smooth(part, 0, 0.74) : 1 - smooth(part, 0.74, 1)) - 1.3);
  }
  // The meadow is hummocky where it is not wet.
  const meadow =
    smooth(-x, 60, 90) *
    (1 - smooth(-x, 214, 236)) *
    smooth(z, 240, 256) *
    (1 - smooth(z, 340, 360));
  more += meadow * 0.5 * smooth(y, 13.4, 15) * noise(x / 6, 7, z / 6);
  // Sea bed: long bars of sand.
  if (y < -1) more += 0.7 * noise(x / 17, 6, z / 34) * smooth(-y, 1, 5);
  // A little under eight, so that nothing set down at eight begins in the ground.
  return more * (1 - pad) + (7.98 - y) * pad;
}

const karst: readonly P2[] = [
  [-262, 80],
  [-244, 60],
  [-222, 52],
  [-196, 46],
  [-176, 60],
  [-150, 52],
  [-128, 60],
  [-112, 56],
  [-92, 72],
  [-82, 92],
  [-64, 104],
  [-58, 132],
  [-59, 168],
  [-62, 206],
  [-80, 226],
  [-104, 230],
  [-150, 246],
  [-204, 232],
  [-240, 236],
  [-262, 212],
  [-250, 180],
  [-258, 140],
  [-250, 108],
];
const terrace: readonly P2[] = [
  [-56, 128],
  [-46, 110],
  [-26, 104],
  [-6, 110],
  [14, 103],
  [40, 110],
  [58, 102],
  [80, 112],
  [100, 150],
  [94, 214],
  [40, 226],
  [2, 228],
  [-34, 226],
  [-54, 204],
  [-57, 166],
];
const ridge: readonly P2[] = [
  [90, -74],
  [112, -94],
  [134, -92],
  [137, -40],
  [135, 20],
  [134, 60],
  [137, 104],
  [146, 134],
  [147, 200],
  [140, 236],
  [142, 300],
  [146, 420],
  [100, 420],
  [88, 350],
  [100, 306],
  [88, 262],
  [80, 214],
  [92, 176],
  [84, 150],
  [84, 122],
  [94, 104],
  [82, 82],
  [88, 56],
  [102, 38],
  [99, 8],
  [86, -22],
  [98, -50],
];
const hill: readonly P2[] = [
  [-34, 276],
  [-8, 254],
  [16, 250],
  [30, 258],
  [52, 250],
  [74, 266],
  [88, 300],
  [76, 322],
  [68, 350],
  [28, 362],
  [4, 346],
  [-20, 346],
  [-40, 306],
];
const shoulder: readonly P2[] = [
  [-46, 282],
  [-36, 262],
  [44, 246],
  [100, 250],
  [110, 330],
  [92, 380],
  [20, 384],
  [-30, 366],
  [-50, 330],
];
const headland: readonly P2[] = [
  [-232, -66],
  [-206, -92],
  [-180, -86],
  [-166, -100],
  [-142, -94],
  [-135, -76],
  [-119, -75],
  [-112, -80],
  [-102, -72],
  [-92, -44],
  [-101, -18],
  [-122, -4],
  [-146, -14],
  [-172, 2],
  [-198, -6],
  [-216, -18],
  [-238, -38],
];
const westCliffs: readonly P2[] = [
  [-352, 60],
  [-358, 24],
  [-347, -14],
  [-328, -48],
  [-300, -58],
  [-270, -52],
  [-250, -30],
  [-256, 2],
  [-248, 26],
  [-258, 44],
  [-280, 56],
  [-304, 74],
  [-330, 70],
];
const southHills: readonly P2[] = [
  [-404, 426],
  [-420, 378],
  [-356, 372],
  [-330, 384],
  [-280, 376],
  [-236, 362],
  [-196, 370],
  [-150, 360],
  [-104, 366],
  [-66, 358],
  [-20, 376],
  [40, 372],
  [96, 366],
  [140, 372],
  // The far side runs out among the red rock, further in some places than in others.
  [146, 404],
  [112, 430],
  [70, 406],
  [26, 436],
  [-26, 412],
  [-76, 448],
  [-128, 414],
  [-186, 444],
  [-232, 410],
  [-284, 432],
  [-342, 408],
];
const seaCliffs: readonly P2[] = [
  [-356, 66],
  [-340, 62],
  [-342, 110],
  [-338, 160],
  [-342, 206],
  [-346, 260],
  [-344, 320],
  [-344, 400],
  [-364, 400],
  [-360, 330],
  [-363, 270],
  [-358, 210],
  [-362, 150],
  [-357, 100],
];
const garden: readonly P2[] = [
  [-342, 300],
  [-316, 288],
  [-284, 292],
  [-264, 312],
  [-262, 344],
  [-276, 372],
  [-340, 380],
  [-350, 340],
];

/** Tall fins with corridors between them: [x, z, half length, half width, level, turn]. */
const fins: readonly Fin[] = [
  [-276, 104, 24, 3.6, 24, 0.24],
  [-283, 150, 22, 4.2, 27, 0.16],
  [-290, 98, 26, 3.4, 27, 0.3],
  [-297, 146, 20, 3.4, 30, 0.2],
  [-303, 188, 17, 4, 25, 0.1],
  [-304, 104, 24, 4.4, 30, 0.26],
  [-311, 156, 24, 3.6, 28, 0.2],
  [-319, 106, 23, 3.4, 26, 0.3],
  [-325, 150, 21, 4.2, 31, 0.14],
  [-322, 190, 16, 3.4, 24, 0.22],
  [-333, 112, 18, 3.4, 28, 0.2],
];
/** Where nothing may lie in the way, as [x, z, metres]: mouths of caves, buildings and running water. */
const doorsteps: readonly (readonly [number, number, number])[] = [
  [18, 84, 24],
  [-300, 132, 5],
  [104, -90, 8],
  [142, 284, 14],
];
/** The edges of all the high ground, for what colours the land beside them. */
export const walls: readonly (readonly P2[])[] = [
  ...[karst, terrace, ridge, hill, shoulder, headland, westCliffs, seaCliffs, garden, southHills],
];
/** Heaps of rock on the open tops: [x, z, size, level of the ground, height]. */
const tors: readonly (readonly [number, number, number, number, number])[] = [
  // On the terrace, over the gorge and behind the landing.
  [32, 176, 6.5, 17.6, 5],
  [64, 198, 5, 19.6, 4],
  [-26, 146, 5.5, 17.2, 3.6],
  // On the pavement.
  [-122, 198, 7.5, 18.6, 5],
  [-84, 134, 4.6, 18, 3.4],
  [-230, 112, 6, 17.4, 4.6],
  // On the headland and the west cliffs.
  [-212, -54, 5, 20.8, 4],
  [-116, -46, 5.6, 20.6, 4.6],
  [-332, -6, 6, 23.6, 5],
  [-272, 12, 6.4, 21.6, 3.8],
  // Along the ridge.
  [112, -34, 5.6, 32, 6],
  [120, 62, 6, 39.6, 6.4],
  [122, 182, 6.6, 41.6, 5],
  // On the hill.
  [-12, 302, 7, 49.6, 4],
  [56, 298, 5.4, 49.8, 4.6],
  // In the meadow and on the flats, where there is no other shelter.
  [-108, 302, 5.6, 15.2, 4.4],
  [-186, 332, 4.8, 16.4, 3.4],
  [-262, 264, 7, 18, 6],
  [-318, 246, 4.6, 17.4, 4],
];
/** Fresh water, from where it comes out of the rock to where it goes, as x and z. */
export const brooks: Readonly<Record<string, readonly P2[]>> = {
  river: [
    [5.7, 265.5],
    [6.1, 263],
    [6.7, 259.6],
    [5.3, 256],
    [5.6, 252.6],
    [5.2, 248.5],
    [1, 243.6],
    [-14, 236],
    [-40, 222],
    [-56, 202],
    [-61, 180],
    [-58, 158],
    [-60, 138],
    [-55, 114],
    [-51, 90],
    [-46, 64],
    [-42, 46],
  ],
  fall: [
    [-158, 383],
    [-157, 374],
    [-157, 364],
    [-157, 354],
    [-160, 347],
    [-159, 338],
    [-156, 326],
  ],
  drain: [
    [-149, 278],
    [-150, 264],
    [-150, 250],
    [-150, 238],
    [-148, 226],
    [-150, 214],
    [-151, 210],
    [-160, 196],
    [-172, 182],
    [-176, 168],
    [-180, 154],
    [-186, 138],
    [-196, 120],
    [-202, 102],
    [-201, 88],
    [-201, 80],
  ],
};
const river: readonly Step[] = [
  [6, 16.4, 246, 3],
  [-14, 15.4, 236, 2.4],
  [-40, 14, 222, 2.6],
  [-56, 12.4, 202, 3],
  [-61, 9.6, 180, 3.4],
  [-58, 8, 158, 4],
  [-60, 6.4, 138, 3.2],
  [-55, 4, 114, 4.4],
  [-51, 2.2, 90, 5],
  [-46, 0.8, 64, 4],
  [-42, -0.6, 44, 5],
];

export function pieces(height: (x: number, z: number) => number): Piece[] {
  const list: Piece[] = [];
  const climb = climber(height, list);
  const fallen = (...[line, count, size, seed, spread]: Fallen) => {
    list.push(...blocks(height, line, count, size, seed, spread));
  };

  // The big blocks of land.
  list.push(
    mesa(karst, {
      top: (x, z) =>
        17.2 +
        1.8 * smooth(z, 60, 200) -
        1.4 * smooth(-x, 220, 262) +
        0.9 * noise(x / 19, 11, z / 19) +
        0.35 * noise(x / 6, 12, z / 6),
      foot: 0,
      soft: [
        [8.5, 3.4, 3.4],
        [2, 2, 1.6],
      ],
      wander: 1.3,
      paint: 'rock',
    }),
    mesa(terrace, {
      top: (x, z) => 16.8 + 1.4 * smooth(z, 120, 214) + 2.4 * smooth(x, 50, 90),
      foot: 0,
      soft: [[9.8, 2.6, 3.2]],
      wander: 1.2,
    }),
    mesa(ridge, {
      top: (x, z) =>
        30 +
        12 * smooth(z, -40, 90) +
        5 * noise(x / 26, 1, z / 26) -
        15 * smooth(z, 204, 236) +
        10 * smooth(z, 250, 330),
      foot: -14,
      root: -40,
      soft: [
        [9, 3.2, 2.8],
        [25, 2.6, 2.6],
      ],
      wander: 1.5,
      paint: 'rock',
    }),
    mesa(shoulder, {
      top: (x, z) => 29 + 2.4 * noise(x / 30, 4, z / 30) + 4 * smooth(x, 60, 100),
      foot: 10,
      soft: [[21, 2.6, 2.6]],
      wander: 1.4,
    }),
    mesa(hill, {
      // Level where the stone stands.
      top: (x, z) =>
        49.5 +
        1.2 *
          noise(x / 22, 6, z / 22) *
          smooth(Math.hypot(x - plan.summit[0], z - plan.summit[2]), 3, 12),
      foot: 20,
      soft: [
        [33.5, 3, 3.6],
        [43, 1.6, 1.8],
      ],
      wander: 1.2,
      steep: 0.16,
    }),
    mesa(headland, {
      top: (x, z) => 19 + 2.6 * smooth(-z, 20, 80) + 1.6 * noise(x / 30, 2, z / 30),
      foot: -14,
      root: -40,
      soft: [
        [1.2, 2.4, 3.6],
        [10, 2.4, 2.4],
      ],
      wander: 1.5,
      // Under water at the eastern end, where a swimmer has it right in front.
      broken: (x, y) => 1.8 * smooth(x, -142, -134) * smooth(y, -13, -9) * (1 - smooth(y, -1, 1.5)),
      paint: 'rock',
    }),
    mesa(westCliffs, {
      top: (x, z) =>
        22 + 3 * smooth(-x, 280, 350) + 1.8 * noise(x / 26, 3, z / 26) - 5 * smooth(z, 36, 66),
      foot: -14,
      root: -40,
      soft: [
        [1.4, 2.6, 4],
        [12, 2.6, 2.6],
      ],
      wander: 1.6,
    }),
    mesa(seaCliffs, {
      top: (x, z) => 18 + 3 * noise(x / 20, 8, z / 34) + 9 * smooth(z, 220, 330),
      foot: -14,
      root: -40,
      soft: [
        [1.2, 2.4, 3.2],
        [10, 2.4, 2.2],
      ],
      wander: 1.6,
      paint: 'rock',
    }),
    mesa(garden, {
      top: (x, z) => 36 + 3 * noise(x / 18, 9, z / 18),
      foot: 8,
      soft: [[25, 2.8, 2.6]],
      wander: 1.6,
      paint: 'rock',
    }),
    mesa(southHills, {
      top: (x, z) => 50 + 9 * noise(x / 34, 5, z / 34) + 14 * smooth(z, 376, 404),
      foot: 8,
      soft: [
        [27, 3, 3],
        [40, 2.6, 2.6],
      ],
      wander: 1.8,
      paint: 'rock',
    }),
    ...fins.map((fin) =>
      mesa(finShape(fin), {
        top: (x, z) => fin[4] + 2 * noise(x / 9, fin[0], z / 9),
        foot: 4,
        soft: [[15.5, 2.6, 1.3]],
        wander: 0.6,
        steep: 0.04,
        k: 1.2,
        paint: 'rock',
      }),
    ),
  );

  // What has come off the walls. Whoever stands in front of a door or a cave has it clear.
  const bare = (x: number, z: number) => {
    let near = Infinity;
    for (const [px, pz, r] of doorsteps) near = Math.min(near, Math.hypot(x - px, z - pz) - r);
    // The far side of the hills in the south is another country.
    return Math.max(1 - smooth(near, 0, 5), smooth(z, 378, 390));
  };
  for (const [edge, high, wander] of [
    [karst, 3.2, 1.3],
    [terrace, 2.8, 1.2],
    [ridge, 7.5, 1.5],
    [shoulder, 5, 1.4],
    [headland, 5, 1.5],
    [westCliffs, 5.5, 1.6],
    [seaCliffs, 4, 1.6],
    [garden, 6, 1.6],
    [southHills, 9, 1.8],
  ] as const)
    list.push(scree(edge, height, { high, wander, clear: bare }));

  for (const [x, z, r, base, high] of tors) list.push(...tor([x, z], { r, base, high }));

  // Scree and fallen blocks at the feet of the cliffs.
  fallen(
    [
      [-30, 100],
      [-6, 99],
      [30, 98],
      [58, 98],
    ],
    16,
    [0.7, 2.6],
    11,
    3,
  );
  fallen(
    [
      [-236, 52],
      [-200, 42],
      [-150, 42],
      [-110, 54],
      [-84, 80],
    ],
    26,
    [0.8, 3],
    12,
    4,
  );
  fallen(
    [
      [84, 116],
      [80, 84],
      [86, 52],
      [90, 0],
      [84, -24],
    ],
    18,
    [0.8, 3.2],
    13,
    4,
  );
  fallen(
    [
      [-54, 268],
      [-56, 300],
      [-58, 340],
    ],
    14,
    [0.8, 2.8],
    14,
    4,
  );
  fallen(
    [
      [-232, -80],
      [-170, -106],
      [-120, -98],
      [-92, -60],
    ],
    22,
    [1.2, 4.2],
    15,
    6,
  );
  fallen(
    [
      [-366, 60],
      [-366, 10],
      [-350, -40],
      [-300, -66],
      [-256, -50],
    ],
    26,
    [1.2, 4.6],
    16,
    6,
  );
  fallen(
    [
      [-268, 100],
      [-280, 130],
      [-298, 120],
      [-312, 130],
      [-316, 172],
    ],
    14,
    [0.6, 1.5],
    17,
    3,
  );
  fallen(
    [
      [-96, 350],
      [-150, 352],
      [-200, 358],
      [-240, 350],
    ],
    18,
    [0.8, 3],
    18,
    4,
  );

  // ---- The gorge. It is narrower at the top than at the water. ----
  list.push(
    cutting(
      river.slice(0, 9).map(([x, y, z, half]): Step => [x, y - 0.5, z, half]),
      { lean: 0.02, belly: 2.6, wild: 0.9, top: 26 },
    ),
    // Out of the gorge it spreads over the beach, and wanders between banks of its own gravel.
    ...climb(
      [
        [-55, 3.5, 112, 3.2],
        [-51, 1.7, 90, 3.4],
        [-46, 0.3, 64, 3.6],
        [-43, -0.5, 50, 4.2],
      ],
      { lean: 1.6, wild: 0.3, loose: 1.2, stones: 0.7 },
    ),
    // The bridge that the river left when it broke through underneath.
    causeway(
      [
        [-74, 17.4, 175, 3],
        [-60, 16.8, 171, 1.7],
        [-46, 17.2, 168, 3],
      ],
      { lean: -0.25, foot: 13.4, wild: 0.5, k: 2 },
    ),
  );
  fallen(
    [
      [-58, 186],
      [-60, 150],
      [-56, 118],
      [-50, 96],
    ],
    16,
    [0.6, 2.1],
    21,
    4,
  );
  // A side stream's slot, dry now, that turns out to lead somewhere.
  list.push(
    cutting(
      [
        [-60, 7.8, 152, 1.6],
        [-70, 8, 157, 0.95],
        [-78, 8.2, 154, 0.8],
        [-88, 8.3, 161, 0.9],
        [-97, 8.4, 168, 1.8],
      ],
      { lean: -0.012, belly: 1, wild: 0.6, top: 26, paint: 'gravel' },
    ),
  );

  // ---- Behind the landing: a dry overhang, and a crawl out of the back of it. ----
  list.push(
    blob([14, 9.4, 108], [17, 3.6, 8.5], { floor: 8.4, wild: 0.6, paint: 'soil' }),
    passage(
      [
        [6, 8.6, 113, 1.3, 2.2],
        [0, 9.2, 122, 1.3, 2.4],
        [-6, 10, 132, 1.3, 2.4],
        [0, 11, 143, 1.6, 2.8],
      ],
      { wild: 0.35 },
    ),
    blob([4, 13, 150], [9, 4.6, 7.5], { floor: 11.2, wild: 0.8 }),
    // Down to the river on one side, and up into the light on the other.
    passage(
      [
        [-2, 11.2, 152, 1.5, 2.6],
        [-18, 10.4, 156, 1.4, 2.5],
        [-34, 9.6, 153, 1.7, 2.8],
        [-50, 8.8, 151, 2.4, 3.4],
      ],
      { wild: 0.5 },
    ),
    ...climb(
      [
        [9, 11.4, 153, 1.6],
        [18, 13.6, 160, 1.6],
        [24, 16.4, 170, 2],
        [27, 17.8, 178, 2.4],
      ],
      { lean: 0.3 },
    ),
    // The open way up, in a gully where a block has slipped.
    ...climb(
      [
        [44, 8.6, 100, 2.2],
        [51, 11, 110, 1.9],
        [49, 14, 122, 1.8],
        [42, 17.2, 134, 2.4],
      ],
      { lean: 0.28 },
    ),
  );

  // ---- The ridge: a road over it, and a windy tunnel through it. ----
  list.push(
    ...climb(
      [
        [58, 8.8, 74, 2.6],
        [76, 11.6, 62, 2.4],
        [90, 15.4, 46, 2.3],
        [104, 19, 32, 2.6],
        [116, 21.4, 25, 3.4],
        [129, 22.1, 24, 3.8],
        [135, 22.1, 24, 3.8],
      ],
      { lean: 0.22, wild: 0.7 },
    ),
    // Scree against the wall behind the stair, so that nothing falls in between.
    causeway(
      [
        [128, 22, 30, 4],
        [127.4, 17.6, 41, 4.6],
        [127.4, 11.4, 53, 4.6],
        [129.4, 5.6, 64, 3.4],
        [131.4, 1, 73, 3],
      ],
      { lean: 0.3, wild: 0.7, k: 1.4, paint: 'gravel' },
    ),
    // Down to the strait on the far side. The old stair lies on this, tread by tread.
    ...road(
      [
        [133.4, 22.1, 27, 2.6],
        [133.6, 22, 31, 2.4],
        [134.6, 10, 54, 2.4],
        [135.5, -1.6, 78, 2.6],
        [138, -2.4, 84, 3],
      ],
      { lean: 0.08, fill: 0.25, wild: 0.2 },
    ),
    // A high shelf with a cave behind it, for whoever climbs.
    ...climb(
      [
        [80, 20, 206, 2],
        [87, 24.4, 190, 1.7],
        [86, 28.4, 172, 1.8],
        [84, 30.6, 156, 2.4],
        [85, 30.6, 151, 2.4],
      ],
      { lean: 0.1, run: 0.35 },
    ),
    ...climb(
      [
        [85, 30.6, 151, 2.2],
        [97, 30.6, 150, 2.6],
      ],
      { top: 34, lean: 0, run: 0.3 },
    ),
    blob([94, 32, 150], [8, 3.4, 6], { floor: 30.6, wild: 0.6, paint: 'soil' }),
    ...climb(
      [
        [85, 30.6, 151, 2.2],
        [86, 30.6, 146, 1.7],
        [90, 34.6, 128, 1.6],
        [98, 39.4, 114, 1.8],
        [108, 42.4, 110, 3],
      ],
      { lean: 0.1, run: 0.35 },
    ),
    // What slid off the edge of it lies in the pit below, and is the way out of there.
    ...climb(
      [
        [90.6, 22.4, 160, 1.2],
        [89.8, 24.6, 166, 1.2],
        [87.4, 27.4, 172, 1.3],
      ],
      { lean: 0.1, run: 0.5, wild: 0.4 },
    ),
    // North from the top of the road, to the end of the ridge over the strand.
    ...climb(
      [
        [109, 20.4, 28, 2],
        [111, 22.4, 18, 1.8],
        [106, 26.6, 4, 1.7],
        [108, 30, -10, 1.8],
        [113, 32.6, -20, 2.6],
      ],
      { lean: 0.12, wild: 0.7 },
    ),
    // A long slot between the ridge and the shoulder of the hill, out of every wind. The only way
    // out at the far end is up.
    cutting(
      [
        [90, 21.4, 244, 2.6],
        [95, 22, 262, 2.2],
        [101, 22.6, 280, 1.7],
        [105, 23.4, 303, 2.6],
        [101, 24, 328, 1.6],
        [101, 24.4, 350, 2],
        [96, 25, 366, 3.4],
      ],
      { lean: 0.04, belly: 1.6, wild: 1, top: 60, paint: 'soil' },
    ),
    blob([30, 29, 378], [8, 4, 4.6], { floor: 26.6, wild: 0.7 }),
    ...climb(
      [
        [96, 25, 366, 2],
        [87, 28.4, 361, 1.6],
        [78, 32.4, 352, 2.2],
      ],
      { lean: 0.2 },
    ),
    // The tunnel comes after the roads, which would fill it.
    passage(
      [
        [74, 9.6, 96, 2.8, 3.8],
        [90, 8.8, 104, 2.2, 3.6],
        [106, 6.8, 100, 1.7, 3],
        [120, 4.2, 92, 2.4, 3.8],
        [139, 1.8, 84, 3, 4.4],
      ],
      { wild: 0.8 },
    ),
  );

  // ---- The hill: a ledge round the outside, and a stream inside. ----
  list.push(
    ...climb(
      [
        [-62, 18.6, 292, 2.4],
        [-52, 23, 306, 1.9],
        [-46, 28.6, 326, 2.2],
        [-34, 33.4, 344, 2],
        [-14, 38, 356, 1.9],
        [10, 42, 361, 1.9],
        [34, 46, 358, 2],
        [48, 49.6, 344, 2.6],
      ],
      { heaped: 1, lean: 0.12, run: 0.4 },
    ),
    blob([8, 20.6, 256], [9, 5.4, 9], { floor: 17.6, wild: 0.9 }),
    passage(
      [
        [12, 17.8, 262, 1.9, 3],
        [24, 21, 272, 1.5, 2.8],
        [38, 25.4, 283, 1.6, 2.8],
        [34, 29.8, 297, 1.9, 3.4],
        [20, 33.6, 304, 1.8, 3.2],
        [10, 37.6, 314, 1.5, 2.8],
        [18, 42, 325, 1.6, 3],
      ],
      { wild: 0.55 },
    ),
    // Halfway, a window over the terrace.
    passage(
      [
        [36, 29.8, 292, 1.5, 2.6],
        [44, 30.6, 274, 1.7, 2.8],
        [42, 31, 248, 2.6, 3.2],
      ],
      { wild: 0.5 },
    ),
    ...climb(
      [
        [18, 42.2, 325, 1.7],
        [19, 46, 333, 1.8],
        [17, 49.4, 342, 2.4],
      ],
      { lean: 0.3 },
    ),
    bore(
      [
        [16, 30.6, 268, 1.2],
        [10, 30, 256, 1.3],
        [6, 29.4, 246, 1.5],
      ],
      { wild: 0.3 },
    ),
    shaft([4, 245], { floor: 14.6, top: 31, low: 7.4, high: 5, wild: 0.6 }),
    // Where the river comes out from under the cliff, and the bed it has worn to the edge of the pool.
    bore(
      [
        [6.1, 17.5, 262.6, 0.85],
        [5.6, 17.6, 267, 0.7],
      ],
      { wild: 0.25, k: 0.4 },
    ),
    cutting(
      [
        [6.1, 17.05, 263, 0.75],
        [6.7, 16.98, 259.6, 0.6],
        [5.3, 16.9, 256, 0.7],
        [5.6, 16.78, 252.6, 0.8],
        [5.5, 16.7, 249.5, 0.8],
      ],
      { lean: 0.9, wild: 0.3, k: 0.5, top: 18.4, paint: 'gravel' },
    ),
  );

  // ---- The fall that fills the tarn, and the dry room behind it. ----
  list.push(
    cutting(
      [
        [-158, 51, 386, 1.5],
        [-157, 50.2, 374, 1.4],
        [-157, 49.4, 364, 1.5],
        [-157, 49, 356, 1.7],
      ],
      { lean: 0.3, paint: 'gravel' },
    ),
    blob([-157, 19.6, 357], [6.2, 2.4, 5], { floor: 18.2, wild: 0.6, paint: 'gravel' }),
    blob([-157, 23.6, 370], [7.4, 4.4, 5.2], { floor: 20.9, wild: 0.8 }),
    passage(
      [
        [-168, 20, 357, 1.4, 2.8],
        [-165, 20.6, 364, 1.4, 2.8],
        [-160, 20.9, 369, 1.8, 3],
        [-152, 20.9, 369, 1.7, 3],
        [-147, 20.7, 363, 1.3, 2.7],
        [-145, 20.2, 356, 1.6, 3],
      ],
      { wild: 0.5 },
    ),
    // Most of the front wall has gone, so that the room looks out through the water.
    blob([-157, 23, 364], [3.6, 2.6, 3.4], { floor: 21, wild: 0.4 }),
    cutting(
      [
        [-157, 19.2, 354, 1.6],
        [-160, 17.6, 347, 1.3],
        [-159, 15.6, 338, 1.4],
        [-156, 13.5, 327, 1.8],
      ],
      { lean: 0.6, wild: 0.5, paint: 'gravel' },
    ),
  );
  fallen(
    [
      [-172, 354],
      [-142, 353],
    ],
    7,
    [0.7, 2.2],
    77,
    3,
  );

  // ---- Under the pavement: the way the tarn drains. ----
  list.push(
    // The sill that holds it at its level.
    ...road(
      [
        [-149, 13.7, 281, 1.5],
        [-150, 13.9, 270, 1.6],
        [-150, 13.7, 262, 1.8],
      ],
      { lean: 0.7, wild: 0.12, paint: 'gravel' },
    ),
    ...climb(
      [
        [-150, 13.7, 262, 1.8],
        [-150, 13, 250, 2.6],
        [-150, 11.4, 238, 2.6],
        [-148, 8.4, 226, 2.6],
        [-150, 5.6, 214, 3],
      ],
      { lean: 0.45, paint: 'gravel' },
    ),
    shaft([-150, 213], { floor: 5, top: 26, low: 6, high: 8, wild: 1 }),
    passage(
      [
        [-151, 5, 210, 2.8, 5],
        [-160, 4.2, 196, 2.4, 4.4],
        [-172, 3.6, 182, 2.8, 5],
        [-176, 3.2, 168, 3.4, 5.4],
      ],
      { paint: 'gravel' },
    ),
    blob([-177, 7, 152], [22, 11.5, 17], { floor: 3, wild: 1.3, turn: 0.4 }),
    shaft([-170, 148], { floor: 10, top: 26, low: 5.4, high: 6.4, wild: 0.9 }),
    boulder([-169, 4.4, 149], 4.4, 501, 0.6),
    boulder([-174, 3.6, 143], 2.6, 502),
    boulder([-164, 3.6, 155], 2.2, 503),
    // The drowned pit. Its lip can be walked down on the east side.
    shaft([-202, 72], { floor: -8, top: 26, low: 13, high: 16, wild: 1.2 }),
    ...climb(
      [
        [-174, 17.6, 74, 2.4],
        [-184, 13.4, 86, 1.8],
        [-196, 9, 92, 1.8],
        [-212, 5, 88, 1.8],
        [-219, 1.4, 76, 2.4],
      ],
      { lean: 0.05, run: 0.25 },
    ),
    // The stream comes out under that ramp, which would fill its way if it came first.
    passage(
      [
        [-186, 3, 138, 2.6, 4.6],
        [-196, 2.2, 120, 2, 3.6],
        [-202, 1.5, 102, 2.6, 4.6],
        [-201, 1, 92, 2.8, 4.8],
        [-201, 0.9, 86, 3.2, 4.8],
      ],
      { paint: 'gravel' },
    ),
    bore(
      [
        [-206, -3.6, 60, 3.4],
        [-220, -4.6, 42, 2.8],
        [-234, -4.4, 22, 2.6],
        [-240, -3.2, -2, 3.4],
      ],
      { wild: 0.7 },
    ),
    // A dry gallery above the stream, out to a pit full of ferns.
    ...climb(
      [
        [-172, 4, 162, 1.7],
        [-162, 6.8, 164, 1.6],
        [-153, 9.4, 158, 1.8],
      ],
      { top: 13 },
    ),
    passage(
      [
        [-155, 9.4, 158, 1.8, 3.2],
        [-142, 10, 150, 1.4, 2.6],
        [-130, 9.8, 156, 1.6, 3],
        [-116, 9, 166, 2.2, 3.6],
        [-106, 8.6, 170, 2.6, 4],
      ],
      { wild: 0.5 },
    ),
    blob([-136, 11, 143.4], [6.8, 3.4, 8], { floor: 9.9, wild: 0.5 }),
    shaft([-103, 170], { floor: 8.4, top: 26, low: 7.4, high: 9.4, wild: 1 }),
    ...climb(
      [
        [-98, 9.4, 164, 1.8],
        [-95, 12.6, 174, 1.6],
        [-100, 16, 183, 1.8],
        [-108, 18.2, 190, 2.2],
      ],
      { lean: 0.1, run: 0.5 },
    ),
    // Where the roof of something fell in long ago, the wind has left soil and seeds.
    ...(
      [
        [-222, 158, 9, 3],
        [-192, 180, 10, 3.4],
        [-206, 214, 8, 2.6],
        [-238, 188, 7, 2.4],
        [-176, 110, 8, 2.6],
        [-140, 104, 7, 2.2],
        [-126, 214, 7, 2.6],
        [-92, 200, 7, 2.4],
      ] as const
    ).map(([x, z, r, deep]) =>
      blob([x, 20.6, z], [r, deep + 2.6, 0.86 * r], {
        floor: 18.2 - deep,
        wild: 0.9,
        turn: x,
        paint: 'soil',
      }),
    ),
    pavement(
      [
        [-216, 172],
        [-184, 194],
        [-160, 184],
        [-138, 176],
        [-116, 188],
        [-112, 216],
        [-150, 228],
        [-206, 224],
      ],
      { top: 18.6, deep: 2.6, wide: 0.5, size: 11 },
    ),
    // Cracks in the pavement, cool and damp inside.
    pavement(
      [
        [-250, 90],
        [-224, 74],
        [-222, 130],
        [-200, 142],
        [-196, 200],
        [-240, 200],
      ],
      { top: 18, deep: 3.4, wide: 0.55, size: 10 },
    ),
    pavement(
      [
        [-150, 66],
        [-118, 80],
        [-92, 112],
        [-86, 146],
        [-120, 152],
        [-152, 128],
      ],
      { top: 18, deep: 2.6, wide: 0.5, size: 9 },
    ),
    passage(
      [
        [-233, 9.2, 63, 1.5, 2.8],
        [-229, 9, 57, 1.1, 2.3],
        [-226, 8.6, 50, 1.6, 2.8],
      ],
      { wild: 0.4 },
    ),
    // A squeeze from the beach side straight up through the edge of it.
    ...climb(
      [
        [-96, 5, 62, 1.8],
        [-104, 9, 74, 1.5],
        [-108, 13.4, 87, 1.4],
        [-106, 17.6, 101, 1.8],
      ],
      { lean: 0.06 },
    ),
  );

  // ---- The headland. ----
  list.push(
    ...climb(
      [
        [-150, 8.6, 18, 2.6],
        [-153, 9.6, 4, 2.2],
        [-150, 11, -12, 1.7],
        [-156, 11.8, -26, 1.9],
      ],
      { lean: 0.1, wild: 0.8 },
    ),
    shaft([-160, -40], { floor: 11.45, top: 30, low: 10, high: 10.5, wild: 1 }),
    // Up onto the top of it.
    ...climb(
      [
        [-190, 7.6, 14, 2.2],
        [-200, 11, 0, 1.8],
        [-196, 15, -16, 1.7],
        [-184, 19.6, -26, 2.2],
      ],
      { lean: 0.15 },
    ),
    // A cave at the waterline, and a tunnel from the quiet cove to it.
    blob([-216, 2, -58], [15, 6.5, 10], { floor: -2.4, wild: 1.2, turn: -0.4 }),
    passage(
      [
        [-244, -3.4, -66, 5, 7],
        [-226, -2.6, -60, 4, 6.4],
      ],
      { wild: 1 },
    ),
    ...climb(
      [
        [-206, 0.8, -50, 1.8],
        [-200, 2.6, -40, 1.7],
        [-204, 4.6, -26, 1.8],
      ],
      { top: 7.6 },
    ),
    passage(
      [
        [-203, 3.4, -36, 1.7, 3],
        [-206, 5, -20, 1.6, 2.8],
        [-212, 5.4, -2, 2.2, 3.2],
      ],
      { wild: 0.5 },
    ),
  );

  list.push(...works());

  // ---- Quiet cove, shut off from the beach by a wall with a hole in it. ----
  list.push(
    mesa(
      [
        [-104, 30],
        [-90, 40],
        [-82, 34],
        [-76, 14],
        [-78, -6],
        [-86, -4],
        [-88, 14],
        [-94, 24],
      ],
      { top: 11, foot: -10, root: -34, soft: [[1, 2, 1.6]], wander: 0.8, paint: 'rock' },
    ),
    passage(
      [
        [-68, 0.4, 24, 2, 3.4],
        [-82, 0.8, 22, 1.4, 2.8],
        [-96, 1.2, 14, 2.2, 3.6],
      ],
      { wild: 0.5, paint: 'sand' },
    ),
  );

  // ---- West cliffs: a hidden cove, a ledge along the face and caves behind it. ----
  list.push(
    shaft([-300, -30], { floor: -1.6, top: 40, low: 13, high: 15, wild: 1.4 }),
    blob([-303, 1.4, -21], [11, 2.6, 7], { add: true, wild: 0.4, k: 2, paint: 'sand' }),
    passage(
      [
        [-308, 2.2, -18, 1.8, 3],
        [-318, 5, -10, 1.5, 2.8],
        [-326, 8.6, -14, 1.7, 3],
        [-337, 11, -20, 2.2, 3.4],
      ],
      { wild: 0.6 },
    ),
    ...climb(
      [
        [-326, 20.4, 58, 2.4],
        [-342, 17.4, 52, 1.9],
        [-357, 14.4, 38, 1.8],
        [-361, 12.6, 14, 1.8],
        [-356, 11.8, -8, 1.9],
        [-349, 12, -21, 2.2],
        [-337, 11, -20, 2],
      ],
      { lean: 0.02, run: 0.08, loose: 0.7 },
    ),
    // From the land side there is one way up, where a corner of the cliff came down.
    ...climb(
      [
        [-272, 11.6, 82, 2.4],
        [-280, 13.6, 69, 1.9],
        [-277, 17.2, 55, 1.8],
        [-284, 20.8, 41, 2.4],
      ],
      { lean: 0.2, wild: 0.8 },
    ),
    ...climb(
      [
        [-292, 4.6, -16, 1.6],
        [-286, 8.4, -24, 1.5],
        [-287, 13, -36, 1.5],
        [-296, 17.6, -45, 1.6],
        [-306, 21, -46, 2],
      ],
      { lean: 0.02, run: 0.3 },
    ),
    // The way in from the sea comes after the roads, which would fill it.
    passage(
      [
        [-300, -5, -72, 5, 9],
        [-300, -3, -48, 4.4, 8],
        [-300, -1.8, -36, 5, 8],
      ],
      { wild: 1.2 },
    ),
    // The ledge stands clear of the cliff, with deep water behind it. The swell found a way under.
    passage(
      [
        [-368, -8, 13, 3.6, 8],
        [-358, -7.4, 12, 2.8, 6],
        [-348, -8, 10, 3.4, 7],
      ],
      { wild: 0.9 },
    ),
    passage(
      [
        [-370, -8, 44, 3.4, 7],
        [-358, -7, 41, 2.6, 6],
        [-349, -5, 36, 3, 6],
      ],
      { wild: 0.9 },
    ),
    // A crack that can just be squeezed along.
    cutting(
      [
        [-269, 5, 44, 1.7],
        [-263.6, 5.2, 39, 1.2],
        [-260, 5.2, 35.6, 1.1],
        [-257.4, 5.2, 32, 1.3],
      ],
      { lean: 0.03, wild: 0.4, top: 40 },
    ),
    // Two sea caves that meet, and a hole in the roof where they do.
    passage(
      [
        [-372, -4, 96, 5, 9],
        [-352, -2, 98, 4, 7],
        [-336, 0.6, 104, 3, 5],
      ],
      { wild: 1.1 },
    ),
    passage(
      [
        [-374, -4, 138, 4.4, 8],
        [-352, -1.6, 132, 3.4, 6],
        [-336, 0.6, 118, 3, 5],
      ],
      { wild: 1 },
    ),
    blob([-332, 3, 111], [8, 5, 8], { floor: 0.9, wild: 0.9, paint: 'sand' }),
    ...climb(
      [
        [-326, 1.2, 116, 1.6],
        [-318, 4.4, 122, 1.5],
        [-311, 8.4, 128, 1.5],
        [-306, 12.4, 134, 1.8],
      ],
      { top: 12, lean: 0 },
    ),
    passage(
      [
        [-326, 1.2, 116, 1.6, 3],
        [-318, 4.4, 122, 1.5, 3],
        [-311, 8.4, 128, 1.5, 3.4],
        [-306, 12, 134, 1.8, 4],
      ],
      { wild: 0.4 },
    ),
    // Up onto the sea cliffs, for the view along them.
    ...climb(
      [
        [-333, 12.4, 206, 2],
        [-343, 14.4, 198, 1.7],
        [-349, 17.6, 186, 2],
      ],
      { lean: 0.15, run: 0.4 },
    ),
    // And from there over the last corridor to the top of the tallest fin.
    causeway(
      [
        [-347, 17.8, 172, 2.4],
        [-337, 21, 166, 1.6],
        [-329, 26, 157, 1.6],
        [-325, 30.4, 147, 2.4],
      ],
      { lean: -0.2, foot: 17.6, wild: 0.6, k: 1.6 },
    ),
    cutting(
      [
        [-331, 25.2, 158.6, 1.3],
        [-328, 27.6, 155, 1.3],
        [-325, 30.7, 150.6, 1.6],
      ],
      { lean: 0.4, wild: 0.3 },
    ),
    // The gap in the sea cliffs where the flats run out over a drop.
    cutting(
      [
        [-330, 12.4, 214, 5],
        [-346, 9.6, 216, 4],
        [-368, 7, 214, 5],
      ],
      { lean: 0.3 },
    ),
  );

  // ---- The garden: a hollow that the ash never reaches. ----
  list.push(
    shaft([-308, 336], { floor: 13, top: 60, low: 21, high: 25, wild: 1.4 }),
    passage(
      [
        [-252, 19.6, 322, 2.2, 3.4],
        [-264, 17.6, 326, 1.3, 2.4],
        [-276, 15.4, 330, 1.2, 2.2],
        [-290, 13.4, 334, 2.4, 3.6],
      ],
      { wild: 0.4 },
    ),
    ...climb(
      [
        [-300, 14, 354, 1.8],
        [-318, 18.4, 357, 1.6],
        [-331, 23.6, 344, 1.6],
        [-333, 29, 326, 1.6],
        [-322, 34.6, 312, 1.8],
        [-312, 35.4, 300, 2.2],
      ],
      { lean: 0.02, run: 0.2 },
    ),
    ...climb(
      [
        [-312, 35.4, 300, 2],
        [-298, 31, 290, 1.7],
        [-282, 26, 284, 1.8],
        [-268, 21, 280, 2.2],
      ],
      { lean: 0.1, run: 0.3 },
    ),
  );

  // ---- The long strand, and the cave that breathes at the end of it. ----
  list.push(
    passage(
      [
        [104, -2.4, -100, 5, 8],
        [104, -1.4, -84, 4, 7],
        [106, -0.6, -70, 3.4, 6],
      ],
      { wild: 1.1 },
    ),
    blob([108, 3, -56], [12, 6.4, 13], { floor: 0.7, wild: 1.1 }),
    bore(
      [
        [112, 8, -56, 1.6],
        [115, 20, -58, 1],
        [114, 36, -60, 1.4],
      ],
      { wild: 0.3 },
    ),
    passage(
      [
        [100, 1.2, -48, 1.5, 2.6],
        [94, 3, -40, 1.1, 2.1],
        [86, 4.6, -35, 1.8, 2.8],
      ],
      { wild: 0.3 },
    ),
  );
  for (const [x, z, long, half, top, turn] of [
    [56, -4, 11, 2.6, 12, 0.7],
    [64, 6, 7, 2.2, 10, 0.75],
    [70, -44, 9, 2.8, 13, 0.6],
    [46, 26, 6, 2.2, 9.5, 0.9],
  ] as const)
    list.push(
      mesa(finShape([x, z, long, half, top, turn]), {
        top,
        foot: -4,
        soft: [[5.4, 1.8, 1]],
        wander: 0.6,
        k: 1.2,
        paint: 'rock',
      }),
    );

  // ---- Out in the bay: stacks, an arch and reefs. ----
  for (const [x, z, r, top] of [
    [-52, -34, 7, 9],
    [-12, -44, 6, 7],
    [8, -78, 8, 11],
    [-70, -88, 7, 8],
    [-250, -96, 8, 12],
    [-346, -72, 7, 14],
    [-376, 60, 5, 12],
  ] as const)
    list.push(stack([x, z], r, { top, foot: -18, root: -40 }));
  list.push(
    causeway(
      [
        [-54, 6.4, -34, 2.2],
        [-40, 6.8, -40, 1.6],
        [-26, 5, -46, 2.6],
      ],
      { lean: -0.2, foot: 2.6, wild: 0.6, k: 2 },
    ),
    mesa(
      [
        [-30, -52],
        [-20, -50],
        [-18, -42],
        [-28, -40],
      ],
      { top: 5.4, foot: -16, root: -34, soft: [[0.4, 2, 0.4]], wander: 0.6, paint: 'rock' },
    ),
  );
  // A hole in the bed of the bay, where something is.
  const [px, py, pz] = plan.drowned.dish;
  list.push(shaft([px, pz], { floor: py - 0.1, top: -5, low: 7, high: 9.6, wild: 0.7, k: 1.6 }));
  // The slope that its ledges lie on, filled under them and cut free over them.
  const { ledges, underLedges } = plan;
  const onLedges = (x: number, z: number) => {
    const [u, v] = [x - px, z - pz];
    const r = Math.hypot(u, v);
    const turn = Math.atan2(v, u);
    return { r, off: Math.max(ledges.from - turn, turn - ledges.to) * Math.max(r, 3) };
  };
  const box = [px - 2, py - 2, pz - 2, px + 18, py + 12, pz + 18] as const;
  list.push(
    {
      ...{ add: true, k: 0.6, box, paint: 'sand' },
      d(x, y, z) {
        const { r, off } = onLedges(x, z);
        const down = underLedges(r) - y;
        return Math.max(off - 0.5 - 0.5 * down, -down * 0.8, r - ledges.out - 0.6, py - 1.5 - y);
      },
    },
    {
      ...{ add: false, k: 0.6, box, paint: 'sand' },
      d(x, y, z) {
        const { r, off } = onLedges(x, z);
        const up = y - underLedges(r) - 0.12 * noise(x / 2.1, 5, z / 2.1);
        return Math.max(off - 0.35 - 0.5 * up, -up * 0.8, r - ledges.out - 0.2 - 0.6 * up);
      },
    },
    // Under the dish itself, which is made of stone.
    shaft([px, pz], { floor: py - 0.75, top: py + 1, low: 4.1, high: 4.3, wild: 0, k: 0.2 }),
  );
  fallen(
    [
      [-70, -20],
      [-62, -50],
      [4, -50],
      [30, -90],
    ],
    22,
    [0.9, 3.4],
    31,
    14,
  );
  // Clefts that nobody could climb out of have filled up.
  list.push(
    boulder([-254.6, 2.6, 17.6], 1.5, 1782),
    blob([-346.6, 11.4, 137], [3.4, 7, 6.4], { add: true, wild: 0.4 }),
    blob([93.4, 25, -28], [3.4, 5, 3.6], { add: true, wild: 0.4 }),
  );
  return list;
}

/** What somebody else has cut into the headland, long ago, and what the sea has done to it. */
function works(): Piece[] {
  const { court, vault, stairNorth, hall, loggia, stairEast, dock, basin, gateway, conduit } = plan;
  const [cx, , cz] = court.at;
  const flight = ({ from, to, half, high }: typeof stairNorth | typeof stairEast) =>
    [
      [from[0], from[1] - 0.4, from[2], half + 0.5, high + 0.8],
      [to[0], to[1] - 0.4, to[2], half + 0.5, high + 0.8],
    ] as const;
  return [
    // The well, the room round the foot of it, and the water below.
    blob([cx, vault.at[1] + 1, cz], [vault.r + 0.4, vault.high, vault.r + 0.4], {
      floor: vault.at[1],
      wild: 0.3,
    }),
    shaft([cx, cz], {
      floor: -9,
      top: court.at[1] + 0.4,
      low: court.well + 0.3,
      high: court.well + 0.3,
      wild: 0,
      k: 0.4,
    }),
    passage(
      [
        [cx, court.at[1] - 0.4, cz - 6, stairNorth.half + 0.5, stairNorth.high + 0.8],
        ...flight(stairNorth),
        [cx, hall.min[1] - 0.4, hall.max[2] - 2, stairNorth.half + 0.5, stairNorth.high + 0.8],
      ],
      { wild: 0, k: 0.3 },
    ),
    chamber(hall.min, hall.max),
    // Open to the air in front. Its floor stands out over the sea a little way.
    chamber(loggia.min, [loggia.max[0], loggia.max[1], loggia.max[2] + 0.4]),
    cutting(
      [
        [-160, loggia.min[1] - 0.3, loggia.min[2] - 1, 5.6],
        [-160, loggia.min[1] - 0.6, loggia.min[2] - 14, 9],
      ],
      { lean: 0.2, wild: 0.6 },
    ),
    passage(
      [
        [hall.max[0] - 1, hall.min[1] - 0.4, stairEast.from[2], 2.2, stairEast.high + 0.8],
        ...flight(stairEast),
        [stairEast.to[0], dock.min[1] - 0.4, stairEast.to[2] + 3, 2.2, 4],
        [dock.min[0] + 1, dock.min[1] - 0.4, stairEast.to[2] + 3, 2.2, 4],
      ],
      { wild: 0, k: 0.3 },
    ),
    chamber(dock.min, dock.max),
    chamber([basin.min[0], basin.bed, basin.max[1]], [basin.max[0], dock.min[1], basin.min[1]], {
      spare: 0.3,
    }),
    chamber(
      [gateway.from, gateway.bed, gateway.z[0] - 6],
      [gateway.to, gateway.top, gateway.z[1] + 1],
    ),
    passage(
      [
        [-126.5, gateway.bed - 0.6, -74, 6, 12],
        [-127, -12, -86, 8, 18],
        [-127, -18, -98, 11, 24],
        [-126, -21, -112, 13, 27],
      ],
      { wild: 1 },
    ),
    // What has washed out of the gateway lies in one long slope, from the sill down to the bed.
    causeway(
      [
        [-126.5, gateway.bed - 0.2, -67, 6],
        [-126.6, gateway.bed - 0.4, -77, 8.6],
        [-127, -10.8, -86, 8],
        [-127, -16.6, -98, 8],
        [-126, -20.6, -112, 8],
      ],
      { lean: 1.7, wild: 0.25, k: 3.5, paint: 'gravel' },
    ),
    // From the foot of the well to the dock, and a crawl out to the cave in the west.
    passage(
      [
        [cx + 4, vault.at[1], cz - 2, 1.3, 2.5],
        [-150, vault.at[1], -46, 1.2, 2.4],
        [dock.min[0] + 1, dock.min[1], -49.4, 1.5, 2.8],
      ],
      { wild: 0.25 },
    ),
    passage(
      [
        [cx - 4, vault.at[1], cz - 1, 1.2, 2.2],
        [-176, 1.2, -45, 0.95, 1.9],
        [-190, 1.5, -43, 0.9, 1.8],
        [-203, 1.7, -46, 1.5, 2.6],
      ],
      { wild: 0.45 },
    ),
    bore(
      [
        [cx, -6.8, cz, 2],
        [-150, -6.4, -47, 1.6],
        [basin.min[0] + 1, -5, -57, 1.9],
      ],
      { wild: 0.4 },
    ),
    bore(
      conduit.way.slice(0, 3).map(([x, y, z], i) => [x, y, z, conduit.half + 0.5 + i] as const),
      { wild: 0.2 },
    ),
    // The sea has worn away what stood loose in front of the buttress between the two. Rubble lies
    // along the foot of it.
    blob([-113.5, -9, -84.5], [7, 7, 4.6], { floor: -16, wild: 0.5, k: 1.6 }),
    blob([-101.8, -10, -77], [6.4, 6.5, 5], { floor: -16, wild: 0.5, k: 1.6 }),
    causeway(
      [
        [-118, -11, -80, 3],
        [-110, -11.6, -81, 3.6],
        [-104, -13.6, -78, 3],
      ],
      { lean: 1.4, wild: 0.6, k: 3 },
    ),
    // The sill under the mouth of the channel, and what has come down from it.
    causeway(
      [
        [-103, conduit.gate[1] - conduit.half - 1.7, -59.8, 3],
        [-98, -8.6, -59, 3.2],
        [-92, -12.4, -57, 4],
        [-85, -15.4, -54, 4],
      ],
      { lean: 1.2, wild: 0.5, k: 2.5 },
    ),
  ];
}

const everywhere = (x0: number, z0: number, x1: number, z1: number) =>
  [x0, -80, z0, x1, 90, z1] as const;
export const cover: readonly Cover[] = [
  // Ash on the flats, blown up against everything that stands in its way.
  {
    paint: 'ash',
    box: everywhere(-356, 196, -226, 372),
    at: (x, _y, z) =>
      smooth(-x, 234, 256) *
      smooth(z, 200, 222) *
      (1 - 0.5 * smooth(rough(x / 15, 4, z / 15), 0.2, 0.8)),
  },
  { paint: 'soil', box: everywhere(-340, 306, -278, 366), at: () => 1 },
  // The bed of the river, and the wash of it over the beach.
  {
    paint: 'gravel',
    box: everywhere(-72, 40, 12, 252),
    at(x, y, z) {
      let least = Infinity;
      river.forEach(([bx, , bz], i) => {
        const [ax, , az] = river[i - 1] ?? [bx, 0, bz];
        const dx = bx - ax,
          dz = bz - az;
        const t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1));
        least = Math.min(least, Math.hypot(x - ax - t * dx, z - az - t * dz));
      });
      return (1 - smooth(least + 1.4 * noise(x / 4, 2, z / 4), 3.4, 6.4)) * smooth(y, -1, 0.2);
    },
  },
  // Dried salt at the back of the strand.
  {
    paint: 'salt',
    box: everywhere(60, -40, 96, 40),
    at: (x, y, z) => smooth(noise(x / 13, 3, z / 13), 0.12, 0.4) * (1 - smooth(y, 4.6, 6.4)),
  },
  // Clay that dried hard across the floor of the breathing cave, down to its own small beach.
  {
    paint: 'mud',
    box: [94, -1, -78, 110, 5, -42],
    at: (x, _y, z) =>
      1 - smooth(Math.abs(x - 102 - 0.06 * (z + 51)) + 1.2 * noise(x / 3, 6, z / 3), 2.6, 4.2),
  },
  // Soil on the open terraces, thin enough for the rock to show through.
  {
    paint: 'soil',
    box: everywhere(-60, 100, 96, 236),
    at: (x, _y, z) => smooth(rough(x / 13, 2, z / 13), -0.5, 0.1),
  },
];
