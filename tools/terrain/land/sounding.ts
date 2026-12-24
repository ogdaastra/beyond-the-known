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
  TOP,
  wallsOf,
  ways,
  well,
  type Level,
} from '../../../src/world/sounding/plan';
import { clamp, mix, noise, roll, rough, smooth } from '../noise';
import {
  blob,
  bore,
  face,
  mesa,
  passage,
  shaft,
  smax,
  type P2,
  type Piece,
  type Step,
} from '../shapes';
import { fallen } from './parts';

/**
 * Four rooms under the floor of the trench. Each has a floor and a roof of its own kind: dunes under
 * broken slabs, soft hummocks under deep folds, a burnt floor with chimneys on it, and at the bottom
 * a plain of ooze under a roof that is nearly level.
 */

const { abs, hypot, max, min, PI, sin } = Math;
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

/** Metres to the wall of a level, broken up. Below zero is inside. */
const wallOf = (level: Level, seed: number) =>
  remember(
    (x, z) =>
      wallsOf(level.halls, x, z) +
      8 * noise(x / 41, seed, z / 41) +
      4.5 * noise(x / 17, seed + 1, z / 17),
  );
const walls = {
  fall: wallOf(fall, 211),
  wood: wallOf(wood, 213),
  kilns: wallOf(kilns, 215),
  still: wallOf(still, 217),
};

/** Ground that goes up towards the walls in steps. */
function banked(inside: number, wide: number, high: number, step: number): number {
  const rise = clamp(1 - inside / wide) * high;
  const part = rise / step - Math.floor(rise / step);
  return mix(rise, (Math.floor(rise / step) + smooth(part, 0.45, 0.9)) * step, 0.85);
}

const floors = {
  fall: remember((x, z) => {
    const inside = -walls.fall(x, z);
    let y = fall.floor + 4 * noise(x / 46, 221, z / 46) + banked(inside, 24, 15, 5);
    // Dunes that lean away from the draught, sharp along the top.
    const away = hypot(x - cone.x, z - cone.z);
    const wave = away / 17 + 0.9 * noise(x / 27, 222, z / 27);
    const part = wave - Math.floor(wave);
    y +=
      2.6 * (part < 0.7 ? smooth(part, 0, 0.7) : 1 - smooth(part, 0.7, 1)) * smooth(away, 48, 66);
    const heap = cone.high * (1 - away / cone.r) + 1.6 * noise(x / 13, 223, z / 13);
    return heap > -4 ? max(y, mix(y, fall.floor + heap, smooth(heap, -4, 6))) : y;
  }),
  wood: remember((x, z) => {
    const inside = -walls.wood(x, z);
    let y = wood.floor + 6 * noise(x / 39, 224, z / 39) + 2 * noise(x / 14, 225, z / 14);
    y += banked(inside, 34, 20, 6.5);
    // Down towards the hole, all round it.
    const off = hypot(x - well.x, z - well.z) - well.r;
    return y - 7 * (1 - smooth(off, 0, 26));
  }),
  kilns: remember((x, z) => {
    const inside = -walls.kilns(x, z);
    let y = kilns.floor + 2.4 * noise(x / 21, 226, z / 21) + 0.8 * noise(x / 6, 227, z / 6);
    y += banked(inside, 26, 17, 4.2);
    let lake = Infinity;
    for (const [lx, lz, r] of lakes) lake = min(lake, hypot(x - lx, z - lz) - r);
    lake += 2.6 * noise(x / 9, 228, z / 9);
    // A raised rim that the salt has built, and a bed that nobody sees.
    y = mix(y, BRINE + 1.1, 1 - smooth(abs(lake - 1.5), 0.5, 5));
    return mix(BRINE - 5.5, y, smooth(lake, -6, 0.5));
  }),
  still: remember((x, z) => {
    const inside = -walls.still(x, z);
    const y = still.floor + 3.4 * noise(x / 61, 229, z / 61) + 0.5 * noise(x / 11, 230, z / 11);
    return y + 9 * clamp(1 - inside / 30) ** 2;
  }),
};

/** A roof that comes down to the walls: how high it is this far inside, 0 to 1. */
const vaulted = (inside: number, wide: number, power: number) =>
  1 - (1 - min(1, max(0, inside) / wide)) ** power;
const roofs = {
  fall: remember((x, z) => {
    const inside = -walls.fall(x, z);
    const y = fall.floor + 14 + 61 * vaulted(inside, 52, 2.2);
    // Slabs that hang at different levels, with edges between them.
    const slab = noise(x / 29, 231, z / 29) + 0.4 * noise(x / 12, 232, z / 12);
    return y - 9 * smooth(slab, 0.05, 0.16) - 6 * smooth(slab, 0.42, 0.5);
  }),
  wood: remember((x, z) => {
    const inside = -walls.wood(x, z);
    const y = wood.floor + 24 + 69 * vaulted(inside, 62, 2);
    const fold = 1 - abs(noise(x / 31, 233, z / 31)) * 2.4;
    return y - 13 * smooth(fold, 0.3, 1) - 3 * abs(noise(x / 9, 234, z / 9));
  }),
  kilns: remember((x, z) => {
    const inside = -walls.kilns(x, z);
    const y = kilns.floor + 17 + 66 * vaulted(inside, 44, 2.6);
    const tooth = noise(x / 8.5, 235, z / 8.5) + 0.5 * noise(x / 3.7, 236, z / 3.7);
    return y - 12 * smooth(tooth, 0.38, 1) * smooth(inside, 4, 22);
  }),
  still: remember((x, z) => {
    const inside = -walls.still(x, z);
    const y = still.floor + 13 + 56 * vaulted(inside, 58, 2.4);
    return y - 7 * smooth(noise(x / 47, 237, z / 47), -0.1, 0.6);
  }),
};

function room(level: Level, ragged: number): Piece {
  const [w, f, r] = [walls[level.id], floors[level.id], roofs[level.id]];
  const xs = level.halls.flatMap(([x, , far]) => [x - far, x + far]),
    zs = level.halls.flatMap(([, z, far]) => [z - far, z + far]);
  return {
    add: false,
    k: 1,
    box: [
      min(...xs) - 14,
      level.floor - 14,
      min(...zs) - 14,
      max(...xs) + 14,
      level.roof + 6,
      max(...zs) + 14,
    ],
    d(x, y, z) {
      // The walls lean in, and are worn back at the foot.
      const up = y - level.floor;
      const side = w(x, z) + 0.12 * max(0, up - 16) - 3 * (1 - smooth(abs(up - 7), 0, 7));
      // Far off, only the sign matters.
      if (side > 9) return side;
      const top = (y - r(x, z)) * 0.6,
        bed = (f(x, z) - y) * 0.85;
      let d = smax(smax(side, top, 9), bed, 1.4);
      if (abs(d) < 6 && top > bed)
        d += ragged * (1.7 * rough(x / 11, y / 9, z / 11) + 0.9 * face(x, y, z));
      return d;
    },
  };
}

/** A pillar from the floor to the roof, thin in the middle. */
function pillar(level: Level, x0: number, z0: number, r: number, waist = 0): Piece {
  const low = level.floor - 12,
    high = level.roof + 6;
  const middle = (level.floor + level.roof) / 2 + waist;
  const wide = r * 2.5 + 6;
  return {
    add: true,
    k: 4.5,
    paint: 'rock',
    box: [x0 - wide, low, z0 - wide, x0 + wide, high, z0 + wide],
    d(x, y, z) {
      const lean = 0.05 * (y - middle) * (roll(x0, z0) > 0.5 ? 1 : -1);
      const off = hypot(x - x0 - lean, z - z0 + 0.6 * lean);
      const at = r * (0.78 + min(1.6, ((y - middle) / 38) ** 2 * 1.2));
      const turn = noise((x - x0) / 7 + x0, 8, (z - z0) / 7);
      let d = (off - at * (1 + 0.2 * turn)) * 0.8;
      if (abs(d) < 5) d += 1.1 * face(x, y, z) + 0.6 * rough(x / 5, y / 9, z / 5);
      return max(d, low - y, y - high);
    },
  };
}

/** A chimney: rough, stepped, and open at the top. */
function chimney([x0, z0, r, high]: readonly [number, number, number, number]): Piece[] {
  const foot = floors.kilns(Math.round(x0), Math.round(z0)) - 3;
  const top = foot + 3 + high;
  return [
    {
      add: true,
      k: 1.6,
      paint: 'ash',
      box: [x0 - r * 2.4 - 3, foot, z0 - r * 2.4 - 3, x0 + r * 2.4 + 3, top + 2, z0 + r * 2.4 + 3],
      d(x, y, z) {
        const t = clamp((y - foot) / (top - foot));
        const bulge =
          0.16 * sin(t * high * 0.55 + x0) + 0.3 * noise((x - x0) / 4 + x0, y / 6, z / 4);
        const at = r * (mix(1.9, 0.62, smooth(t, 0, 0.55)) + bulge);
        const side = (hypot(x - x0, z - z0) - at) * 0.85 + 0.7 * face(x, y, z);
        return max(smax(side, y - top, 1), foot - y);
      },
    },
    shaft([x0, z0], { floor: top - 5, top: top + 2, low: r * 0.2, high: r * 0.42, wild: 0.3 }),
  ];
}

const steps = (way: (typeof ways)[number]): Step[] => way.map((step): Step => step);

export function pieces(): Piece[] {
  const list: Piece[] = [room(fall, 1), room(wood, 1.1), room(kilns, 1), room(still, 0.7)];

  // ---- The way in, and the dish that the sand runs down to it. ----
  list.push(
    {
      add: false,
      k: 2.5,
      box: [mouth.x - 52, LIP - 14, mouth.z - 52, mouth.x + 52, LIP + 8, mouth.z + 52],
      paint: 'sand',
      d(x, y, z) {
        const off = hypot(x - mouth.x, z - mouth.z);
        const dip = 9 * (1 - smooth(off, mouth.lip - 6, 50)) + 0.5 * noise(x / 7, 241, z / 7);
        return max(LIP + 0.6 - dip - y, off - 50) * 0.9;
      },
    },
    shaft([mouth.x, mouth.z], {
      floor: fall.roof - 14,
      top: LIP + 2,
      low: mouth.throat,
      high: mouth.lip,
      wild: 1.5,
      k: 2.5,
    }),
  );

  // ---- What holds the roofs up. ----
  for (const [x, z, r, waist] of [
    [104, -528, 6.5, 6],
    [28, -544, 5.5, -4],
    [118, -588, 5, 8],
  ] as const)
    list.push(pillar(fall, x, z, r, waist));
  for (const [x, z, r, waist] of [
    [-196, -576, 8, 10],
    [-114, -560, 6, -6],
    [-206, -628, 7, 4],
    [-268, -566, 6, -10],
    [-100, -640, 7, 6],
  ] as const)
    list.push(pillar(wood, x, z, r, waist));
  for (const [x, z, r, waist] of [
    [-476, -510, 6.5, -4],
    [-410, -548, 5, 8],
  ] as const)
    list.push(pillar(kilns, x, z, r, waist));
  for (const [x, z, r, waist] of [
    [-196, -524, 11, 0],
    [-62, -540, 9, -4],
    [-40, -612, 12, 6],
    [74, -540, 10, 0],
    [-300, -470, 7, 0],
  ] as const)
    list.push(pillar(still, x, z, r, waist));

  // ---- Shelves to rest on, on the way down and in the walls. ----
  const shelf = (edge: readonly P2[], top: number, foot: number) =>
    mesa(edge, {
      top: (x, z) => top + 0.6 * noise(x / 9, 242, z / 9),
      foot,
      soft: [[top - 6, 3, 3]],
      wander: 0.7,
      steep: 0.05,
      paint: 'rock',
    });
  list.push(
    shelf(
      [
        [104, -440],
        [124, -452],
        [134, -478],
        [118, -486],
        [104, -464],
      ],
      -398,
      fall.floor - 6,
    ),
    shelf(
      [
        [-64, -570],
        [-78, -588],
        [-104, -606],
        [-86, -628],
        [-60, -622],
      ],
      -508,
      wood.floor - 6,
    ),
    shelf(
      [
        [-352, -524],
        [-376, -530],
        [-392, -512],
        [-384, -492],
        [-354, -490],
      ],
      -624,
      kilns.floor - 6,
    ),
  );

  // ---- From each room to the next. ----
  for (const way of ways) list.push(passage(steps(way), { wild: 1.6 }));
  list.push(
    shaft([well.x, well.z], {
      floor: well.foot,
      top: well.top,
      low: well.r + 2,
      high: well.r,
      wild: 1.4,
      k: 2,
    }),
    ...rise.map((pipe) => bore(pipe, { wild: 1.3 })),
  );

  // ---- Gas has nowhere to go from these. ----
  for (const { at, r, top } of domes)
    list.push(blob([at[0], at[1] - 1, at[2]], [r, top - at[1] + 1, r], { wild: 0.7 }));

  for (const each of chimneys) list.push(...chimney(each));

  // ---- Broken rock at the foot of the walls. ----
  const ring = (level: Level, share: number): P2[] =>
    level.halls.flatMap(([hx, hz, r]) =>
      Array.from({ length: 9 }, (_, i): P2 => {
        const a = (i * PI * 2) / 9;
        return [hx + r * share * Math.cos(a), hz + r * share * sin(a)];
      }).filter(([x, z]) => wallsOf(level.halls, x, z) > -r * 0.4),
    );
  list.push(
    ...fallen(floors.fall, ring(fall, 0.84), 34, [0.8, 4.2], 311, 6),
    ...fallen(floors.wood, ring(wood, 0.82), 36, [0.9, 4.6], 312, 7),
    ...fallen(floors.kilns, ring(kilns, 0.82), 40, [0.7, 3.6], 313, 7),
    ...fallen(floors.still, ring(still, 0.86), 26, [1, 5], 314, 8),
  );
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
