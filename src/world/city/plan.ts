import type { Vec2, Vec3 } from '../../contracts';

/**
 * The survey of the city: one set of numbers for the ground, the stone that stands on it and
 * everything that lives there. Metres, with +X east and +Z south. No code depends on the shape of
 * the terrain beyond what is written here.
 */

/** Level of the main court, and of the roof court over the archive. */
export const COURT = 24;
export const ROOF = 34;

/** Edge of the main court, seen from above. */
export const courtEdge: readonly Vec2[] = [
  [176, 12],
  [262, 11],
  [262, 62],
  [252, 84],
  [252, 118],
  [268, 134],
  [296, 142],
  [300, 160],
  [176, 158],
];
export const roofEdge: readonly Vec2[] = [
  [214, 161],
  [318, 161],
  [320, 230],
  [300, 236],
  [222, 234],
  [212, 206],
];

/** The bridge. Its deck climbs a little towards the city. */
export const viaduct = {
  z: 24,
  from: 129,
  to: 178,
  half: 3.5,
  /** Top of the deck. */
  level: (x: number) => 22.1 + (Math.max(129, Math.min(178, x)) - 129) * (1.95 / 49),
} as const;

/** Half length and half depth of the blade, height over the court, turn, and how it leans. */
export type Fin = readonly [
  x: number,
  z: number,
  long: number,
  deep: number,
  high: number,
  yaw: number,
  lean: number,
];
// Staggered so that from the bridge every gap in one row is closed by the next.
export const fins: readonly Fin[] = [
  [189, 14.6, 4.6, 2.3, 47, 0.04, 0.4],
  [208, 14.2, 5, 2.5, 68, -0.03, 1.2],
  [229, 14.6, 4.4, 2.2, 55, 0.05, -0.6],
  [250, 15.4, 5.2, 2.6, 83, 0, 1.4],
  [191, 42, 5, 2.6, 58, 0.02, 0.8],
  [212, 45, 5.6, 2.9, 86, -0.04, 1.6],
  [233, 41, 4.8, 2.5, 66, 0.05, -0.8],
  [252, 47, 5.4, 2.8, 92, 0, 1.5],
  [201, 60, 4.2, 2.1, 42, 0.06, 0.6],
  [224, 63, 6.2, 3.2, 101, 0, 2],
  [244, 67, 4.6, 2.4, 61, -0.05, 0.7],
  [219, 86, 5, 2.6, 74, 0.04, -1],
  [239, 89, 6, 3.1, 107, 0.02, 1.8],
  [197, 104, 4.4, 2.3, 51, -0.03, 0.8],
  [222, 109, 5.6, 2.9, 90, 0.03, 1.4],
  [241, 113, 4.6, 2.4, 69, -0.04, 0.9],
  [190, 141, 5, 2.6, 63, 0.05, 1],
  [257, 139, 4.8, 2.5, 78, -0.02, -1.2],
  [287, 151, 4.4, 2.3, 57, 0.04, 0.9],
];
/** These stand on the roof court. */
export const roofFins: readonly Fin[] = [
  [224, 207, 4.6, 2.4, 59, 0.6, 1],
  [238, 226, 4.2, 2.2, 44, 0.5, 0.7],
  [313, 224, 5, 2.6, 71, -0.5, 1.3],
  [282, 231, 4, 2.1, 38, 0.1, 0.5],
];

/** Rooted straight through a drowned terrace, with their feet in the lagoon. */
export const drownedFins: readonly Fin[] = [
  [166, 190, 4.4, 2.3, 39, 0.3, 0.8],
  [190, 205, 5, 2.6, 52, 0.3, 1.2],
  [170, 224, 4.2, 2.2, 31, 0.3, 0.6],
  [208, 230, 4.6, 2.4, 44, 0.3, 1],
];

/** A way on foot: points along the middle of it, and half its width. */
export interface Way {
  readonly id: string;
  readonly half: number;
  readonly at: readonly Vec3[];
  /** Laid with treads. */
  readonly stepped?: boolean;
}
export const ways: readonly Way[] = [
  {
    id: 'crest',
    half: 2.3,
    stepped: true,
    at: [
      [249, 24, 104],
      [260, 32, 122],
      [282, 43, 131],
      [305, 54, 126],
      [314, 62, 110],
      [300, 68, 100],
    ],
  },
  {
    id: 'dome',
    half: 2.2,
    stepped: true,
    at: [
      [298, 68, 97],
      [316, 76, 94],
      [326, 84, 79],
    ],
  },
  {
    id: 'array',
    half: 2.1,
    stepped: true,
    at: [
      [328, 84, 58],
      // Level beside the terrace of the prism.
      [340.5, 92, 59.5],
      [343.6, 92, 59.5],
      [355, 99, 54],
      [350, 106, 42],
    ],
  },
  {
    id: 'bank_stair',
    half: 2.3,
    stepped: true,
    at: [
      [170.5, -1.6, 96],
      [170.5, 24, 44],
      [178, 24, 40],
    ],
  },
  {
    id: 'far_stair',
    half: 2.1,
    stepped: true,
    at: [
      [135.5, -1.6, 78],
      [134.6, 10, 54],
      [133.6, 22, 31],
    ],
  },
  {
    id: 'wet_stair',
    half: 2.6,
    stepped: true,
    at: [
      [182, -2.2, 188],
      [182, 10, 163],
      [182, 24, 134],
    ],
  },
  {
    id: 'roof_stair',
    half: 3.4,
    stepped: true,
    at: [
      [203, 24, 154],
      [206, 30, 165],
      [219, 34, 174],
    ],
  },
  {
    id: 'lee_road',
    half: 3,
    at: [
      [312, 34, 172],
      [328, 30, 158],
      [346, 30, 155],
      [362, 26, 168],
      [350, 22, 181],
      [330, 22, 183],
      [323, 17.5, 196],
      [336, 13, 206],
      [356, 13, 208],
      [364, 7, 222],
      [350, 1.5, 232],
      [346, -3, 242],
    ],
  },
];

/** The channel under the court. Open water as far as the quay, and dry stone after it. */
export const undercroft: Way = {
  id: 'undercroft',
  half: 5.4,
  at: [
    [160, -8, 102],
    [186, -8, 112],
    [207, -7, 128],
    [220, -4, 139],
  ],
};
/** Stone posts on both sides of the channel, from its bed to the roof: where, and which way in is. */
export function channelPosts(): { readonly at: Vec3; readonly turn: number }[] {
  const posts: { at: Vec3; turn: number }[] = [];
  undercroft.at.forEach((b, i) => {
    const a = undercroft.at[i - 1];
    if (!a) return;
    const run = Math.hypot(b[0] - a[0], b[2] - a[2]);
    for (let d = 3; d < run; d += 7) {
      const t = d / run;
      const [u, v] = [(b[0] - a[0]) / run, (b[2] - a[2]) / run];
      for (const s of [-1, 1]) {
        const x = a[0] + u * d - s * 5.6 * v;
        const z = a[2] + v * d + s * 5.6 * u;
        // The way down to the cistern leaves here.
        if (Math.hypot(x - 201.7, z - 131) < 4) continue;
        // Out here the bed is far below.
        if (x < 162) continue;
        posts.push({
          at: [x, a[1] + (b[1] - a[1]) * t, z],
          turn: Math.atan2(s * v, -s * u),
        });
      }
    }
  });
  return posts;
}
/** Underside of the court there, and of the quay. */
export const VAULT = 9.4;
export const quay = { at: [232, 1.2, 148] as Vec3, half: 9.6 } as const;
/** From the edge of the quay down to the bed of the channel. */
export const quayStair: Way = {
  id: 'quay_stair',
  half: 2.6,
  at: [
    [217, -4.8, 136.4],
    [225, 1.2, 143.3],
  ],
};
/** The well that drops from the court to the quay. */
export const well = { at: [232, 148] as Vec2, half: 3.7 } as const;
/** A dry passage from the quay up to the back of the archive. */
export const backWay: Way = {
  id: 'back_way',
  half: 2.6,
  at: [
    [232, 1.2, 157],
    [232, 8.4, 180],
    [250, 14, 186],
    [256, 14, 186],
  ],
};
/** A drowned cistern off the channel: the deepest water in the city. */
export const cistern = { at: [198, -24, 142] as Vec3, half: 8 } as const;
export const cisternWay: Way = {
  id: 'cistern_way',
  half: 3.4,
  at: [
    [205, -7, 127],
    [200, -13, 134],
    [198, -22, 142],
  ],
};

export const archive = {
  floor: 14,
  min: [252, 166] as Vec2,
  max: [308, 222] as Vec2,
  /** Underside of its roof. */
  ceiling: 28.6,
  /** Door in the north wall, reached by an open cutting. */
  way: {
    id: 'cutting',
    half: 4.6,
    at: [
      [273, 24, 146],
      [273, 14, 168],
      [273, 14, 174],
    ],
  } as Way,
  /** The inner room, in the south-west corner. Its door is on the east side. */
  vault: { min: [252, 207] as Vec2, max: [265, 222] as Vec2, door: 214.5 },
} as const;

/** The stair in the cutting, from wall to wall. */
export const archiveStair: Way = {
  id: 'archive_stair',
  half: 4.92,
  at: [
    [273, 24, 146],
    [273, 14, 164.6],
    [273, 14, 166.2],
  ],
};

/** Flat places cut into the crest, from the lowest up. */
export const crest = {
  gallery: { at: [284, 68, 98] as Vec3, r: 9.5 },
  dome: { at: [318, 84, 66] as Vec3, r: 14.5 },
  prism: { at: [342, 92, 64] as Vec3, r: 4.2 },
  array: { at: [348, 106, 38] as Vec3, r: 8.6 },
} as const;

/** The rail up the west face of the crest: foot and head of it, middle of the platform. */
export const incline = {
  foot: [257, 24.12, 95] as Vec3,
  head: [276.4, 68.12, 95] as Vec3,
  half: 2.2,
} as const;

/** Columns of warm air: how wide, from what height to what height, and how fast they rise. */
export const updrafts: readonly {
  readonly at: Vec2;
  readonly radius: number;
  readonly from: number;
  readonly to: number;
  readonly rise: number;
}[] = [
  { at: well.at, radius: 4.4, from: 1, to: 62, rise: 6.4 },
  { at: [263, 58], radius: 9.5, from: 22, to: 92, rise: 5.6 },
  { at: [152, 40], radius: 8, from: 0, to: 40, rise: 5.2 },
  { at: [327, 122], radius: 9, from: 30, to: 74, rise: 5.2 },
];

/** The sunken court with the pools. */
export const poolCourt = { min: [184, 68] as Vec2, max: [210, 94] as Vec2, floor: 22.9 } as const;
export const pools: readonly { readonly at: Vec2; readonly half: Vec2 }[] = [
  { at: [190, 74.5], half: [3.6, 2.6] },
  { at: [203.5, 74.5], half: [3.6, 2.6] },
  { at: [190, 87.5], half: [3.6, 2.6] },
  { at: [203.5, 87.5], half: [3.6, 2.6] },
  { at: [196.8, 81], half: [2.2, 2.2] },
];

/** Broad fields below the archive, sheltered from the wind off the crest. */
export const leeFields: readonly { readonly level: number; readonly edge: readonly Vec2[] }[] = [
  {
    level: 30,
    edge: [
      [318, 146],
      [366, 143],
      [368, 164],
      [318, 168],
    ],
  },
  {
    level: 22,
    edge: [
      [318, 160],
      [369, 160],
      [370, 191],
      [318, 192],
    ],
  },
  {
    level: 13,
    edge: [
      [318, 185],
      [370, 185],
      [371, 214],
      [314, 216],
    ],
  },
  {
    level: 3,
    edge: [
      [306, 208],
      [371, 208],
      [370, 227],
      [310, 229],
    ],
  },
];

/** Ground that the stone of the city already stands on, for anybody who wants to build there. */
export function builtOver(): { readonly at: Vec2; readonly radius: number }[] {
  const taken: { at: Vec2; radius: number }[] = [];
  for (const edge of [courtEdge, roofEdge])
    for (let x = 180; x < 322; x += 12)
      for (let z = 14; z < 236; z += 12)
        if (inside(edge, x, z)) taken.push({ at: [x, z], radius: 9 });
  for (let x = viaduct.from - 6; x <= viaduct.to; x += 7)
    taken.push({ at: [x, viaduct.z], radius: 6.5 });
  for (const { at, half } of ways)
    at.forEach(([bx, , bz], i) => {
      const [ax, , az] = at[i - 1] ?? [bx, 0, bz];
      const parts = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 5));
      for (let n = 1; n <= parts; n++) {
        const t = n / parts;
        taken.push({ at: [ax + (bx - ax) * t, az + (bz - az) * t], radius: half + 2 });
      }
    });
  for (const { at, r } of Object.values(crest)) taken.push({ at: [at[0], at[2]], radius: r + 1 });
  for (const [x, z, long] of drownedFins) taken.push({ at: [x, z], radius: long + 1.5 });
  return taken;
}

function inside(edge: readonly Vec2[], x: number, z: number): boolean {
  let odd = false;
  edge.forEach(([ax, az], i) => {
    const [bx, bz] = edge[(i + 1) % edge.length] ?? [ax, az];
    if (az > z !== bz > z && x < ax + ((z - az) / (bz - az)) * (bx - ax)) odd = !odd;
  });
  return odd;
}

/** The middle of the pools, and how far and from where on everything there can be heard to ring. */
export const rung = { at: [196.8, 81], west: 128, far: 190 } as const;
