import {
  BRINE,
  chimneys,
  cone,
  domes,
  lakes,
  levels,
  LIP,
  mouth,
  rise,
  round,
  sandfalls,
  TOP,
  wallsOf,
  ways,
  well,
  type Level,
} from '../../../src/world/sounding/plan';
import { clamp, mix, noise, roll, smooth } from '../noise';
import { boulder, outline, smax, type P2, type Piece } from '../shapes';
import {
  beds,
  bell,
  chimney,
  columns,
  drum,
  folds,
  hole,
  plate,
  post,
  shelf,
  slab,
  stack,
  toCrack,
  toTrack,
  toWell,
  trunk,
  tube,
  way,
  worn,
} from './sounding-rock';

/**
 * Four rooms under the floor of the trench. What each is made of, and how it breaks, is in
 * `sounding-rock.ts`. This is how the rooms are laid out: sand that has run down off the great heap,
 * banks where water still lays stone down, a floor of ash between the salt lakes, and a plain of ooze
 * with the track of whatever goes round on it.
 */

const { abs, cos, exp, hypot, max, min, sin } = Math;
const [fall, wood, kilns, still] = levels;

/** Remembers what a column of ground is like, because the carver comes back for each metre up. */
function remember(of: (x: number, z: number) => number): (x: number, z: number) => number {
  const known = new Map<number, number>();
  return (x, z) => {
    if (!Number.isInteger(x) || !Number.isInteger(z)) return of(x, z);
    const key = (z + 2048) * 4096 + x + 2048;
    let value = known.get(key);
    if (value === undefined) known.set(key, (value = of(x, z)));
    return value;
  };
}

/** Metres to the wall of a level. Below zero is inside. Its rock adds the rest. */
const wallOf = (level: Level, seed: number, great: number, small: number) =>
  remember(
    (x, z) =>
      wallsOf(level.halls, x, z) +
      great * noise(x / 46, seed, z / 46) +
      small * noise(x / 19, seed + 1, z / 19),
  );
const walls = {
  fall: wallOf(fall, 211, 6, 2),
  wood: wallOf(wood, 213, 8, 2.5),
  kilns: wallOf(kilns, 215, 5, 1),
  still: wallOf(still, 217, 7, 0),
};

/** What holds the roofs up: where, how thick, and how far off half way the thin part is. */
type Prop = readonly [x: number, z: number, r: number, waist: number];
const props: Readonly<Record<Level['id'], readonly Prop[]>> = {
  fall: [
    [104, -528, 7, 6],
    [28, -544, 6, -4],
    [118, -588, 6, 8],
  ],
  wood: [
    [-196, -576, 8, 10],
    [-114, -560, 6.5, -6],
    [-206, -628, 7, 4],
    [-268, -566, 6.5, -10],
    [-100, -640, 7, 6],
  ],
  kilns: [
    [-476, -510, 6.5, 0],
    [-410, -548, 5, 0],
  ],
  still: [
    [-196, -524, 11, 0],
    [-62, -540, 9, -4],
    [-40, -612, 12, 6],
    [74, -540, 10, 0],
    [-300, -470, 7, 0],
  ],
};
/** Where somebody can rest on the way down through the third room. */
const ledge: readonly P2[] = [
  [-352, -524],
  [-376, -530],
  [-392, -512],
  [-384, -492],
  [-354, -490],
];

/** Pools that water has built itself, one over the other, up to the walls. */
function pools(rise: number, step: number, edge: number): number {
  const part = rise / step - Math.floor(rise / step);
  const lip = part > 0.5 ? smooth(part, 0.7, 0.94) : 1 - smooth(part, 0, 0.16);
  return (
    mix(rise, (Math.floor(rise / step) + smooth(part, 0.55, 0.9)) * step, 0.8) +
    (rise > 0.5 * step ? edge * lip : 0)
  );
}
const track = toTrack(round.filter(([, y]) => y < -700).concat([round[0] ?? [0, 0, 0]]));

const floors = {
  fall: remember((x, z) => {
    const inside = -walls.fall(x, z);
    // Sand lies against the walls as steeply as sand can.
    let y = fall.floor + 3 * noise(x / 58, 221, z / 58) + 13 * clamp(1 - inside / 26) ** 1.8;
    // Dunes that lean away from the draught, and lie closer together the further off they are.
    const away = hypot(x - cone.x, z - cone.z);
    const wave = away / 19 + 0.8 * noise(x / 44, 222, z / 44);
    const part = wave - Math.floor(wave);
    const dune = part < 0.72 ? smooth(part, 0, 0.72) : 1 - smooth(part, 0.72, 1);
    y += 3 * dune * smooth(away, 50, 74) * smooth(inside, 2, 20);
    // The heap under the hole, with a rounded top.
    const heap = cone.high * (1 - (hypot(away, 9) - 4) / cone.r);
    return heap > -5 ? y + (heap + fall.floor - y) * smooth(heap, -5, 7) : y;
  }),
  wood: remember((x, z) => {
    const inside = -walls.wood(x, z);
    // Round mounds with creases between them.
    const mound = min(1, 1.9 * abs(noise(x / 19, 225, z / 19))) ** 0.7;
    let y = wood.floor - 2 + 5 * noise(x / 52, 224, z / 52) + 3.4 * mound * smooth(inside, 14, 40);
    const bank = 19 * clamp(1 - (inside + 6 * noise(x / 21, 226, z / 21)) / 36) ** 1.4;
    y += mix(bank, pools(bank, 4.6, 0.5), smooth(noise(x / 40, 230, z / 40), 0.02, 0.3));
    // Down towards the hole, all round it.
    return y - 7 * (1 - smooth(toWell(x, z) - well.r, 0, 28));
  }),
  kilns: remember((x, z) => {
    let y = kilns.floor + 1.9 * noise(x / 33, 227, z / 33);
    y -= 4.4 * (1 - smooth(toCrack(x, z) + 0.6 * noise(x / 6, 243, z / 6), 1, 2.4));
    let lake = Infinity;
    for (const [lx, lz, r] of lakes) lake = min(lake, hypot(x - lx, z - lz) - r);
    lake += 2.2 * noise(x / 13, 228, z / 13);
    // A raised rim that the salt has built, and a bed that nobody sees.
    y = mix(y, BRINE + 1.6, 1 - smooth(abs(lake - 1.5), 0.5, 6));
    return mix(BRINE - 5.5, y, smooth(lake, -7, 0.5));
  }),
  still: remember((x, z) => {
    const inside = -walls.still(x, z);
    let y = still.floor + 3 * noise(x / 74, 229, z / 74) + 10 * clamp(1 - inside / 36) ** 2;
    // A broad furrow, pushed up at the sides, and combed.
    const off = track(x, z);
    y +=
      0.9 * exp(-(((off - 14) / 4.5) ** 2)) - (1.9 + 0.3 * cos(1.9 * off)) * exp(-((off / 9) ** 2));
    // All that has ever fallen down the straight hole lies under it.
    const heap = hypot(toWell(x, z), 6) + 4 * noise(x / 17, 244, z / 17);
    return y + 15 * (1 - smooth(heap, 0, 40));
  }),
};

/** A roof that comes down to the walls: how high it is this far inside, 0 to 1. */
const vaulted = (inside: number, wide: number, power: number) =>
  1 - (1 - min(1, max(0, inside) / wide)) ** power;
const roofs = {
  // A flat roof of thin plates. Where one has come down, what is left is the next one up.
  fall: remember((x, z) => {
    const inside = -walls.fall(x, z);
    const { own, next, edge } = plate(x, z);
    const gone = ({ i, k, at }: typeof own) => {
      const loose = roll(i, k, 8) + 0.35 * vaulted(-walls.fall(...at), 60, 1.5);
      return loose > 1.05 ? 3 : loose > 0.72 ? 2 : loose > 0.42 ? 1 : 0;
    };
    const count = mix(gone(own), gone(next), 0.5 * (1 - smooth(edge, 0, 1.6)));
    const under = fall.floor + 50 + 7.5 * count - (0.04 * x + 0.02 * z);
    // It arches a little at the walls, and the cracks go up into it.
    return under - 22 * (1 - vaulted(inside, 30, 2.4)) + 1.6 * (1 - smooth(edge, 0.2, 1.1));
  }),
  wood: remember((x, z) => {
    const inside = -walls.wood(x, z);
    const y = wood.floor + 24 + 69 * vaulted(inside, 62, 2);
    // Great sheets that hang down, thin at the edge.
    const sheet = 1 - 2.5 * abs(noise(x / 37, 233, z / 37));
    return y - 15 * smooth(sheet, 0.35, 1) * smooth(inside, 8, 34);
  }),
  kilns: remember((x, z) => {
    const inside = -walls.kilns(x, z);
    return kilns.floor + 17 + 66 * vaulted(inside, 44, 2.6);
  }),
  still: remember((x, z) => {
    const inside = -walls.still(x, z);
    const y = still.floor + 13 + 56 * vaulted(inside, 62, 2.4);
    return y - 6 * smooth(noise(x / 62, 237, z / 62), -0.2, 0.6);
  }),
};

function box({ halls, floor, roof }: Level): Piece['box'] {
  const xs = halls.flatMap(([x, , far]) => [x - far, x + far]),
    zs = halls.flatMap(([, z, far]) => [z - far, z + far]);
  return [min(...xs) - 16, floor - 14, min(...zs) - 16, max(...xs) + 16, roof + 8, max(...zs) + 16];
}
function room(level: Level): Piece {
  const id = level.id as 'fall' | 'wood' | 'still';
  const [w, f, r] = [walls[id], floors[id], roofs[id]];
  const own = { fall: beds, wood: folds, still: worn }[id];
  return {
    add: false,
    k: 1,
    box: box(level),
    d(x, y, z) {
      const up = y - level.floor;
      // The first two lean in. The last has been rubbed hollow at the height that something passes.
      const side =
        id === 'still'
          ? 0.92 * w(x, z) + 0.0095 * (up - 31) ** 2
          : w(x, z) + 0.12 * max(0, up - 16);
      // Far off, only the sign matters.
      if (side > 10) return side;
      const top = (y - r(x, z)) * (id === 'fall' ? 0.8 : 0.6);
      let rock = smax(side, top, id === 'fall' ? 3 : 14);
      if (abs(rock) < 7) rock += own(x, y, z);
      return smax(rock, (f(x, z) - y) * 0.88, id === 'fall' ? 1 : 3);
    },
  };
}

/** The third room is all columns: the walls, the steps up to them, and what hangs from the roof. */
function burnt(): Piece {
  const w = walls.kilns;
  const all = columns((x, z, own) => {
    const inside = -w(Math.round(x), Math.round(z));
    if (inside < 1) return { top: 1e3, under: -1e3 };
    let under = roofs.kilns(Math.round(x), Math.round(z)) - 3 * own;
    // Some have come loose together, and the ones between them have not.
    under -= 13 * smooth(noise(x / 19, 235, z / 19), 0.18, 0.62) * (0.5 + 0.5 * own);
    const climb = 17 * clamp(1 - inside / 27) ** 1.5;
    let top = climb > 0.9 ? kilns.floor + Math.round(climb / 1.2) * 1.2 + 1.4 * (own - 0.5) : -1e3;
    for (const [lx, lz, r] of lakes) if (hypot(x - lx, z - lz) < r - 1) top = -1e3;
    for (const [px, pz, r] of props.kilns) {
      const off = hypot(x - px, z - pz) - r;
      if (off < 0.5) return { top: 1e3, under: -1e3 };
      if (off < 9) {
        top = max(top, kilns.floor + (9 - off) * (0.7 + 0.8 * own));
        under = min(under, kilns.roof - (9 - off) * (1 + 1.5 * own));
      }
    }
    for (const { at, r, top: high } of domes) {
      const off = hypot(x - at[0], z - at[2]) - r;
      if (at[1] > kilns.roof || off > 9) continue;
      under = off < 1.6 ? high : at[1] - 2.7 - 2.4 * own;
    }
    if (outline(ledge, x, z) < 0) top = -624 + 0.5 * (own - 0.5);
    return { top, under };
  });
  return {
    add: false,
    k: 0.6,
    box: box(kilns),
    d(x, y, z) {
      const side = w(x, z);
      if (side > 12) return side;
      return smax(-all(x, y, z), (floors.kilns(x, z) - y) * 0.88, 0.8);
    },
  };
}

/** Blocks that came down together, the largest first and the rest over and round it. */
function pile([x0, z0]: P2, size: number, count: number, seed: number): Piece[] {
  return Array.from({ length: count }, (_, i): Piece => {
    const a = seed + i * 2.2,
      off = i ? size * (0.55 + 0.34 * i) : 0;
    const [x, z] = [Math.round(x0 + off * cos(a)), Math.round(z0 + off * sin(a))];
    const long = size * (i ? 0.72 - 0.07 * i : 1);
    const thick = 0.24 * long + 0.5;
    // The joints up there cross at right angles, so these do as well, more or less.
    const turn = 0.47 + (i % 2) * 1.57 + 0.5 * (roll(seed, i) - 0.5);
    const flat = i === 1 ? 0.85 : 1.57 - 0.42 * roll(seed, i, 2);
    const lie = floors.fall(x, z) + 0.5 * thick + (i === 1 ? 0.45 * long : 0);
    return slab([x, lie, z], [long, 0.68 * long, thick], turn, flat);
  });
}

/** A small room in the wall of a great one, with a level floor. */
function den(level: Level, hall: number, turn: number): Piece {
  const [hx, hz, r] = level.halls[hall] ?? [0, 0, 0];
  const at = (out: number): P2 => [
    Math.round(hx + (r + out) * cos(turn)),
    Math.round(hz + (r + out) * sin(turn)),
  ];
  const bed = floors[level.id];
  const y = Math.round(bed(...at(-7))) + 0.5;
  const step = (out: number, half: number, high: number, level = y) => {
    const [x, z] = at(out);
    return [x, level, z, half, high];
  };
  return way(
    [
      step(-17, 7, 9, max(y - 4, bed(...at(-17)))),
      step(-5, 6, 8),
      step(5, 8, 7.5),
      step(12, 8.5, 6.5),
    ],
    { much: 0.5, k: 1.5 },
  );
}

export function pieces(): Piece[] {
  const list: Piece[] = [room(fall), room(wood), burnt(), room(still)];

  // ---- The way in, and the dish that the sand runs down to it. ----
  list.push(
    {
      add: false,
      k: 2.5,
      box: [mouth.x - 52, LIP - 14, mouth.z - 52, mouth.x + 52, LIP + 8, mouth.z + 52],
      paint: 'sand',
      d(x, y, z) {
        const off = hypot(x - mouth.x, z - mouth.z);
        const dip = 9 * (1 - smooth(off, mouth.lip - 6, 50)) + 0.4 * noise(x / 13, 241, z / 13);
        return max(LIP + 0.6 - dip - y, off - 50) * 0.9;
      },
    },
    hole([mouth.x, mouth.z], {
      from: fall.roof - 34,
      to: LIP + 2,
      low: mouth.throat + 1,
      high: mouth.lip,
      much: 0.9,
    }),
  );

  // ---- What holds the roofs up. ----
  for (const [x, z, r, waist] of props.fall) list.push(stack([x, z], r, fall, waist));
  for (const [x, z, r, waist] of props.wood) list.push(trunk([x, z], r, wood, waist));
  for (const [x, z, r, waist] of props.still) list.push(post([x, z], r, still, waist));
  // Limbs that have grown across from one to another, thinnest where they met.
  list.push(
    ...[
      [
        [-197, -492, -578, 5.4],
        [-206, -500, -594, 3.4],
        [-209, -502, -611, 3.2],
        [-206, -496, -627, 5.4],
      ],
      [
        [-268, -484, -567, 5],
        [-246, -495, -563, 3],
        [-220, -496, -567, 3],
        [-196, -486, -575, 5.2],
      ],
      [
        [-114, -478, -560, 5],
        [-108, -489, -540, 3.1],
        [-94, -490, -514, 3.1],
        [-72, -478, -488, 6],
      ],
    ].map((limb) => tube(limb, { add: true, k: 6, grain: folds, much: 0.35, paint: 'rock' })),
  );

  // ---- Shelves to rest on, on the way down and in the walls. ----
  list.push(
    shelf(
      [
        [112, -444],
        [130, -452],
        [132, -472],
        [122, -478],
      ],
      { top: -398, foot: fall.floor - 6, under: 5, own: beds, much: 0.8 },
    ),
    shelf(
      [
        [-28, -570],
        [-80, -584],
        [-98, -599],
        [-92, -616],
        [-28, -626],
      ],
      { top: -508, foot: wood.floor - 6, under: 21, own: folds, much: 1, round: 10 },
    ),
  );

  // ---- What has come down. ----
  list.push(
    ...pile([164, -574], 8, 5, 1),
    ...pile([112, -558], 6, 4, 4),
    ...pile([18, -606], 7.5, 5, 2),
    ...pile([116, -428], 6, 4, 3),
    ...pile([-10, -552], 5.5, 3, 5),
  );
  const lying = (x: number, z: number, long: number, turn: number, up = 0) =>
    drum([x, floors.kilns(x, z) + 1.5 + up, z], long, turn, up ? 0.35 : 0.04);
  list.push(
    lying(-468, -500, 5, 0.4),
    lying(-463, -505, 4, 1.1),
    lying(-466, -503, 3.4, 2.2, 3),
    lying(-420, -556, 4.6, 2.7),
    lying(-416, -560, 3.2, 0.3),
    lying(-500, -530, 4.4, 1.9),
    lying(-404, -478, 5.2, 0.9),
    lying(-399, -481, 3.6, 2.4),
  );
  // Under the straight hole, where the largest have rolled the furthest.
  list.push(
    ...Array.from({ length: 13 }, (_, i) => {
      const a = i * 2.39996 + 0.7,
        far = (i + 0.5) / 13;
      const off = 6 + 30 * Math.sqrt(far);
      const [x, z] = [Math.round(well.x + off * cos(a)), Math.round(well.z + off * sin(a))];
      const size = (1.1 + 3.4 * far ** 1.5) * (0.8 + 0.4 * roll(i, 316));
      return boulder([x, floors.still(x, z) + 0.15 * size, z], size, 31600 + i);
    }),
  );

  // ---- From each room to the next. ----
  for (const each of ways) list.push(way(each));
  list.push(
    hole([well.x, well.z], {
      from: floors.still,
      to: well.top,
      low: well.r + 2,
      high: well.r + 0.5,
    }),
    ...rise.map((pipe) => tube(pipe)),
  );

  // ---- Gas has nowhere to go from these, and the sand comes out of the others. ----
  for (const { at, r, top } of domes)
    if (at[1] > fall.floor) list.push(...bell(at, r, top, roofs.fall));
  for (const { at, r } of sandfalls.slice(1))
    list.push(
      hole([at[0], at[2]], {
        from: fall.floor + 24,
        to: at[1] + 5,
        low: r + 3.6,
        high: r + 1.4,
        much: 0.5,
        k: 1.5,
      }),
    );

  for (const each of chimneys) list.push(...chimney(each, floors.kilns));

  // ---- Somewhere out of the way in every wall. ----
  for (const [level, hall, turn] of [
    [fall, 0, 0.45],
    [fall, 2, 4.1],
    [wood, 1, 2.6],
    [wood, 2, 4.4],
    [wood, 0, 5.4],
    [kilns, 1, 3.4],
    [kilns, 0, 1.2],
    [still, 0, 1.9],
    [still, 2, 4.5],
    [still, 3, 0.9],
  ] as const)
    list.push(den(level, hall, turn));
  return list;
}

/** How much a point belongs to these rooms, for the colour of its rock. */
export const share = (x: number, y: number, z: number) => {
  if (y > LIP + 4 || z > -396 || x < -600 || x > 240) return 0;
  return y < TOP ? 1 : 1 - smooth(y, TOP, LIP);
};
/**
 * The lowest that rock has to reach under a square of the map for all this, or null where none of it
 * is.
 */
export function footOf(x0: number, z0: number, x1: number, z1: number): number | null {
  let low = Infinity;
  const touch = (x: number, y: number, z: number, r: number) => {
    if (x + r > x0 && x - r < x1 && z + r > z0 && z - r < z1) low = min(low, y);
  };
  for (const { halls, floor } of levels)
    for (let x = x0; x <= x1; x += 8)
      for (let z = z0; z <= z1; z += 8) if (wallsOf(halls, x, z) < 18) low = min(low, floor - 28);
  for (const way of ways)
    way.forEach(([bx, by, bz, half], i) => {
      const [ax, ay, az] = way[i - 1] ?? [bx, by, bz];
      for (let t = 0; t <= 1; t += 0.1)
        touch(mix(ax, bx, t), mix(ay, by, t) - 16, mix(az, bz, t), half + 10);
    });
  for (const pipe of rise)
    pipe.forEach(([bx, by, bz, r], i) => {
      const [ax, ay, az] = pipe[i - 1] ?? [bx, by, bz];
      for (let t = 0; t <= 1; t += 0.1)
        touch(mix(ax, bx, t), mix(ay, by, t) - 24, mix(az, bz, t), r + 10);
    });
  return low === Infinity ? null : Math.floor(low);
}
