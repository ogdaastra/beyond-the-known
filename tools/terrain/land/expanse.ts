import { vault } from '../../../src/world/expanse/plan';
import { noise, roll } from '../noise';
import {
  blob,
  bore,
  causeway,
  mesa,
  passage,
  road,
  shaft,
  type P2,
  type Piece,
  type Step,
} from '../shapes';
import { fallen, finShape, stack } from './parts';

/**
 * The deep water. The ledges on the way down are open ground and are written in `far.ts`. These are
 * the ways into its walls, what stands on the ledges, and the reefs along the edge.
 */
export function pieces(height: (x: number, z: number) => number): Piece[] {
  const list: Piece[] = [];
  const cave = (points: readonly Step[], wild = 1.3) => list.push(passage(points, { wild }));

  // ---- Mountains in the deep beside the old works. Two of them nearly reach the light. ----
  for (const [x, z, r, top] of [
    [-66, -340, 15, -108],
    [-10, -340, 19, 11],
    [66, -340, 16, -58],
    [-196, -372, 18, -40],
    [-348, -392, 15, -96],
    [196, -512, 17, -72],
    [-520, -384, 15, -66],
    [-632, -40, 14, -58],
    [-584, 176, 13, -44],
  ] as const)
    list.push(stack([x, z], r, { top, foot: -328, steep: 0.03, soft: [[top - 12, 3, 3]] }));

  // ---- The room at the foot of the southern wall. ----
  const [vx, vy, vz] = vault.at;
  cave([
    [vx + 6, vy, vz - 44, 14, 15],
    [vx + 3, vy, vz - 24, 11, 13],
    [vx, vy, vz, 13, 12],
  ]);
  list.push(blob([vx, vy + 4, vz], [vault.long, vault.high, vault.wide], { floor: vy, wild: 1.8 }));

  // ---- Under the western cliffs: a stair of caves from the shallows to the first ledges. ----
  cave([
    [-446, -14, 4, 4, 7],
    [-462, -22, 0, 4, 7],
    [-478, -34, -12, 5, 8],
    [-474, -46, -30, 6, 9],
    [-490, -58, -42, 5, 8],
    [-512, -74, -40, 7, 10],
    [-534, -81, -38, 9, 13],
  ]);
  list.push(
    shaft([-446, 4], { floor: -14, top: 0, low: 5, high: 8, wild: 1.2 }),
    blob([-474, -42, -28], [15, 9, 11], { floor: -47, wild: 1.6 }),
    // The roof of that one is above the water it holds, so somebody can breathe there.
    blob([-466, -29, -34], [7, 6, 6], { floor: -37, wild: 0.7 }),
    bore(
      [
        [-534, -84, -52, 5],
        [-546, -112, -58, 4],
        [-552, -146, -54, 5],
        [-562, -160, -60, 6],
      ],
      { wild: 1.4 },
    ),
  );
  // In the gorge below the south-western corner.
  cave([
    [-470, -78, 288, 7, 10],
    [-452, -70, 276, 4, 7],
    [-440, -56, 262, 4, 8],
    [-430, -38, 252, 4, 7],
    [-420, -20, 246, 6, 9],
  ]);

  // ---- The drowned mountain: a ring of reef on its top, and a hole down through it. ----
  for (let i = 0; i < 11; i++) {
    const a = i * 0.571 + 0.3 * roll(i, 71);
    const far = 30 + 7 * roll(i, 72);
    list.push(
      mesa(
        finShape([
          -104 + far * Math.cos(a),
          -574 + far * Math.sin(a),
          7 + 5 * roll(i, 73),
          2.6 + roll(i, 74),
          0,
          -a,
        ]),
        {
          top: (x, z) => -24 + 12 * roll(i, 75) + 1.6 * noise(x / 7, 3, z / 7),
          foot: -52,
          soft: [[-33, 2.6, 1.4]],
          wander: 0.5,
          steep: 0.1,
          paint: 'rock',
        },
      ),
    );
  }
  list.push(
    shaft([-104, -574], { floor: -92, top: -20, low: 8, high: 11, wild: 1.6 }),
    blob([-100, -88, -566], [19, 9, 15], { floor: -95, wild: 1.8 }),
  );
  cave([
    [-92, -94, -556, 6, 8],
    [-74, -104, -536, 5, 8],
    [-60, -122, -522, 5, 8],
    [-48, -140, -506, 8, 12],
    [-40, -150, -488, 11, 15],
  ]);
  cave([
    [-116, -94, -580, 5, 7],
    [-138, -98, -590, 4, 7],
    [-164, -104, -594, 7, 11],
    [-184, -112, -598, 10, 14],
  ]);

  // ---- Holes and arches on the ledges, round the whole length of it. ----
  for (const [x, z, turn, size] of [
    [-226, -292, 0.2, 1],
    [-318, -306, 0.5, 1.2],
    [88, -290, -0.3, 1],
    [-500, 100, 1.4, 1.1],
    [-516, -214, 1.1, 1],
    [-396, -482, 0.7, 1.2],
    [214, -396, 0.9, 0.9],
    [186, 456, 0.6, 0.8],
    [372, 640, 1.2, 1],
  ] as const) {
    const y = height(x, z);
    const long = 17 * size,
      half = 5 * size,
      top = y + 24 * size;
    const c = Math.cos(turn),
      s = Math.sin(turn);
    list.push(
      mesa(finShape([x, z, long, half, top, turn]), {
        top: (a, b) => top + 2 * noise(a / 9, x, b / 9),
        foot: y - 10,
        soft: [[y + 15 * size, 3, 1.6]],
        wander: 0.8,
        steep: 0.08,
        k: 2,
        paint: 'rock',
      }),
      passage(
        [
          [x - 13 * c, y + 1, z + 13 * s, 6 * size, 13 * size],
          [x, y + 1, z, 4.6 * size, 11 * size],
          [x + 13 * c, y + 1, z - 13 * s, 6 * size, 13 * size],
        ],
        { wild: 1.1 },
      ),
    );
  }
  cave([
    [176, -82, -414, 8, 11],
    [196, -80, -398, 5, 8],
    [222, -70, -384, 4, 7],
    [246, -52, -376, 5, 8],
    [262, -34, -366, 6, 10],
  ]);
  // From the southern deep in under the broken coast, and up into the cleft.
  cave([
    [196, -80, 548, 9, 12],
    [176, -78, 556, 6, 9],
    [152, -66, 560, 5, 8],
    [136, -52, 546, 5, 8],
    [128, -41, 526, 6, 9],
  ]);
  list.push(blob([160, -66, 562], [15, 8, 11], { floor: -73, wild: 1.6 }));

  // The first green point lies across the mouth of an old sea cave, so the cave comes out beside it.
  cave([
    [-364, -8, 13, 3.6, 8],
    [-370, -8.4, 3, 3.6, 8],
    [-372, -10, -10, 4.4, 9],
    [-374, -13, -22, 6, 12],
  ]);

  // Behind the ledge there the sea comes in, and there are steps out of it.
  list.push(
    passage(
      [
        [-347, -0.8, 39, 1.8, 3],
        [-350, -1, 27, 1.8, 3],
        [-350, -1.2, 16, 1.8, 3],
      ],
      { wild: 0.4 },
    ),
    ...road(
      [
        [-350, -1.4, 15, 2],
        [-349.6, 0.8, 20, 1.7],
        [-349.6, 3.4, 26, 1.6],
      ],
      { lean: 0.2, fill: 0.3, wild: 0.4, top: 12 },
    ),
  );

  // ---- Reefs on the shelf, where the bottom comes up to the light. ----
  const reef = (x: number, z: number, count: number, spread: number, seed: number) => {
    for (let i = 0; i < count; i++) {
      const a = i * 2.4 + roll(i, seed),
        far = spread * Math.sqrt((i + 0.4) / count);
      const px = x + far * Math.cos(a),
        pz = z + far * Math.sin(a);
      const y = height(px, pz);
      if (y > -5) continue;
      const top = Math.min(-2.6, y + 5 + 9 * roll(i, seed, 1));
      const edge: P2[] = finShape([
        px,
        pz,
        6 + 9 * roll(i, seed, 2),
        2.4 + 2.2 * roll(i, seed, 3),
        top,
        a * 0.7,
      ]);
      list.push(
        mesa(edge, {
          top: (u, v) => top + 1.7 * noise(u / 6, seed, v / 6),
          foot: y - 6,
          soft: [[y + 2.4, 2.2, 1.7]],
          wander: 0.7,
          steep: 0.12,
          paint: 'rock',
        }),
      );
    }
  };
  reef(-432, -236, 13, 58, 201);
  reef(-404, 196, 12, 50, 202);
  reef(600, 40, 17, 86, 203);
  reef(560, 180, 13, 62, 204);
  reef(250, -300, 12, 54, 205);
  reef(440, -130, 12, 60, 206);
  reef(352, 416, 10, 40, 207);
  reef(-330, 610, 9, 46, 208);
  reef(660, -130, 9, 50, 209);
  // Two of the reefs in the east carry a leaning bridge.
  list.push(
    causeway(
      [
        [578, -9, 34, 2.6],
        [596, -6.4, 44, 2],
        [614, -8.4, 58, 2.8],
      ],
      { lean: -0.25, foot: -15, wild: 0.9, k: 2 },
    ),
  );

  const chips = (
    line: readonly P2[],
    count: number,
    size: readonly [number, number],
    seed: number,
    spread = 12,
  ) => list.push(...fallen(height, line, count, size, seed, spread));
  chips(
    [
      [-420, -330],
      [-240, -290],
      [-120, -290],
      [60, -290],
      [150, -350],
    ],
    34,
    [1.2, 5],
    81,
  );
  chips(
    [
      [-180, -376],
      [-60, -372],
      [60, -390],
      [120, -470],
    ],
    20,
    [1.6, 6],
    82,
  );
  chips(
    [
      [-560, -300],
      [-550, -150],
      [-520, 0],
      [-540, 140],
      [-520, 250],
    ],
    26,
    [1.2, 5],
    83,
  );
  chips(
    [
      [180, 450],
      [240, 580],
      [360, 560],
      [370, 680],
    ],
    16,
    [1.2, 4.4],
    84,
  );
  return list;
}
