import type { Vec2, Vec3 } from '../../contracts';
import { raiseFin } from './fin';
import { along, carved, inset, Mason, roll, tone, within, type CityServices } from './mason';
import {
  archive,
  archiveStair,
  backWay,
  cistern,
  cisternWay,
  COURT,
  courtEdge,
  drownedFins,
  fins,
  incline,
  poolCourt,
  pools,
  quay,
  ROOF,
  roofEdge,
  roofFins,
  undercroft,
  VAULT,
  ways,
  well,
} from './plan';
import { pierced, swept } from './pierced';
import { slab } from './relief';
import { retaining } from './retaining';
import { banked, layBanks, layStair, traced } from './stair';

export const PAVED = COURT + 0.12;
export const ROOFED = ROOF + 0.12;

/** The stone of the walls here, from the darkest to the palest. */
const stones = [0x4f4a62, tone.slate, 0x5f5a74, 0x69637d];

const box = (x: number, z: number, [x0, z0]: Vec2, [x1, z1]: Vec2, grow = 0) =>
  x > x0 - grow && x < x1 + grow && z > z0 - grow && z < z1 + grow;
/** How many metres a point lies outside of a box. */
const past = (x: number, z: number, [x0, z0]: Vec2, [x1, z1]: Vec2) =>
  Math.max(x0 - x, x - x1, z0 - z, z - z1);
/** The paving of the court ends short of the cliffs, but goes right up to the wall in the south. */
const pavedEdge: readonly Vec2[] = [...courtEdge.slice(0, -2), [300, 160.1], [176, 160.1]];

/** Edges of both floors that stand free over a cliff: a number, the line, and its courses. */
const brinks: readonly (readonly [number, readonly Vec2[], readonly number[]])[] = [
  [
    61,
    [
      [175.85, 111.5],
      [175.85, 116.9],
      [177.2, 116.9],
      [177.2, 146],
    ],
    [9.2, 11.4, 13.4, 15.6, 17.6, 19.6, 21, 22.5, PAVED - 0.1],
  ],
  [
    62,
    [
      [177.2, 146],
      [177.2, 158.9],
      [179.4, 158.9],
    ],
    [10.4, 12.6, 14.6, 16.7, 18.6, 20.4, 22.3, PAVED - 0.1],
  ],
  [
    63,
    [
      [184.6, 158.9],
      [207, 158.9],
    ],
    [11, 13.6, 16, 18.2, 20.2, 22.2, PAVED - 0.1],
  ],
  [
    64,
    [
      [318.9, 205],
      [318.4, 185],
    ],
    [19.6, 21.9, 24, 26.2, 28.1, 30.1, 32, ROOFED - 0.1],
  ],
  [
    65,
    [
      [224.6, 163.1],
      [214.3, 163.1],
      [214.1, 165.7],
    ],
    [29, 30.6, 32.3, ROOFED - 0.1],
  ],
  // The stair to the roof goes through here.
  [
    66,
    [
      [213.7, 175.2],
      [213.2, 184],
    ],
    [30.6, 32.3, ROOFED - 0.1],
  ],
];

/** Openings in the roof court that let the day into the archive. */
export const skylights: readonly { readonly min: Vec2; readonly max: Vec2 }[] = [
  { min: [260, 178], max: [264, 200] },
  { min: [278, 174], max: [282, 188] },
  { min: [296, 178], max: [300, 206] },
];

/** Rock that has been dug away under a floor: how high the hollow is there, or null. */
function hollow(x: number, z: number): number | null {
  const [channel] = along(undercroft.at, x, z);
  if (channel < undercroft.half + 3.6) return VAULT;
  if (Math.max(Math.abs(x - quay.at[0]), Math.abs(z - quay.at[2])) < quay.half + 3.4) return VAULT;
  if (Math.hypot(x - cistern.at[0], z - cistern.at[2]) < cistern.half + 4.9) return 4.6;
  if (along(cisternWay.at, x, z)[0] < cisternWay.half + 3) return 4.6;
  const [back, level] = along(backWay.at, x, z);
  if (back < backWay.half + 3.4 && !box(x, z, archive.min, archive.max)) return level + 5.2;
  return null;
}

/** Marks cut in the foot of a fin: bars in three lengths, chevrons under them, a thin arc below. */
export const plinthMarks = { at: [222, COURT, 105.66] as Vec3 } as const;
function carve(m: Mason) {
  const [x, y, z] = plinthMarks.at;
  slab(m, [x, PAVED, z - 0.05], Math.PI, { wide: 5.9, high: 3.4, deep: 0.17, stone: tone.deep });
  const front = z - 0.25;
  const mark = (a: number, b: number, w: number, h: number) => {
    m.block([x + a, y + b, front], [w, h, 0.05], tone.bright, { bevel: 0.01, loose: true });
  };
  [2, 3, 4].forEach((n, row) => {
    for (let i = 0; i < n; i++) mark(-1.9 + i * 0.52, 3 - row * 0.3, 0.2, 0.07);
    mark(0.35 + n * 0.16, 3 - row * 0.3, n * 0.22, 0.07);
  });
  for (const u of [-1.6, 0, 1.6])
    for (const k of [0, 1])
      for (const s of [-1, 1])
        m.beam(
          [x + u, y + 1.15 - k * 0.32, front],
          [x + u + s * 0.5, y + 1.55 - k * 0.32, front],
          0.08,
          0.11,
          tone.bright,
          {
            loose: true,
          },
        );
  for (let i = -8; i < 8; i++) {
    const p = (k: number): Vec3 => [x + k * 0.32, y + 0.58 - 0.012 * k * k, front];
    m.beam(p(i), p(i + 1), 0.08, 0.07, tone.alloy, { loose: true });
  }
}

export const alcoves: readonly { readonly at: Vec3; readonly turn: number }[] = [
  // The west wall looks east.
  ...[121, 126, 131].map((z) => ({ at: [178.4, COURT, z] as Vec3, turn: 0 })),
  // The wall under the roof court looks north.
  ...[239, 244, 249, 254, 259].map((x) => ({ at: [x, COURT, 157.6] as Vec3, turn: Math.PI / 2 })),
];
/**
 * A niche to keep watch from: one bench, one cradle, and nothing else. It stands by itself like a
 * shell, higher on one side, and a line of metal goes round its mouth. `turn` 0 faces +X. It is made
 * for `carved` stone.
 */
export function alcove(
  m: Mason,
  [x, y, z]: Vec3,
  turn: number,
  {
    backed = false,
    paints = stones,
    seats = [tone.deep, tone.slate, tone.pale],
  }: {
    /** It stands against something. */
    readonly backed?: boolean;
    readonly paints?: readonly number[];
    /** Its bench from the foot up. The last one is for its head too. */
    readonly seats?: readonly [number, number, number];
  } = {},
) {
  const cos = Math.cos(turn);
  const sin = Math.sin(turn);
  const put = (u: number, h: number, v: number): Vec3 => [
    x + u * cos + v * sin,
    y + h,
    z - u * sin + v * cos,
  ];
  pierced(m, (u, h, v) => put(v - 0.62, h, u), {
    ...{ half: 2.36, deep: 0.94, foot: -0.6, skirt: 0.08, seed: x + z },
    top: (u) => 4.95 + 0.3 * u + 0.06 * u * Math.abs(u),
    levels: [-0.6, 0.45, 1.25, 1.95, 2.8, 3.45, 3.95, 4.5, 5],
    ...{ wide: [0.9, 1.7], paints, head: seats[2] },
    hidden: (u, h, front) => backed && !front && Math.abs(u) < 2 && h < 9,
    hole: {
      ...{ low: 0, high: 3.95, into: 1.46, rim: true },
      wide: swept(1, 2.3, 3.95),
      aside: (h) => 0.34 * Math.max(0, (h - 2.3) / 1.65) ** 2,
    },
  });
  // The bench goes round the back of it, as one stone.
  const seat = (r: number, h: number): Vec3[] =>
    Array.from({ length: 9 }, (_, i) => {
      const a = Math.PI * (0.1 + 0.1 * i);
      return put(0.3 - 1.5 * r * Math.sin(a) ** 0.8, h, -1.06 * r * Math.cos(a));
    });
  m.loft(
    [seat(0.93, -0.1), seat(0.93, 0.36), seat(1.02, 0.42), seat(1.02, 0.5), seat(0.99, 0.53)],
    [seats[0], seats[1], seats[2], seats[2]],
  );
  // The cradle: a forked arm, empty.
  const back = -0.98;
  m.rod(put(back - 0.12, 1.72, 0.5), put(back + 0.12, 1.75, 0.5), 0.045, tone.alloy, {
    loose: true,
  });
  for (const s of [-1, 1])
    m.beam(
      put(back + 0.1, 1.74, 0.5),
      put(back + 0.16, 2.1, 0.5 + s * 0.15),
      0.045,
      0.03,
      tone.bright,
      {
        loose: true,
      },
    );
}

/** One small block on the bare rock, under everything else, with marks cut by an unsteady hand. */
function firstStone(m: Mason) {
  const [x, y, z] = [cistern.at[0], cistern.at[1], cistern.at[2] + 1.2];
  const turn = 0.34;
  m.block([x, y + 0.3, z], [0.86, 0.42, 0.56], tone.pale, { turn, bevel: 0.07 });
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
  const cut = (u: number, h: number): Vec3 => [
    x + u * cos - 0.565 * sin,
    y + h,
    z - u * sin - 0.565 * cos,
  ];
  for (const [u, high] of [
    [-0.6, 0.3],
    [-0.44, 0.24],
    [-0.31, 0.33],
  ] as const)
    m.beam(cut(u, 0.18), cut(u + 0.02, 0.18 + high), 0.035, 0.035, tone.bright, { loose: true });
  for (const [u, h] of [
    [0.12, 0.5],
    [0.17, 0.34],
    [0.1, 0.2],
  ] as const)
    for (const s of [-1, 1])
      m.beam(cut(u, h - 0.09), cut(u + s * 0.17, h + 0.04 * s * u), 0.035, 0.035, tone.bright, {
        loose: true,
      });
}

function steps(m: Mason) {
  for (const way of ways) if (way.stepped) layStair(m, traced(way));
  // The great stair down to the archive lies between walls of its own.
  layStair(m, traced(archiveStair), { walls: false });
}

/** Courts, stairs, fins, niches, and the stone that carries the floor over everything dug under it. */
export function buildCourts(services: CityServices): () => void {
  const [m, cut] = [new Mason(), new Mason()];
  const [wx, wz] = well.at;
  const offWell = (x: number, z: number) => Math.max(Math.abs(x - wx), Math.abs(z - wz)) - 4;
  const inWell = (x: number, z: number) => offWell(x, z) < 0;
  const stairs = ways.filter(({ stepped }) => stepped).map(traced);
  /** Beside a stair that goes down through a floor there is room for the stones that hold it up. */
  const offStairs = (x: number, z: number, level: number) =>
    Math.min(
      ...stairs.map((stair) => {
        const off = stair.beyond(x, z);
        return off < 2 && stair.near(x, z)[1] < level - 0.6 ? off - banked : off;
      }),
    );
  const offCutting = (x: number, z: number) => traced(archiveStair).beyond(x, z);
  const cutting = (x: number, z: number) => along(archive.way.at, x, z)[0] < archive.way.half + 1;
  const offRail = (x: number, z: number) =>
    Math.max(incline.foot[0] + 1 - x, Math.abs(z - incline.foot[2]) - incline.half - 0.4);

  const court = (x: number, z: number) =>
    Math.min(
      inset(pavedEdge, x, z) - 0.9,
      past(x, z, poolCourt.min, poolCourt.max),
      offWell(x, z),
      offStairs(x, z, COURT),
      offCutting(x, z),
      offRail(x, z),
    );
  m.floor([176, 12], [300, 160], PAVED, court);
  // The pool court is a step down.
  m.floor(
    poolCourt.min,
    poolCourt.max,
    poolCourt.floor + 0.1,
    (x, z) =>
      Math.min(
        ...pools.map(({ at: [px, pz], half: [a, b] }) =>
          Math.max(Math.abs(x - px) - a, Math.abs(z - pz) - b),
        ),
      ),
    { size: 1.3, colours: [0x6c6580, 0x776f88, 0x625b76] },
  );
  const [px0, pz0] = poolCourt.min;
  const [px1, pz1] = poolCourt.max;
  for (const [x, z, a, b] of [
    [(px0 + px1) / 2, pz0, (px1 - px0) / 2 + 0.5, 0.5],
    [(px0 + px1) / 2, pz1, (px1 - px0) / 2 + 0.5, 0.5],
    [px0, (pz0 + pz1) / 2, 0.5, (pz1 - pz0) / 2 - 0.5],
    [px1, (pz0 + pz1) / 2, 0.5, (pz1 - pz0) / 2 - 0.5],
  ] as const) {
    m.block([x, PAVED - 0.62, z], [a, 0.65, b], tone.pale);
    // A half step makes the edge easy to climb.
    const inward = [Math.sign(197 - x) * Number(b > 1), Math.sign(81 - z) * Number(a > 1)] as const;
    m.block(
      [x + inward[0] * 0.75, PAVED - 0.92, z + inward[1] * 0.75],
      [b > 1 ? 0.45 : a - 1, 0.32, a > 1 ? 0.45 : b],
      tone.slate,
    );
  }
  for (const {
    at: [x, z],
    half: [a, b],
  } of pools) {
    const y = poolCourt.floor;
    m.mark('city_reflecting_pool_nodes');
    for (const s of [-1, 1]) {
      m.block([x, y + 0.2, z + s * b], [a + 0.3, 0.3, 0.3], tone.pale);
      m.block([x + s * a, y + 0.2, z], [0.3, 0.3, b - 0.3], tone.pale);
    }
    m.block([x, y - 0.1, z], [a, 0.12, b], tone.basalt, { bevel: 0 });
    m.mark(null);
  }

  const roof = (x: number, z: number) =>
    Math.min(
      inset(roofEdge, x, z) - 0.9,
      offCutting(x, z),
      offStairs(x, z, ROOF),
      ...skylights.map(({ min, max }) => past(x, z, min, max)),
    );
  m.floor([212, 162], [320, 236], ROOFED, roof, { colours: [0x6f687c, tone.paving, 0x665f75] });

  // Carry both floors over the hollows, in blocks two metres square.
  for (const [min, max, level] of [
    [[160, 96], [252, 162], COURT],
    [[212, 158], [312, 226], ROOF],
  ] as const) {
    const ceiling = (x: number, z: number): number | null => {
      if (level === ROOF && box(x, z, archive.min, archive.max, 2)) return archive.ceiling;
      return hollow(x, z);
    };
    for (let x = min[0]; x < max[0]; x += 2)
      for (let z = min[1]; z < max[1]; z += 2) {
        const c = ceiling(x + 1, z + 1);
        // The archive has vaults of its own.
        if (c === null || (level === ROOF && box(x + 1, z + 1, archive.min, archive.max))) continue;
        const over = level === COURT ? z < 160 && !inWell(x + 1, z + 1) : z >= 160;
        if (!over || (level === ROOF && cutting(x + 1, z + 1) && z < 164)) continue;
        // Past the edge of the court the hollow is open to the sky.
        if (level === COURT && !within(courtEdge, x + 1, z + 1)) continue;
        const y = (u: number, v: number) => Math.min(level - 0.6, ceiling(u, v) ?? c);
        const p = (u: number, v: number): Vec3 => [u, y(u, v), v];
        m.within([x, z], () => {
          m.face(
            [p(x, z), p(x + 2, z), p(x + 2, z + 2), p(x, z + 2)],
            // The plain bed that the floor lies on.
            0x4f4a63,
            [0.7 + 0.1 * roll(x, c, z)],
          );
          const edge = (a: Vec2, b: Vec2, nx: number, nz: number) => {
            const next = ceiling(x + 1 + nx * 2, z + 1 + nz * 2);
            const gone =
              level === COURT &&
              (inWell(x + 1 + nx * 2, z + 1 + nz * 2) ||
                !within(courtEdge, x + 1 + nx * 2, z + 1 + nz * 2));
            if (next !== null && !gone && Math.abs(next - c) < 2.2) return;
            m.face(
              [p(...a), [a[0], level + 0.02, a[1]], [b[0], level + 0.02, b[1]], p(...b)],
              tone.slate,
              [0.7, 0.95, 0.95, 0.7],
            );
          };
          edge([x, z], [x + 2, z], 0, -1);
          edge([x + 2, z + 2], [x, z + 2], 0, 1);
          edge([x, z + 2], [x, z], -1, 0);
          edge([x + 2, z], [x + 2, z + 2], 1, 0);
        });
      }
  }

  // Where the rock has fallen away under the edge of a floor, a wall goes down in front of it.
  for (const [seed, line, levels] of brinks)
    retaining(cut, () => line, {
      ...{ seed, levels, wide: [1.7, 3.4] },
      coping: {
        level: (levels.at(-1) ?? 0) + 0.13,
        back: seed === 61 ? 1.7 : 0.9,
        colour: tone.pale,
      },
      colour: (_, chance) => stones[Math.floor(chance * 3.99)] ?? tone.slate,
    });

  // The mouth of the channel, where it leaves the rock.
  pierced(cut, (u, y, v) => [174.6 - v, y, 103.5 + u], {
    ...{ half: 8.6, deep: 2.1, foot: -11.6, skirt: 0.3, seed: 5 },
    top: (u) => 24.6 + 0.16 * u + 0.02 * u * u,
    levels: [
      -11.6, -9, -6.5, -4, -1.6, 0.6, 2.4, 4.4, 6.2, 7.9, 9.8, 12, 14.4, 17, 19.6, 22.2, 24.2,
    ],
    ...{ wide: [2, 3.6], paints: stones },
    hidden: (_, y, front) => !front && y > 12.1 && y < 21.5,
    hole: {
      ...{ low: -11.6, high: 9.8, rim: true },
      wide: swept(5.7, 3.4, 9.8),
      aside: (y) => 1.9 * Math.max(0, (y - 3.4) / 6.4) ** 2,
    },
  });

  // A wall holds up the roof court, and is broken where the ways go through.
  for (const [from, to] of [
    [222, 266],
    [280, 300],
  ] as const) {
    const [middle, half] = [(from + to) / 2, (to - from) / 2];
    pierced(cut, (u, y, v) => [middle - u, y, 160.7 - v], {
      ...{ half, deep: 1.55, foot: 22.8, skirt: 0.5, seed: from },
      // It is highest beside the cutting.
      top: (u) => 34.9 + 1.5 * Math.max(0, (from < 270 ? -u : u) / half) ** 3,
      levels: [22.8, 24.9, 26.2, 27.8, 29.2, 31.1, 32.5, 34, 34.9],
      hidden: (_, y, front) => !front && y < 34.1,
      ...{ wide: [2, 4.4], paints: stones },
    });
  }
  // Walls of the open cutting down to the archive. They sweep up from the court to the roof.
  for (const s of [-1, 1])
    pierced(cut, (u, y, v) => [273 + s * (6.42 - v), y, 155.8 + u], {
      ...{ half: 9.9, deep: 1.48, foot: 11.2, skirt: 0, seed: 3 + s },
      top: (u) => {
        const t = Math.max(0, Math.min(1, (u + 7.6) / 12.5));
        return 25 + 10.6 * t * t * (3 - 2 * t);
      },
      levels: [11.2, 13, 14.9, 16.4, 18.4, 20, 21.8, 23.4, 24.6],
      hidden: (u, y, front) => !front && y < (u > 5 ? 34 : 24),
      ...{ wide: [1.6, 3.4], paints: stones },
    });

  cut.mark('city_ballast_spires');
  // Those in the front row stand on the brink.
  for (const fin of fins) raiseFin(cut, fin, PAVED, fin[1] < 20 ? -4.4 : -1.8);
  for (const fin of roofFins) raiseFin(cut, fin, ROOFED);
  cut.mark(null);
  for (const fin of drownedFins) {
    raiseFin(cut, fin, 0.6);
    const [x, z, long, deep, , yaw] = fin;
    // A terrace that has sunk, broken round the foot of the blade.
    const [c, k] = [Math.cos(yaw), Math.sin(yaw)];
    const tilt = 0.05 * Math.sin(x);
    pierced(cut, (u, y, v) => [x + u * c + v * k, y, z - u * k + v * c], {
      ...{ half: long + 3.2, deep: deep + 2.9, foot: -13.8, skirt: 0.9, seed: x },
      top: (u) => 0.35 + tilt * u,
      // The bed has been washed away beside some of them, down to the first courses.
      levels: [-19.6, -16.6, -13.8, -11, -8.6, -6.7, -4.4, -2.7, -1.1, 0.2],
      ...{ wide: [1.8, 3.6], paints: stones, head: tone.slate },
    });
  }
  cut.mark('city_load_vector_glyphs');
  carve(cut);
  cut.mark(null);
  cut.mark('city_transit_alcoves');
  for (const { at, turn } of alcoves) alcove(cut, at, turn, { backed: turn !== 0 });
  cut.mark(null);
  m.mark('city_first_stone');
  firstStone(m);
  m.mark(null);
  steps(m);
  for (const stair of stairs) {
    layBanks(m, stair, PAVED, (x, z) => inset(pavedEdge, x, z) > 0.9);
    layBanks(m, stair, ROOFED, (x, z) => inset(roofEdge, x, z) > 0.9);
  }
  const off = [m.build('city-courts', services), cut.build('city-fins', services, carved())];
  return () => {
    for (const release of off) release();
  };
}
