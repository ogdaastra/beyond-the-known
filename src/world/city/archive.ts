import type { Vec2, Vec3 } from '../../contracts';
import { corner, laid, among, type Gap, type Row } from './laid';
import { carved, Mason, roll, stone, tone, type CityServices } from './mason';
import { buildNave } from './nave';
import { pierced } from './pierced';
import { archive } from './plan';

const { floor, vault } = archive;
const { cos, exp, max, min, PI, sin } = Math;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** Where each thing in the archive stands, for the records and for whoever reads them. */
export const archiveSites = {
  racks: [255.6, floor, 173] as Vec3,
  strata: [278, floor, 193.6] as Vec3,
  sounding: [296, floor, 184] as Vec3,
  deepest: [286, floor, 214] as Vec3,
  seal: [265.9, floor, vault.door] as Vec3,
  ledger: [258, floor, 214.5] as Vec3,
} as const;

/** An outline with corners that are cut off, half as wide and as deep as this. */
const cut = (a: number, b: number): readonly Vec2[] => {
  const c = min(a, b) * 0.4;
  return [
    [a, c - b],
    [a, b - c],
    [a - c, b],
    [c - a, b],
    [-a, b - c],
    [-a, c - b],
    [c - a, -b],
    [a - c, -b],
  ];
};

/**
 * Stone cylinders lying between two cheeks that curl over them like the bow of a boat. Each one is
 * dark for a hand's length, and pale at the end.
 */
function rack(m: Mason, [x, y, z]: Vec3, turn: number, seed: number) {
  const [c, k] = [cos(turn), sin(turn)];
  const at = (u: number, h: number, v: number): Vec3 => [
    x + u * c + v * k,
    y + h,
    z - u * k + v * c,
  ];
  /** How far out it comes at this height. */
  const front = (h: number) => 0.56 + 0.34 * exp(-h / 0.45) + 0.42 * (h / 3.9) ** 5;
  const high = 3.9;
  for (const side of [-1, 1])
    m.chain(
      [0, 0.45, 1.1, 2, 2.8, 3.4, high].map((h) => {
        const [a, b] = [-1.3, front(h)];
        const lean = side * (1.98 + 0.05 * (h / high) ** 2);
        return cut((b - a) / 2, 0.14).map(([u, v]) => at((a + b) / 2 + u, h, lean + v));
      }),
      (part) => (part % 2 ? 0x6f6884 : 0x7a738e),
    );
  // What lies behind them.
  m.face(
    [at(-0.55, 0, 1.95), at(-0.55, 0, -1.95), at(-0.55, high, -1.95), at(-0.55, high, 1.95)],
    tone.deep,
  );
  m.chain(
    [-2.16, -1.2, 0, 1.2, 2.16].map((v) => {
      const lift = high + 0.05 - 0.13 * (v / 2.16) ** 2;
      return cut(1.18, 0.17).map(([u, h]) => at(-0.16 + u, lift + h, v));
    }),
    () => 0x9790a6,
  );
  const sides = 8;
  for (let shelf = 0; shelf < 5; shelf++) {
    const h = 0.24 + shelf * 0.7;
    // Each has sagged a little under what lies on it.
    const sag = (v: number) => -0.05 * (1 - (v / 1.9) ** 2);
    m.chain(
      [-1.9, 0, 1.9].map((v) =>
        [
          [-0.55, -0.06],
          [0.5, -0.06],
          [0.5, 0.05],
          [-0.55, 0.05],
        ].map(([u = 0, up = 0]) => at(u, h + sag(v) + up, v)),
      ),
      () => 0x8c849c,
    );
    for (let i = 0; i < 8; i++) {
      const pick = roll(seed * 3.1, shelf * 7.3, i * 1.7);
      if (pick < 0.13) continue;
      const v = -1.6 + i * 0.457 + 0.04 * (pick - 0.5);
      const r = 0.16 + 0.03 * roll(i, seed, shelf);
      const lift = h + 0.05 + sag(v) + r;
      const out = 0.42 + 0.16 * roll(shelf, i, seed);
      const ring = (u: number, by: number) =>
        Array.from({ length: sides }, (_, n) => {
          const a = ((n + 0.5) * 2 * PI) / sides;
          return at(u, lift + by * sin(a), v + by * cos(a));
        });
      const split = out - 0.18 - 0.2 * pick;
      const rings = [ring(-0.4, r), ring(split, r), ring(split + 0.07, r), ring(out, r - 0.01)];
      const paint = [pick > 0.5 ? tone.basalt : 0x474257, 0x8d6a5c, tone.bone];
      m.within([x, z], () => {
        rings.forEach((far, n) => {
          const near = rings[n - 1];
          if (!near) return;
          for (let e = 0; e < sides; e++) {
            const f = (e + 1) % sides;
            const [a, b, p, q] = [near[e], near[f], far[f], far[e]];
            if (a && b && p && q) m.outward([a, b, p, q], at(split, lift, v), paint[n - 1] ?? 0);
          }
        });
        m.outward([...ring(out, r - 0.01)], at(0, lift, v), tone.bone, 1.05);
        // What is written about it.
        const label: readonly Vec2[] = [
          [-0.06, -0.035],
          [0.06, -0.035],
          [0.06, 0.035],
          [-0.06, 0.035],
        ];
        m.outward(
          label.map(([a, b]) => at(0.506, h + sag(v) - 0.005 + b, v + a)),
          at(0, h, v),
          tone.alloy,
          1,
          true,
        );
      });
    }
  }
}

/**
 * The open wall: bare rock at the foot, and five layers of stone on it, each dressed by other hands.
 * Every layer ends a little before the one under it, so that all of their worn tops can be seen.
 */
function strata(m: Mason) {
  const z = archiveSites.strata[2] + 2.6;
  const west = 271.9;
  pierced(m, (u, y, v) => [278.9 + u, y + 0.22 * sin(u * 1.9) * max(0, y - floor), z - v], {
    ...{ half: 7.5, deep: 1.72, foot: floor - 0.4, skirt: 0.35, seed: 3 },
    top: (u) => floor + 1.75 + 0.1 * sin(u * 2.3),
    levels: [floor - 0.4, floor + 0.7, floor + 1.75],
    ...{ wide: [1, 2.9], paints: [tone.basalt, 0x393548, 0x443f55], head: 0x393548 },
  });
  const layers = [
    { rise: 2.1, rows: 1, wide: [2.4, 3.6], end: 285.3, colour: 0x5a536b },
    { rise: 1.6, rows: 2, wide: [1.1, 1.9], end: 284.5, colour: 0x7b6871 },
    { rise: 1.9, rows: 1, wide: [1.7, 2.6], end: 283.3, colour: 0x7f7992 },
    { rise: 1.3, rows: 2, wide: [1.6, 3], end: 281.8, colour: 0x978b84 },
    { rise: 1.8, rows: 1, wide: [3, 4.4], end: 279.8, colour: 0xa39cae },
  ] as const;
  let level = floor + 1.7;
  for (const [i, { rise, rows, wide, end, colour }] of layers.entries()) {
    const base = level;
    // The lowest one fills the hollows in the rock.
    const down = i ? 0 : 0.75;
    const [middle, half] = [(west + end) / 2, (end - west) / 2];
    pierced(m, (u, y, v) => [middle + u, y, z - v], {
      ...{
        half,
        deep: 1.5 - i * 0.05,
        foot: base - down,
        skirt: 0,
        seed: i + 11,
        wide,
        head: colour,
      },
      // Walked on until it was worn.
      top: (u) => base + rise - 0.07 * max(0, u / half) ** 2,
      levels: Array.from({ length: rows + 1 }, (_, k) => base + (k ? (rise * k) / rows : -down)),
      paints: [colour - 0x080808, colour, colour + 0x060606],
    });
    level += rise - 0.02;
  }
}

/** The sounding spire stands in rings of stone, under the longest slot. */
function spire(m: Mason) {
  const [x, , z] = archiveSites.sounding;
  for (const [r, low, high, colour] of [
    [2.3, 0, 0.24, 0x857e98],
    [1.6, 0.24, 0.46, 0x9790a6],
  ] as const) {
    const ring = (by: number, y: number) =>
      Array.from({ length: 24 }, (_, i): Vec3 => {
        const a = (i * PI) / 12;
        return [x + by * cos(a), floor + y, z - by * sin(a)];
      });
    m.loft([ring(r, low), ring(r, high - 0.05), ring(r - 0.06, high)], [colour]);
  }
  /** It bends a little, the way that the towers do. */
  const line = (h: number): Vec2 => [x + 0.5 * (h / 10.4) ** 2, z];
  const around = (h: number, r: number, slant = 0) =>
    Array.from({ length: 10 }, (_, i): Vec3 => {
      const a = (i * PI) / 5;
      const [px, pz] = line(h);
      return [px + r * cos(a), floor + h + slant * cos(a), pz - r * 0.62 * sin(a)];
    });
  m.chain(
    [
      [0.4, 0.66],
      [0.9, 0.52],
      [1.7, 0.44],
    ].map(([h = 0, r = 0]) => around(h, r)),
    () => 0x7a738e,
  );
  m.chain(
    [1.7, 3, 4.8, 6.8, 8.8, 10.3].map((h) => around(h, 0.36 - 0.015 * h, h > 10 ? 0.2 : 0)),
    () => tone.alloy,
  );
  for (const [h, r] of [
    [3.1, 1.25],
    [4.6, 1],
    [6.1, 0.76],
    [7.6, 0.54],
  ] as const) {
    const [px, pz] = line(h);
    const p = (k: number): Vec3 => [
      px + r * cos((k * PI) / 12),
      floor + h + 0.1 * r * cos((k * PI) / 12),
      pz + r * sin((k * PI) / 12),
    ];
    for (let i = 0; i < 24; i++) m.rod(p(i), p(i + 1), 0.045, tone.bright, { sides: 5 });
    m.rod(p(0), p(12), 0.03, tone.bright, { sides: 4 });
  }
}

/** The longest core hangs upright between two ribs. Its lower end lets the light through. */
function deepest(m: Mason, glow: Mason) {
  const [x, , z] = archiveSites.deepest;
  pierced(m, (u, y, v) => [x + u, y, z + 0.25 - v], {
    ...{ half: 1.9, deep: 1.15, foot: floor - 0.1, skirt: 0.16, seed: 4 },
    ...{ top: () => floor + 0.56, levels: [floor - 0.1, floor + 0.56], wide: [1.3, 2.2] },
    paints: [0x7a738e, 0x857e98],
  });
  for (const side of [-1, 1])
    m.chain(
      Array.from({ length: 12 }, (_, i) => {
        const t = i / 11;
        // They stand apart at the foot, and lean over to hold it at the top.
        const y = floor + 0.5 + 9.75 * sin(t * PI * 0.5) ** 0.9;
        const off = side * mix(1.45, 0.12, t ** 3.2);
        const half = mix(0.3, 0.17, t);
        return cut(half, half * 1.25).map(([a, b]): Vec3 => [
          x + off + a,
          y + a * side * -1.1 * t ** 3,
          z + 0.62 - 0.3 * t + b,
        ]);
      }),
      (part) => (part % 3 ? 0x6f6884 : 0x7a738e),
    );
  const bands = [
    [9.8, 7.9, tone.basalt],
    [7.9, 5.2, 0x3d394c],
    [5.2, 3.1, tone.basalt],
    [3.1, 2.9, 0x8d6a5c],
  ] as const;
  for (const [a, b, colour] of bands)
    m.rod([x, floor + b, z], [x, floor + a, z], 0.36, colour, { sides: 14, loose: false });
  // Bands of metal hold it, and reach back to the ribs.
  for (const h of [4, 6.6, 8.8]) {
    const ring = (r: number, y: number) =>
      Array.from({ length: 14 }, (_, i): Vec3 => {
        const a = (i * PI) / 7;
        return [x + r * cos(a), floor + h + y, z - r * sin(a)];
      });
    m.loft([ring(0.42, -0.07), ring(0.42, 0.07)], [tone.alloy]);
    const t = (Math.asin(((h - 0.5) / 9.75) ** (1 / 0.9)) * 2) / PI;
    const off = mix(1.45, 0.12, t ** 3.2);
    for (const side of [-1, 1])
      m.rod(
        [x + side * 0.36, floor + h, z + 0.1],
        [x + side * off, floor + h, z + 0.62 - 0.3 * t],
        0.05,
        tone.alloy,
      );
  }
  glow.rod([x, floor + 0.85, z], [x, floor + 2.9, z], 0.35, 0xffdcc0, { sides: 14 });
  glow.rod([x, floor + 0.6, z], [x, floor + 0.85, z], 0.2, 0xffc9a0, { sides: 14 });
}

const HIGH = 6.4;
/** The inner room, and nothing in the walls of it but the door. */
function inner(m: Mason) {
  const [, vz0] = vault.min;
  const [vx1, vz1] = vault.max;
  const west = vault.min[0];
  const turn = 2.6;
  /** Along its wall from the west, round the corner and on to the south, so far outside of it. */
  const [first, bend] = [vx1 - west - turn, (turn * PI) / 2];
  const long = first + bend + vz1 - vz0 - turn;
  const on = (s: number, off: number): Vec2 => {
    if (s <= first) return [west + s, vz0 - off];
    if (s >= first + bend) return [vx1 + off, vz0 + turn + s - first - bend];
    const a = ((s - first) / bend) * (PI / 2);
    return [vx1 - turn + (turn + off) * sin(a), vz0 + turn - (turn + off) * cos(a)];
  };
  const corners = corner(first, bend, 5);
  const door = first + bend + vault.door - vz0 - turn;
  const gaps: Gap[] = [{ from: door - 1.82, to: door + 1.82, low: -1, high: 4.2 }];
  const rows = [-0.2, 1.1, 2.5, 4.2, 5.4, HIGH + 0.1]
    .map((high, i, own): Row => ({ low: own[i - 1] ?? 0, high }))
    .slice(1);
  for (const side of [1, -1])
    laid(
      m,
      (s, up, out) => {
        const [x, z] = on(side > 0 ? long - s : s, side * (0.5 + out));
        return [x, floor + up, z];
      },
      {
        ...{ from: 0, to: long, rows, wide: [1.6, 3.2], seed: 40 + side, lost: 0 },
        gaps:
          side > 0
            ? gaps.map((gap) => ({ ...gap, from: long - gap.to, to: long - gap.from }))
            : gaps,
        bends: (a, b) => among(side > 0 ? corners.map((s) => long - s).reverse() : corners, a, b),
        colour: (_, chance) => [0x8c849c, 0x857e98, 0x9790a6][Math.floor(chance * 3)] ?? tone.pale,
      },
    );
  // The door goes into a slot on one side of it, and everything else round it is shut.
  const jamb = (x: number, half: number, side: number) => {
    m.block([x, floor + 2.05, vault.door + side * 1.92], [half, 2.15, 0.19], 0x7a738e, {
      bevel: 0.02,
    });
  };
  jamb(vx1 + 0.47, 0.1, -1);
  jamb(vx1 - 0.35, 0.2, -1);
  jamb(vx1 + 0.01, 0.56, 1);
  m.block([vx1 + 0.01, floor + 4.22, vault.door], [0.56, 0.2, 2.1], 0x7a738e, { bevel: 0.02 });
  // One lid over all of it, round at the corner and highest over the door.
  const edge = (off: number, y: number, lift: number): Vec3[] => {
    const line = [0, ...corners, door - 1.9, door + 1.9, long].map((s) => on(s, off));
    return [...line, [west, vz1] as Vec2].map(([x, z], i): Vec3 => {
      const over = i === line.length ? 0 : lift * max(0, 1 - Math.abs(z - vault.door) / 9);
      return [x, floor + y + over, z];
    });
  };
  m.loft(
    [edge(0.95, HIGH, 0), edge(1.05, HIGH + 0.22, 0.1), edge(0.8, HIGH + 0.5, 0.35)],
    [0x9790a6],
  );

  m.mark('city_archive_closure_seal');
  // One bent piece of metal holds the door shut.
  const bow: Vec2[] = [[-1.95, 0]];
  for (let i = 0; i <= 6; i++) {
    const a = (i / 6) * (PI / 2);
    bow.push([-1.95 + 0.7 * (1 - cos(a)), 3.75 + 0.6 * sin(a)]);
  }
  for (const [u, y] of [...bow].reverse()) bow.push([-u, y]);
  const heart: Vec2 = [0, 2.2];
  m.chain(
    bow.map(([u, y]) => {
      const run = Math.hypot(u - heart[0], y - heart[1]);
      const [a, b] = y < 3.75 ? [Math.sign(u), 0] : [(u - heart[0]) / run, (y - heart[1]) / run];
      return [
        [-0.13, 0.42],
        [0.13, 0.42],
        [0.13, 0.66],
        [-0.13, 0.72],
      ].map(([r = 0, out = 0]): Vec3 => [vx1 + out, floor + y + b * r, vault.door + u + a * r]);
    }),
    () => tone.alloy,
  );
  m.mark(null);
}

/** Plates in a row, each lower than the one before, and the last one resting on a disc. */
function ledger(m: Mason) {
  const [x, , z] = archiveSites.ledger;
  const ring = (r: number, y: number) =>
    Array.from({ length: 24 }, (_, i): Vec3 => {
      const a = (i * PI) / 12;
      return [x - 4 + r * cos(a), floor + y, z - r * sin(a)];
    });
  m.loft([ring(1.5, 0), ring(1.5, 0.34), ring(1.42, 0.42)], [0x9790a6]);
  for (let i = 0; i < 9; i++) {
    const y = floor + 5.2 - i * 0.58;
    const at = x + 3.2 - i * 0.86;
    // Thin leaves that hang a little hollow.
    m.chain(
      [-0.95, -0.45, 0.45, 0.95].map((v) => {
        const lift = 0.09 * (v / 0.95) ** 2;
        return [
          [-0.36, -0.02],
          [0.36, -0.02],
          [0.36, 0.02],
          [-0.36, 0.02],
        ].map(([u = 0, h = 0]): Vec3 => [at + u, y + lift + h, z + v]);
      }),
      () => (i % 2 ? tone.bright : tone.alloy),
    );
    for (const side of [-1, 1])
      m.rod([at, y + 0.06, z + side * 0.8], [at, floor + HIGH, z + side * 0.8], 0.018, tone.alloy, {
        sides: 4,
      });
  }
  for (const side of [-1, 1]) {
    pierced(m, (u, y, v) => [x + u, y, z + side * 4.6 - v], {
      ...{ half: 3.6, deep: 0.72, foot: floor - 0.1, skirt: 0.14, seed: side + 6 },
      top: (u) => floor + 1.1 + 0.16 * max(0, (-u / 3.6) ** 3),
      ...{ levels: [floor - 0.1, floor + 1.1], wide: [1.4, 2.4], paints: [0x7a738e, 0x857e98] },
    });
    for (let i = 0; i < 6; i++)
      m.block([x - 2.4 + i * 1.02, floor + 1.17, z + side * 4.6], [0.34, 0.05, 0.42], tone.alloy);
  }
}

export function buildArchive(services: CityServices): () => void {
  const m = new Mason();
  const plain = new Mason();
  const glow = new Mason();
  plain.floor(archive.min, archive.max, floor + 0.1, () => true, {
    colours: [0x6b647e, 0x767088, 0x625b76],
  });
  buildNave(m);

  m.mark('city_shallow_basalt_cores');
  for (const [i, z] of [170.4, 174.8, 179.2].entries()) rack(m, [253.4, floor + 0.1, z], 0, i + 1);
  for (const [i, x] of [293.4, 297.8, 302.2].entries())
    rack(m, [x, floor + 0.1, 220.7], PI / 2, i + 11);
  for (const [i, z] of [170.4, 174.8, 197.4, 201.8].entries())
    rack(m, [306.7, floor + 0.1, z], PI, i + 21);
  for (const [i, x] of [260.6, 265, 284].entries())
    rack(m, [x, floor + 0.1, 167.3], -PI / 2, i + 31);

  m.mark('city_layered_masonry_blanket');
  strata(m);
  m.mark('city_deep_void_sounding');
  spire(m);
  m.mark('city_pre_basalt_crystal_core');
  glow.mark('city_pre_basalt_crystal_core');
  deepest(m, glow);
  m.mark(null);
  inner(m);
  m.mark('city_vault_ledger');
  ledger(m);

  const off = [
    m.build('city-archive', services, carved()),
    plain.build('city-archive-floor', services),
    glow.build('city-archive-core', services, stone(0xc98f63)),
  ];
  return () => {
    for (const release of off) release();
  };
}
