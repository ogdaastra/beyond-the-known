import type { Vec2, Vec3 } from '../../contracts';
import { hoop } from '../city/hoop';
import { among, corner, laid, rows } from '../city/laid';
import type { Mason } from '../city/mason';
import { beside, skin, strap, track, voussoirs, type Outline, type Track } from '../city/voussoirs';
import { court, vault } from './plan';
import { old, pick } from './stone';

const { abs, cos, exp, floor, hypot, max, PI, sin } = Math;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** The eight blades round the well. There is a gap on the north side, where the way goes down. */
const blades = [15.5, 13.2, 16.4, 12.4, 14.6, 16.8, 13.6, 15].map((high, i) => ({
  turn: ((i + 0.5) / 8) * 2 * PI - PI / 2,
  high,
  i,
}));
/** How far under the paving they stand, and where they part in two. */
const ROOT = 0.9;
const FORK = 0.54;

/** A long flint: thick in the middle, thin at both sides, with a flat face to the well. */
const flint: readonly Vec2[] = [
  [1, -0.16],
  [0.62, 0.5],
  [0.17, 0.62],
  [-0.17, 0.62],
  [-0.62, 0.5],
  [-1, -0.16],
  [-0.5, -0.9],
  [0.5, -0.9],
];

/**
 * A blade of cut stone that leans in over the well, and to one side like all the others, so that
 * together they close like the leaves of a shutter. Its head is split in two, and the parts end at
 * two heights: what one has over the fork is two to three of the other.
 */
function blade(m: Mason, { turn, high, i }: (typeof blades)[number]) {
  const [x, y, z] = court.at;
  const [ux, uz] = [cos(turn), sin(turn)];
  const lean = high / 5.4;
  const swirl = high * 0.17;
  /** Along the ring by `u`, out from the well by `v`, at a height. */
  const place = (u: number, v: number, up: number): Vec3 => [
    x + ux * (7.5 + v) - uz * u,
    y + up,
    z + uz * (7.5 + v) + ux * u,
  ];
  const run = (t: number): readonly [number, number] => [swirl * t ** 2.1, -lean * t ** 1.9];
  const width = (t: number) => 1.3 - 0.16 * t + 0.32 * exp(-max(0, t * high) / 0.55);
  const depth = (t: number) => 0.48 - 0.16 * t + 0.2 * exp(-max(0, t * high) / 0.55);
  /** One part of it, from one height to another. `shift` is where its middle lies across the blade. */
  const part = (from: number, to: number, shift: (t: number) => number): Track => {
    const n = 14;
    const points: Vec3[] = from <= 0 ? [place(0, 0, -ROOT)] : [];
    for (let k = 0; k <= n; k++) {
      const t = mix(from, to, k / n);
      const [u, v] = run(max(0, t));
      points.push(place(u + shift(t), v, t * high));
    }
    return track(points, [-ux, 0, -uz], (k) => 0.3 * mix(max(0, from), to, k) ** 2);
  };
  const paints = [0x586770, 0x63727a, 0x51606a, 0x6c7b80];
  const colour = (k: number) => paints[floor(pick(k, i, turn) * 4)] ?? old.slate;
  const cutting = (long: number, first: number, each: Vec2, seed: number) => {
    const cuts = [0, first];
    for (;;) {
      const next = (cuts.at(-1) ?? 0) + mix(each[0], each[1], pick(cuts.length, i, seed));
      if (next > long - each[0] * 0.7) break;
      cuts.push(next);
    }
    return [...cuts, long];
  };
  // The trunk. Its line is measured from the root, so heights are found from how far along it is.
  const trunk = part(0, FORK, () => 0);
  const body: Outline = (metres) => {
    const t = (FORK * max(0, metres - ROOT)) / (trunk.long - ROOT);
    const [w, d] = [width(t), depth(t)];
    return flint.map(([u, v]) => [u * w, v * d]);
  };
  voussoirs(m, trunk, body, {
    ...{ cuts: cutting(trunk.long, ROOT + 0.4 + 0.3 * pick(i, 1, 1), [1.6, 2.5], 1), colour },
  });
  // Two parts go on from there, and lean away from each other.
  const tall = i % 2 ? -1 : 1;
  for (const [side, share, end] of [
    [tall, 0.57, 1],
    [-tall, 0.38, FORK + ((1 - FORK) * 2) / 3],
  ] as const) {
    const wide = (t: number) => width(t) * share * (1 - 0.2 * ((t - FORK) / (end - FORK)) ** 1.6);
    const own = part(FORK - 0.012, end, (t) => {
      const on = max(0, t - FORK) * high;
      const seat = width(t) * (1 - share);
      return side * (seat + 0.012 * on ** 1.7);
    });
    const outline: Outline = (metres) => {
      const t = mix(FORK, end, metres / own.long);
      const [w, d] = [wide(t), depth(t) * 0.94];
      return flint.map(([u, v]) => [u * w, v * d]);
    };
    // The last stone of one of them was never found.
    const lost = i === 3 && side === tall;
    const long = own.long;
    const slant = 0.6 * tall;
    voussoirs(m, own, outline, {
      ...{ cuts: cutting(long, 0.9 + 0.5 * pick(i, side, 2), [1.5, 2.3], 3 + side), slant },
      ...(lost && { broken: true }),
      colour: (k) => colour(k + 7 + side),
    });
    if (lost || (side !== tall && i % 3 === 0)) continue;
    // A cap of metal on the slant of the head.
    const station = own.at(long);
    m.within([station.at[0], station.at[2]], () => {
      const flat = outline(long);
      const reach = max(...flat.map(([u]) => abs(u)));
      const ring = (k: number, on: number) =>
        flat.map(([u, v]) => beside(station, [u * k, v * k], on + (slant * u) / reach));
      const rings = [
        [ring(0.96, -0.14), 0.6],
        [ring(1.1, -0.12), 0.9],
        [ring(1.12, 0.04), 1.02],
        [ring(0.98, 0.09), 1.06],
      ] as const;
      rings.forEach(([far, light], k) => {
        const near = rings[k - 1];
        if (near) skin(m, near[0], far, old.alloy, [near[1], light]);
      });
      m.face(rings[3][0], old.bright, [1.05]);
    });
  }
  // A band under the fork holds it together, and a line of metal runs up to it.
  const at = trunk.long - 0.42;
  const tilt = i === 5 ? 0.24 : i === 2 ? -0.16 : 0;
  strap(m, trunk, body, { at, wide: 0.42, colour: old.alloy, tilt });
  strap(m, trunk, body, { ...{ at: at + 0.03, wide: 0.1, thick: 0.09, colour: old.bright, tilt } });
  const start = ROOT + 0.7 + 2.4 * pick(i, 6, 6) ** 2;
  const many = 6;
  m.chain(
    Array.from({ length: many + 1 }, (_, k) => {
      const metres = mix(start, at - 0.1, k / many);
      const v = 0.62 * depth((FORK * (metres - ROOT)) / (trunk.long - ROOT));
      return (
        [
          [-0.055, v - 0.04],
          [0.055, v - 0.04],
          [0.04, v + 0.02],
          [-0.04, v + 0.02],
        ] as const
      ).map((p) => beside(trunk.at(metres), p));
    }),
    () => old.alloy,
    { loose: true },
  );
}

/** Wedges of paving in three rings, that have sunk a little out of level. */
function paving(m: Mason) {
  const [x, y, z] = court.at;
  for (const [near, far, n] of [
    [2.75, 4.7, 9],
    [4.72, 6.8, 13],
    [6.82, 9.2, 19],
  ] as const) {
    const joint = (k: number) => ((k + 0.34 * (pick(k % n, near, 2) - 0.5)) / n) * 2 * PI;
    for (let i = 0; i < n; i++) {
      const chance = pick(i, near, 5);
      const [a, b] = [joint(i), joint(i + 1)];
      const [tu, tr] = [0.03 * (pick(i, near, 6) - 0.5), 0.03 * (pick(i, near, 7) - 0.5)];
      const middle = (near + far) / 2;
      hoop(
        m,
        (turn, out, up) => {
          const r = middle + out;
          const lift = up > 0 ? 0.04 * (chance - 0.5) + tu * (turn - a) * r + tr * out : 0;
          return [x + r * cos(turn), y - 0.3 + up + lift, z + r * sin(turn)];
        },
        {
          ...{ from: a + 0.012 / middle, to: b - 0.012 / middle, parts: 3 },
          ...{ thick: (far - near) / 2, wide: 0.3, bevel: 0.075 },
          colour: () => (chance > 0.7 ? old.mid : chance > 0.35 ? old.floor : 0x566265),
        },
      );
    }
  }
  // Mortar under it, out to the rock, so that nothing grows up between the stones.
  for (let i = 0; i < 24; i++) {
    const [a, b] = [i, i + 1].map((k) => (k / 24) * 2 * PI) as [number, number];
    const p = (r: number, turn: number): Vec3 => [x + r * cos(turn), y - 0.07, z + r * sin(turn)];
    m.face([p(2.6, a), p(2.6, b), p(9.5, b), p(9.5, a)], old.deep, [0.8], true);
  }
}

/** The round grating over the well, and the kerb that it lies in. */
function grating(m: Mason) {
  const [x, y, z] = court.at;
  const many = 13;
  for (let i = 0; i < many; i++) {
    const joint = (k: number) => ((k + 0.4 * (pick(k % many, 3, 3) - 0.5)) / many) * 2 * PI;
    const metal = i % 4 === 1;
    hoop(
      m,
      (turn, out, up) => [
        x + (2.52 + out) * cos(turn),
        y + 0.02 + up - 0.02 * pick(i, 5, 5),
        z + (2.52 + out) * sin(turn),
      ],
      {
        ...{ from: joint(i) + 0.005, to: joint(i + 1) - 0.005, parts: 3 },
        ...{ thick: 0.25, wide: 0.24, bevel: metal ? 0.1 : 0.17 },
        colour: () => (metal ? old.alloy : pick(i, 6, 6) > 0.5 ? old.pale : 0x7b8886),
      },
    );
  }
  // Slats across it, close enough to walk on, with the dark showing between them.
  for (let i = -7; i <= 7; i++) {
    const v = i * 0.31;
    const half = Math.sqrt(max(0, 2.32 ** 2 - v * v));
    if (half > 0.3)
      m.block([x, y + 0.05, z + v], [half, 0.07, 0.075], i % 2 ? old.alloy : 0x8c6a4c, {
        bevel: 0.025,
      });
  }
  for (const v of [-1.2, 1.2]) m.block([x + v, y - 0.09, z], [0.09, 0.08, 1.95], old.deep);
}

/** The bottom of the shaft: paving, blades of stone that close over it, and the grating over the well. */
export function buildCourt(m: Mason) {
  paving(m);
  m.mark('basin_subterranean_hum');
  grating(m);
  m.mark('basin_split_blade_arches');
  for (const each of blades) blade(m, each);
  m.mark(null);
}

/** The room at the foot of the well, and the lining of the well from the court down to the water. */
export function buildVault(m: Mason) {
  const [x, y, z] = vault.at;
  for (let i = 0; i < 17; i++) {
    const chance = pick(i, 7, 7);
    const joint = (k: number) => ((k + 0.4 * (pick(k % 17, 1, 7) - 0.5)) / 17) * 2 * PI;
    hoop(
      m,
      (turn, out, up) => [
        x + (3.5 + out) * cos(turn),
        y - 0.05 + up + 0.05 * (chance - 0.5),
        z + (3.5 + out) * sin(turn),
      ],
      {
        ...{ from: joint(i) + 0.004, to: joint(i + 1) - 0.004, parts: 2 },
        ...{ thick: 0.95, wide: 0.2, bevel: 0.1 },
        colour: () => (chance > 0.7 ? old.pale : chance > 0.35 ? old.floor : 0x566265),
      },
    );
  }
  // Ribs come up the walls and meet round the mouth above.
  for (let i = 0; i < 8; i++) {
    const a = ((i + 0.5 + 0.08 * (pick(i, 1, 9) - 0.5)) / 8) * 2 * PI;
    const points = Array.from({ length: 13 }, (_, k): Vec3 => {
      const t = k / 12;
      const r = 5.75 - 3.12 * (1 - cos((t * PI) / 2)) ** 1.15;
      return [x + r * cos(a), y - 0.4 + 6.45 * sin((t * PI) / 2) ** 0.92, z + r * sin(a)];
    });
    const way = track(points, [-sin(a), 0, cos(a)]);
    const outline: Outline = (metres) => {
      const k = 1 - 0.28 * (metres / way.long) + 0.3 * exp(-max(0, metres - 0.4) / 0.4);
      return (
        [
          [0.34, -0.2],
          [0.34, 0.2],
          [0.06, 0.4],
          [-0.3, 0.34],
          [-0.3, -0.34],
          [0.06, -0.4],
        ] as const
      ).map(([u, v]) => [u * k, v * k]);
    };
    const cuts = [0];
    while ((cuts.at(-1) ?? 0) < way.long - 1.7)
      cuts.push((cuts.at(-1) ?? 0) + 1 + 0.55 * pick(cuts.length, i, 4));
    voussoirs(m, way, outline, {
      ...{ cuts: [...cuts, way.long], bends: 0 },
      colour: (k) => [0x586770, 0x63727a, old.slate][floor(pick(k, i, 3) * 3)] ?? old.slate,
    });
  }
  // They meet in a ring of tall stones, round the mouth.
  for (let i = 0; i < 8; i++) {
    const chance = pick(i, 8, 8);
    hoop(
      m,
      (turn, out, up) => {
        const r = court.well + 0.33 + out * (up < 0 ? 1.25 : 1);
        return [x + r * cos(turn), y + 6.42 + up + (up < 0 ? 0.1 * chance : 0), z + r * sin(turn)];
      },
      {
        ...{ from: (i / 8) * 2 * PI + 0.004, to: ((i + 1) / 8) * 2 * PI - 0.004, parts: 3 },
        ...{ thick: 0.21, wide: 0.98, bevel: 0.2 },
        colour: () => (chance > 0.5 ? 0x63727a : 0x6c7b80),
      },
    );
  }
  // Mortar between that ring and the lining inside of it.
  for (let i = 0; i < 24; i++) {
    const [a, b] = [i, i + 1].map((n) => (n / 24) * 2 * PI) as [number, number];
    const p = (r: number, turn: number): Vec3 => [x + r * cos(turn), y + 5.66, z + r * sin(turn)];
    m.face([p(2.2, a), p(2.6, a), p(2.6, b), p(2.2, b)], old.deep, [0.8], true);
  }
  // The well goes on up to the court as a smooth tube, and down to the water under the dock.
  const lining = (r: number, levels: readonly number[], from: number, to: number) => {
    laid(
      m,
      (s, up, out) => {
        const a = s / r;
        return [x + (r - out) * cos(a), y + up, z + (r - out) * sin(a)];
      },
      {
        ...{ from: from * r, to: to * r, ring: to - from > 6.2, wide: [1.8, 3.6], proud: 0.02 },
        ...{ deep: 0.035, seed: 4 },
        rows: rows(...levels),
        bends: (a, b) => among(corner(0, 2 * PI * r, 18), a, b),
        colour: (_, chance) => (chance > 0.6 ? old.slate : chance > 0.25 ? old.mid : 0x54636c),
      },
    );
  };
  // Under the floor the rock comes closer. The way through to the dock leaves at the bottom.
  const open = Math.acos(0.62);
  lining(court.well - 0.04, [-9.6, -8.3, -6.8, -5.5], -0.6 + open, -0.6 + 2 * PI - open);
  lining(court.well - 0.04, [-5.5, -4.2, -2.6, -1.2], 0, 2 * PI);
  // Stones round that way fill the crack between the lining and the rock.
  const wide = open * court.well;
  const round = 0.7;
  const line: [across: number, up: number, turn: number][] = [];
  for (const side of [-1, 1]) {
    const half: typeof line = [[side * wide, -9.8, 0]];
    for (const up of [-8.5, -7.3]) half.push([side * wide, up, 0]);
    for (let k = 0; k <= 4; k++) {
      const turn = (k / 4) * (PI / 2);
      half.push([
        side * (wide - round * (1 - cos(turn))),
        -5.55 - round * (1 - sin(turn)),
        side * turn,
      ]);
    }
    line.push(...(side < 0 ? half : half.reverse()));
  }
  line.slice(1).forEach((b, i) => {
    const a = line[i];
    if (!a || hypot(b[0] - a[0], b[1] - a[1]) < 0.05) return;
    const long = hypot(b[0] - a[0], b[1] - a[1]);
    const cut = ([across, up, turn]: (typeof line)[number], shift: number) => {
      const t = shift / long;
      const [s, h] = [across + (b[0] - a[0]) * t, up + (b[1] - a[1]) * t];
      // Out of the opening, which is sideways at the jambs and up at the top.
      const [ox, oy] = [cos(turn) * (across < 0 ? -1 : 1), abs(sin(turn))];
      return [
        [-0.05, 2.16],
        [0.8, 2.16],
        [0.8, 3.05],
        [-0.05, 3.05],
      ].map(([off = 0, r = 0]): Vec3 => {
        const angle = -0.6 + (s + ox * off) / court.well;
        return [x + r * cos(angle), y + h + oy * off, z + r * sin(angle)];
      });
    };
    const chance = pick(i, 3, 5);
    m.chain([cut(a, 0.008), cut(b, -0.008)], () => (chance > 0.5 ? 0x63727a : 0x6c7b80));
  });
  const top = court.at[1] - y - 0.2;
  lining(court.well - 0.02, [5.64, 6.6, 7.9, 9.1, top], 0, 2 * PI);
}
