import { burrowed, gapsAt, sharesAt, type Shallow } from '../../../src/world/shallows/plan';
import type { Kind } from '../../../src/world/terrain/tile-file';
import { clamp, mix, noise, roll, smooth } from '../noise';
import { boulder, mesa, type Piece } from '../shapes';
import { finShape, type Fin } from './parts';
import { cavern, pillar } from './rifts';
import { hex, lerp, type Rgb } from './sounding-paint';
import { beds, columns, hole, sandstone, way } from './sounding-rock';

/**
 * The sea near the shore. It used to be one shelf that hardly fell for a quarter of a kilometre. Now
 * it goes down soon after the beach, into places that each have a cause of their own: see
 * `src/world/shallows/plan.ts`. Between two of them there is either a slope or a cave that winds
 * through whatever keeps them apart.
 */

const { abs, floor, hypot, max, min } = Math;

type Knot = readonly [x: number, z: number, r: number];
/** Metres to a line of points, each with a width of its own. */
function along(line: readonly Knot[], x: number, z: number): number {
  let least = Infinity;
  for (let i = 1; i < line.length; i++) {
    const [ax, az, ar] = line[i - 1] ?? [0, 0, 0],
      [bx, bz, br] = line[i] ?? [0, 0, 0];
    const [dx, dz] = [bx - ax, bz - az];
    const t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz));
    least = min(least, hypot(x - ax - t * dx, z - az - t * dz) - mix(ar, br, t));
  }
  return least;
}
/** Level ground, step after step. `at` counts them, and `lip` is how far an edge stands up. */
function stepped(at: number, edge: number, lip = 0): number {
  const n = floor(at);
  const part = at - n;
  return (
    n +
    smooth(part, 1 - edge, 1) -
    lip * smooth(part, 0.7 - edge, 1 - edge) * (1 - smooth(part, 1 - edge, 1))
  );
}

/** The bed of the old river, from before the sea came in. */
const channel: readonly Knot[] = [
  [6, -18, 0],
  [20, -44, 1],
  [10, -68, 2],
  [30, -88, 3],
  [14, -112, 3],
  [40, -128, 1],
];

/** What the ground of each place would be if nothing were beside it. */
const floors: Record<Shallow, (x: number, z: number) => number> = {
  forest: (x, z) =>
    -24 +
    1.7 * noise(x / 43, 301, z / 43) -
    3.4 * (1 - smooth(along(channel, x + 5 * noise(x / 27, 302, z / 27), z), 1, 11)),
  garden(x, z) {
    // From the beach down to the hole, along steps with bays in them.
    const down = clamp((-z - 14) / 96);
    const at =
      1.4 + 4.6 * down + 0.55 * noise(x / 17, 303, z / 17) + 0.2 * noise(x / 6, 304, z / 6);
    return -4 - 3.4 * stepped(at, 0.46, 0.1);
  },
  narrows: (x, z) => -26 + 1.8 * noise(x / 37, 305, z / 37) + 0.5 * noise(x / 13, 305, z / 13),
  springs(x, z) {
    const slope = -36.5 + 0.1 * (z + 226) + 2 * noise(x / 33, 306, z / 33);
    // What the water leaves behind it builds low shelves round every vent.
    let more = 0;
    for (const [vx, vz, r] of vents) {
      const off = hypot(x - vx, z - vz) / r + 0.35 * noise(x / 7, vx, z / 7);
      if (off < 3.4) more = max(more, stepped(clamp((3.4 - off) * 1.1, 0, 3.4), 0.35));
    }
    return slope + 0.8 * more;
  },
  canopy: (x, z) => -25 + 3.1 * noise(x / 39, 307, z / 39) + 1.1 * noise(x / 16, 308, z / 16),
  tables(x, z) {
    const shape = noise(x / 36, 309, z / 36) + 0.32 * noise(x / 15, 310, z / 15);
    const top = -25.5 - 0.03 * max(0, -z - 210) + 0.8 * noise(x / 21, 311, z / 21);
    return mix(-35.5 + 1.6 * noise(x / 25, 312, z / 25), top, smooth(shape, -0.16, 0.12));
  },
  dunes(x, z) {
    // Across the current, with a long side and a steep one, and bent like all of them are.
    const run = (0.3 * x + 0.95 * z + 13 * noise(x / 58, 313, z / 58)) / 33;
    const part = run - floor(run);
    const crest = part < 0.74 ? (part / 0.74) ** 1.5 : 1 - smooth(part, 0.7, 1.02);
    return (
      mix(-22, -43, smooth(-z, 118, 256)) +
      (4.4 * crest - 2) * (0.8 + 0.4 * noise(x / 41, 314, z / 41))
    );
  },
  columns: (x, z) => -19.5 + 1.2 * noise(x / 29, 315, z / 29),
  basins(x, z) {
    // It came out of the ground beside the old quay and ran down from there.
    const far =
      hypot(x - 398, z - 112) + 9 * noise(x / 25, 316, z / 25) + 2 * noise(x / 11, 317, z / 11);
    return -15.5 - 4.2 * stepped(clamp((far - 16) / 21, 0, 4.3), 0.3, 0.24);
  },
  gullies(x, z) {
    // Water ran off here once: they join on the way down, and no two are as deep.
    const bent = 24 * noise(x / 62, 318, z / 62) + 9 * noise(x / 27, 325, z / 27);
    const across = (0.93 * x + 0.36 * z + bent) / 43;
    const n = floor(across);
    const part = abs(across - n - 0.5) * 2;
    const deep = -29 - 5 * roll(n, 326) + 1.6 * noise(x / 19, 319, z / 19);
    const top = -19 + 3 * noise(x / 37, 320, z / 37);
    return mix(deep, top, smooth(part, 0.18, 0.94));
  },
};
/** Half of the metres over which each of them begins. The strait has no room for more. */
const SOFT: Readonly<Partial<Record<Shallow, number>>> = {
  forest: 27,
  columns: 11,
  garden: 13,
  basins: 15,
};

/**
 * Where the ground stays as it was, because something stands on it or lies close under it: a line,
 * and metres from its edge to where the ground is free.
 */
const kept: readonly (readonly [line: readonly Knot[], out: number])[] = [
  // The spur in the bay with the arch at the end of it, and the pit beside that.
  [
    [
      [-40, -8, 5],
      [-31, -42, 7],
      [-34, -71, 11],
      [-48, -88, 16],
    ],
    15,
  ],
  // The old works, which stand in rows.
  [
    [
      [-22, -196, 42],
      [26, -196, 42],
    ],
    34,
  ],
  // The bank of sand past them, which can only be as steep as sand is.
  [
    [
      [92, -176, 20],
      [111, -220, 13],
    ],
    44,
  ],
  // Halls right under the bed, and the way down into them.
  [
    [
      [-338, -239, 24],
      [-325, -291, 21],
    ],
    20,
  ],
  // A room with a front in the first slope of the deep.
  [
    [
      [-66, -300, 13],
      [-64, -302, 13],
    ],
    15,
  ],
  // The old road to the east.
  [
    [
      [418, -11, 11],
      [560, -11, 11],
    ],
    26,
  ],
];

/** 0 where the ground has to stay as it was, and 1 where it is free. */
function free(x: number, z: number): number {
  let least = 1;
  for (const [line, out] of kept) {
    const off = along(line, x, z);
    if (off > out + 8) continue;
    const stray = 0.3 * out * noise(x / 23, 327, z / 23);
    least = min(least, smooth(off + min(max(0, off), 6) * (stray / 6), 0, out));
  }
  return least;
}

/** How much of the ground lies on the open shelf, which goes down sooner than it did. */
function shelving(x: number, z: number): number {
  // In front of both bays, and as far as the old works and the sand bank leave it alone.
  const north =
    smooth(x, -455, -400) * (1 - smooth(x, 40, 84)) * smooth(-z, -20, 20) * smooth(z, -330, -280);
  // Behind the city, where it was level for longer than anywhere else.
  const east =
    smooth(x, 384, 420) *
    (1 - smooth(x, 492, 545)) *
    smooth(z, -150, -110) *
    (1 - smooth(z, 226, 290));
  return max(north, east);
}

/**
 * The outer edge of the shelf in the north, which stood level right up to a drop. It begins to fall
 * a long way before that now.
 */
function brow(x: number, z: number): number {
  const wide = smooth(x, -345, -240) * (1 - smooth(x, 200, 330)) * smooth(z, -384, -326);
  if (wide <= 0 || z > -130) return Infinity;
  const isles = smooth(x, -124, -76) * (1 - smooth(x, 126, 168));
  const from = -mix(212, 246, isles) + 9 * noise(x / 61, 321, 0.5) + 5 * noise(x / 27, 324, z / 40);
  const past = from - z;
  // Fifty metres in a hundred, and then it leaves the rest to what the deep has of its own.
  const y = mix(-33, -27, isles) - 0.52 * past;
  const last = -66;
  const eased = y > last + 10 ? y : last + 10 * Math.exp((y - last - 10) / 10);
  return eased + (1 - wide) * 60;
}

/** The sea bed near the shore, where `y` is what it was. */
export function shoal(x: number, z: number, y: number): number {
  if (y > -2) return y;
  const places = gapsAt(x, z);
  const edge = brow(x, z);
  const sooner = shelving(x, z);
  if (!places.length && !sooner && edge > y + 6) return y;
  // Half as deep again, up to where it was deep enough.
  const base = y - 8.5 * sooner * smooth(-y, 3, 14) * (1 - smooth(-y, 23, 44));
  let [all, level] = [0, 0];
  for (const [id, gap] of places) {
    const soft = SOFT[id] ?? 20;
    const share = 1 - smooth(gap, -soft, soft);
    if (share <= 0) continue;
    all += share;
    level += share * floors[id](x, z);
  }
  // The beach goes on under the water for a little, as it always has.
  const wet = smooth(-y, 2.2, 9);
  let to = all > 0 ? mix(base, level / all, min(1, all) * wet) : base;
  if (edge < to + 6) {
    // Round where the two meet.
    const h = clamp(0.5 + (to - edge) / 12);
    to = mix(to, edge, h) - 6 * h * (1 - h) * 0.5;
  }
  return mix(y, to, free(x, z));
}

/** Where the hot water comes out: a chimney over each, as high as it has had time to grow. */
const vents: readonly (readonly [x: number, z: number, r: number, high: number])[] = [
  [-172, -236, 4.6, 11],
  [-181, -227, 3.2, 6.5],
  [-166, -227, 2.6, 5],
  [-132, -238, 4, 8.5],
  [-124, -229, 2.8, 5.5],
  [-205, -236, 3.6, 8],
  [-198, -245, 2.6, 5],
];
/** Crusts that grew one over the other round a throat, and lean a little. */
function chimney([x0, z0, r, high]: (typeof vents)[number], bed: number): Piece {
  const [turn, lean] = [6.28 * roll(x0, z0, 1), 0.1 + 0.12 * roll(x0, z0, 2)];
  const wide = 1.9 * r + 3;
  return {
    add: true,
    k: 2.6,
    paint: 'salt',
    box: [x0 - wide, bed - 6, z0 - wide, x0 + wide, bed + high + 3, z0 + wide],
    d(x, y, z) {
      const up = y - bed;
      const t = clamp(up / high);
      const off = hypot(x - x0 - lean * up * Math.cos(turn), z - z0 - lean * up * Math.sin(turn));
      const round = 1 + 0.16 * noise((x - x0) / 2.6 + x0, y / 9, (z - z0) / 2.6);
      const crust = 0.35 * noise(x0, y / 1.5, 0.5);
      const side = (off - (r * (1.35 - 1.02 * t ** 0.6) + crust) * round) * 0.75;
      const throat = 0.34 * r - off - 0.6 * max(0, high - 2.4 - up);
      return max(side, up - high - 0.5 * noise(x / 1.4, x0, z / 1.4), throat, -up - 6);
    },
  };
}

/** Beds of the cape that were left standing on edge, all along one line: see `Fin`. */
const blades: readonly Fin[] = [
  [-146, -124, 15, 4.6, -10, 1.02],
  [-160, -138, 18, 5, -8.5, 0.94],
  [-141, -150, 13, 4, -14, 1.1],
  [-172, -122, 14, 4.2, -13, 0.98],
  [-182, -178, 15, 4.6, -13, 0.9],
  [-206, -148, 17, 4.8, -9.5, 1.06],
  [-150, -176, 14, 4.2, -12, 1],
  [-214, -128, 13, 4.2, -15, 0.92],
];

/** Lava that came up into the strait: every column is a step, and they rise towards both shores. */
const strait: readonly Knot[] = [
  [152, -96, 6],
  [153, -44, 5],
  [154, 0, 4.5],
  [154, 40, 4.5],
  [156, 84, 5],
  [158, 130, 5],
  [158, 184, 6],
];
function causeway(height: (x: number, z: number) => number): Piece {
  const rows = columns((x, z, own) => {
    const off = along(strait, x, z);
    // Whole fields of them broke off at about the same level.
    const field = 5.2 * noise(x / 21, 322, z / 21);
    const top = height(x, z) - 1.4 + clamp(off * 0.5 + field + 2.6 * own - 1.2, -2, 9);
    return { top: min(top, -5), under: 400 };
  });
  return {
    add: true,
    k: 0.5,
    paint: 'rock',
    box: [122, -48, -120, 190, -3, 212],
    d(x, y, z) {
      const off = along(strait, x, z) - 13 - 4 * noise(x / 17, 323, z / 17);
      return max(rows(x, y, z), off, z - 206 + 8 * noise(x / 9, 5, 0.5), -112 - z);
    },
  };
}

export function reefs(height: (x: number, z: number) => number): Piece[] {
  const list: Piece[] = [];
  for (const fin of blades) {
    const [x, , , , top] = fin;
    list.push(
      mesa(finShape(fin), {
        top: (a, b) => top + 1.5 * noise(a / 8, x, b / 8),
        foot: -40,
        soft: [
          [-22, 3, 1.1],
          [-15, 2, 0.6],
        ],
        wander: 0.45,
        steep: 0.05,
        k: 2,
        paint: 'rock',
      }),
    );
  }
  for (const vent of vents) list.push(chimney(vent, height(vent[0], vent[1])));
  list.push(causeway(height));

  // What fell off the fins lies at the foot of them.
  for (const [i, [x, z, long]] of blades.entries())
    for (let n = 0; n < 3; n++) {
      const a = 6.28 * roll(i, n, 11);
      const [px, pz] = [x + (4 + 0.5 * long) * Math.cos(a), z + (4 + 0.5 * long) * Math.sin(a)];
      const size = 0.8 + 2.2 * roll(i, n, 12) ** 2;
      list.push(boulder([px, height(px, pz) + 0.2 * size, pz], size, 700 + 7 * i + n));
    }
  return list;
}

/** The caves from one place to the next. They come after everything that they go through. */
export function burrows(height: (x: number, z: number) => number): Piece[] {
  const list: Piece[] = [];
  const sky = (x: number, z: number, r: number, floor: number) =>
    list.push(
      hole([x, z], { from: floor, to: height(x, z) + 4, low: r, high: r * 1.7, k: 4, much: 0.3 }),
    );
  for (const { rock, points } of Object.values(burrowed)) {
    const grain = rock === 'sand' ? sandstone : beds;
    list.push(way(points, { grain, much: rock === 'sand' ? 0.8 : 0.6, k: 3 }));
  }

  // Through the spur in the middle of the bay, with a way down into it from the meadow.
  const heart: readonly (readonly [number, number, number, number, number])[] = [
    [-37, -49, 10, -26.5, -17.5],
    [-27, -42, 7, -25.5, -18],
  ];
  list.push(cavern(heart, { own: sandstone, seed: 601, k: 3, wander: 0.5 }));
  sky(-25, -17, 3.2, -17);

  sky(-345, -129, 2.6, -39);
  list.push(
    cavern([[-139, -55, 10, -26.5, -16]], { own: beds, much: 0.7, seed: 616, k: 3, wander: 0.5 }),
  );

  // Under the root of the bank, from the forest to the dunes.
  list.push(cavern([[94, -144, 11, -28, -15.5]], { own: sandstone, seed: 606, k: 3, wander: 0.6 }));
  sky(97, -139, 2.6, -27);

  // Under the ring of rock in the open sea, three ways into one room.
  list.push(
    cavern(
      [
        [-250, -190, 14, -39, -23],
        [-240, -204, 9, -39.5, -27],
      ],
      { own: beds, much: 0.8, seed: 611, k: 3 },
    ),
    pillar([-254, -194], 2.2, [-39, -23], { own: beds, much: 0.6 }),
  );

  return list;
}

/** What the ground of each place is, in sRGB: where it lies, where it is swept, and its rock. */
const grounds: Record<Shallow, { lies: Rgb; swept: Rgb; rock: Rgb; kind: Kind }> = {
  // Leaves that never quite rot, over the mud of a river.
  forest: { lies: hex(0x55613f), swept: hex(0x7f8159), rock: hex(0x434d3a), kind: 'mud' },
  // Ground shell, and old reef with a rosy skin.
  garden: { lies: hex(0xc8b88f), swept: hex(0xb08c78), rock: hex(0xa2746f), kind: 'rock' },
  narrows: { lies: hex(0x9298a0), swept: hex(0x7b7f8c), rock: hex(0x5d5a70), kind: 'gravel' },
  // Black sand, and what the water brings up in crusts over it.
  springs: { lies: hex(0x45444a), swept: hex(0xa08a52), rock: hex(0x6b5a44), kind: 'ash' },
  canopy: { lies: hex(0x7c5c42), swept: hex(0x937650), rock: hex(0x66503f), kind: 'soil' },
  tables: { lies: hex(0xc4b18c), swept: hex(0x8a5145), rock: hex(0x9c6a52), kind: 'sand' },
  dunes: { lies: hex(0xaaa184), swept: hex(0xc8bc98), rock: hex(0x9a8c70), kind: 'sand' },
  columns: { lies: hex(0x5b5f69), swept: hex(0x474b56), rock: hex(0x353a46), kind: 'gravel' },
  basins: { lies: hex(0x93b5a8), swept: hex(0xc8c0ac), rock: hex(0xb5aa94), kind: 'salt' },
  gullies: { lies: hex(0xa08468), swept: hex(0x68694f), rock: hex(0x7d6652), kind: 'mud' },
};

export interface Ground {
  readonly share: number;
  readonly floor: Rgb;
  readonly rock: Rgb;
  readonly kind: Kind | null;
}
/** What the ground is made of at a point in one of these places. `up` is 1 where it is level. */
export function groundOf(x: number, y: number, z: number, up: number): Ground | null {
  if (y > -3 || y < -58) return null;
  const all = sharesAt(x, z, 17);
  if (!all.length) return null;
  const open = smooth(-y, 3, 9) * (1 - smooth(-y, 46, 58)) * free(x, z);
  const level = smooth(up + 0.05 * noise(x / 31, 328, z / 31), 0.86, 0.985);
  let [share, most] = [0, 0];
  let [floor, rock]: [Rgb, Rgb] = [
    [0, 0, 0],
    [0, 0, 0],
  ];
  let kind: Kind | null = null;
  for (const [id, own] of all) {
    const of = grounds[id];
    let swept = 1 - level;
    // The crusts of the hot springs lie round them and nowhere else.
    if (id === 'springs') {
      let near = Infinity;
      for (const [vx, vz, r] of vents) near = min(near, hypot(x - vx, z - vz) / r);
      swept = 1 - smooth(near + 0.7 * noise(x / 8, 329, z / 8), 1.1, 3.4);
    }
    // Nothing settles on the top of a table or on the crest of a dune.
    if (id === 'tables') swept = max(swept, smooth(y, -33, -29));
    if (id === 'gullies') swept = max(swept, smooth(y, -27, -20));
    share += own;
    floor = lerp(floor, lerp(of.lies, of.swept, swept), own / share);
    rock = lerp(rock, of.rock, own / share);
    if (own > most) [most, kind] = [own, of.kind];
  }
  return { share: share * open, floor, rock, kind: share * open > 0.5 ? kind : null };
}
