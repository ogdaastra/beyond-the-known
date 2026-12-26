import type { Vec3 } from '../../contracts';
import { pick } from '../basin/stone';
import { among, corner, laid, rows } from '../city/laid';
import { tone, type Mason } from '../city/mason';
import { relief } from '../city/relief';
import { put } from '../city/stands';
import { beside, track, voussoirs, type Outline } from '../city/voussoirs';
import { marks, type Mark } from '../marks';

const { atan2, cos, exp, floor, max, min, PI, sin } = Math;
const wet = { deep: 0x1f3b49, mass: 0x2f5463, face: 0x3f6d78 } as const;

/** Both pictures look towards the middle of the bench. */
const inward = ([x, , z]: Vec3) => atan2(-x, -224 - z);

/**
 * Two courses of stone, and between them a band of metal that nothing has settled on. The upper one
 * has come away at one end, and the band goes on without it.
 */
function seam(m: Mason) {
  const at: Vec3 = [-16, -15, -192];
  const line = (from: number, to: number, up: number) =>
    track(
      Array.from({ length: 15 }, (_, i) => {
        const u = from + ((to - from) * i) / 14;
        return put(at, 0.35, u, up - 0.1 * max(0, -u - 1.6) ** 1.6, 0.55 * sin(u * 0.62));
      }),
      [0, 1, 0],
    );
  /** Swollen a little, with its upper or its lower edges rounded off. */
  const stone =
    (deep: number, high: number, soft: number): Outline =>
    () => [
      [deep * 0.9, -high],
      [deep, -high * 0.35],
      [deep, high * 0.5],
      [deep - soft, high],
      [soft - deep, high],
      [-deep, high * 0.5],
      [-deep, -high * 0.35],
      [-deep * 0.9, -high],
    ];
  const paints = [0x5a6d78, 0x4b5f6b, 0x647883, 0x546873];
  const cut = (from: number, to: number, seed: number) => {
    const cuts = [0];
    for (let on = 0; on < to - from - 1.5;) cuts.push((on += 1.25 + 0.9 * pick(on, seed, 1)));
    return [...cuts.slice(0, -1), to - from];
  };
  const [low, high] = [line(-3.7, 3.5, 0.26), line(-3.5, 1.9, 1.67)];
  voussoirs(m, low, stone(0.66, 0.58, 0.05), {
    ...{ cuts: cut(0, low.long, 1), bends: 3, colour: (i) => paints[i % 4] ?? wet.mass },
  });
  voussoirs(m, high, stone(0.6, 0.45, 0.22), {
    ...{ cuts: cut(0, high.long, 2), bends: 3, colour: (i) => paints[(i + 2) % 4] ?? wet.face },
    broken: true,
  });
  const band = line(-3.62, 3.62, 1.03);
  const parts = 20;
  m.chain(
    Array.from({ length: parts + 1 }, (_, i): Vec3[] => {
      const on = (band.long * i) / parts;
      // Where nothing holds it down any more, it has bent up.
      const free = max(0, on / band.long - 0.8) * 5;
      const station = band.at(on);
      const lift = station.v[1] * 0.34 * free ** 2;
      return (
        [
          [0.69, -0.19],
          [0.72, -0.12],
          [0.72, 0.12],
          [0.69, 0.19],
          [-0.69, 0.19],
          [-0.72, 0.12],
          [-0.72, -0.12],
          [-0.69, -0.19],
        ] as const
      ).map(([u, v]) => beside(station, [u, v + lift]));
    }),
    () => tone.bright,
  );
}

/** Chevrons that point down, and two bands of waves: broad below, and narrow above. */
function waves(m: Mason) {
  const at: Vec3 = [14, -24, -218];
  relief(m, at, inward(at), { wide: 3, high: 2.5, stone: wet.mass }, ({ line, wave }) => {
    for (const u of [-0.9, 0, 0.9])
      for (const v of [-0.78, -0.95])
        line([
          [u - 0.24, v + 0.16],
          [u, v],
          [u + 0.24, v + 0.16],
        ]);
    for (const v of [-0.3, 0]) wave(-1.25, 1.25, (u) => v + 0.12 * sin(u * 5));
    for (const v of [0.36, 0.5, 0.64]) wave(-1.25, 1.25, (u) => v + 0.035 * sin(u * 16), tone.pale);
    line(
      [
        [-1.25, 0.86],
        [1.25, 0.86],
      ],
      tone.pale,
    );
  });
}

/** A line straight down, and arcs that leave it on both sides. */
function branches(m: Mason) {
  const at: Vec3 = [24, -20.67, -214];
  relief(m, at, inward(at), { wide: 2.8, high: 2.7, stone: wet.deep }, ({ line }) => {
    line(
      [
        [0, 1.1],
        [0, -1.1],
      ],
      tone.bright,
      0.08,
    );
    for (const s of [-1, 1])
      for (let i = 0; i < 4; i++)
        line(
          Array.from({ length: 9 }, (_, k) => {
            const a = (k * PI) / 16;
            const r = 0.36 + 0.24 * i;
            return [s * r * sin(a), 0.8 - r * (1 - cos(a)) - 0.42 * i] as const;
          }),
          i % 2 ? tone.pale : tone.bright,
        );
    for (const s of [-1, 1])
      line([
        [s * 1.15, 0.5],
        [s * 1.15, -1],
      ]);
  });
}

/**
 * One seat, four times over. Whoever stands in one picture sits in the next, and the cord that they
 * hold between them runs from one edge of the stone to the other.
 */
function handover(m: Mason) {
  const at: Vec3 = [-20, -12.3, -177];
  const row: readonly Mark[] = ['ring', 'wedge', 'square', 'hook', 'fork'];
  const size = { wide: 4, high: 2, stone: wet.mass };
  relief(m, at, 0.7, size, ({ line }) => {
    const head = (mark: Mark | undefined, u: number, v: number) => {
      for (const stroke of mark ? marks[mark] : [])
        line(
          stroke.map(([a, b]) => [u + 0.095 * a, v + 0.095 * b] as const),
          tone.bone,
          0.032,
        );
    };
    for (let i = 0; i < 4; i++) {
      const u = -1.38 + i * 0.92;
      // The seat, and somebody in it with a hand on the cord.
      line(
        [
          [u - 0.34, 0.02],
          [u - 0.34, -0.42],
          [u - 0.1, -0.42],
          [u - 0.1, -0.7],
        ],
        tone.alloy,
        0.05,
      );
      line(
        [
          [u - 0.25, 0.12],
          [u - 0.25, -0.35],
          [u, -0.35],
          [u, -0.7],
          [u + 0.07, -0.7],
        ],
        undefined,
        0.045,
      );
      line(
        [
          [u - 0.25, 0.04],
          [u - 0.06, -0.13],
        ],
        undefined,
        0.036,
      );
      head(row[i], u - 0.25, 0.24);
      // The next one, who has come to take over.
      line(
        [
          [u + 0.14, -0.7],
          [u + 0.21, -0.7],
          [u + 0.23, 0.32],
        ],
        undefined,
        0.045,
      );
      line(
        [
          [u + 0.23, 0.2],
          [u + 0.06, -0.09],
        ],
        undefined,
        0.036,
      );
      head(row[i + 1], u + 0.23, 0.45);
    }
    // It hangs a little between the pairs, and never as far as the ground.
    line(
      Array.from({ length: 41 }, (_, k) => {
        const u = -1.9 + k * 0.095;
        return [u, -0.18 + 0.075 * cos(((u + 1.38) / 0.92) * 2 * PI)] as const;
      }),
      tone.bright,
      0.04,
    );
  });
}

/** A stone like a horn, narrow in the middle, with a slot in it no wider than a hand. */
function slot(m: Mason) {
  const at: Vec3 = [-32, -13, -194];
  const turn = 0.6;
  const tall = 3.3;
  const size = (up: number) =>
    0.7 + 0.76 * exp(-max(0, up) / 0.42) + 0.74 * max(0, up / tall) ** 2.6;
  const half = 0.13;
  const point = (a: number, far: number, up: number): Vec3 => {
    // Its head is on the slant, and looks the same way as the slot.
    const t = max(0, up / tall);
    const lean = (0.75 * sin(a) - 0.3 * cos(a)) * t ** 4;
    return put(at, turn, far * 1.12 * sin(a) + 0.55 * t ** 2, up + lean, far * cos(a) + 0.16 * t);
  };
  const S = 1.2;
  const slit = [0.55, 2.45] as const;
  const wide = (half / size(1.5)) * S;
  laid(m, (s, up, out) => point(s / S + PI, size(up) + out, up), {
    ...{ from: 0, to: 2 * PI * S, ring: true, seed: 4, wear: 0.16 },
    rows: rows(-0.6, 0.55, 1.2, 1.8, 2.45, tall).map((row) => ({ ...row, bends: 2 })),
    wide: [1.5, 2.6],
    bends: (a, b) => among(corner(0, 2 * PI * S, 18), a, b),
    gaps: [{ from: PI * S - wide, to: PI * S + wide, low: slit[0], high: slit[1] }],
    colour: (_, chance) => [0x5c707b, 0x687c87, 0x506470][floor(chance * 2.99)] ?? wet.face,
  });
  // The lips of the slot are metal, and it is dark behind them.
  const lip = (up: number, u: number, deep: number): Vec3 => {
    const a = u / size(up);
    return point(a, size(up) - deep, up);
  };
  const steps = 8;
  for (const s of [-1, 1])
    m.chain(
      Array.from({ length: steps + 1 }, (_, i): Vec3[] => {
        const up = slit[0] - 0.03 + ((slit[1] - slit[0] + 0.06) * i) / steps;
        return (
          [
            [half + 0.04, 0.1],
            [half + 0.04, -0.03],
            [half - 0.03, -0.045],
            [half - 0.05, 0.02],
            [half - 0.05, 0.4],
          ] as const
        ).map(([u, deep]) => lip(up, s * u, deep));
      }),
      () => tone.alloy,
    );
  const middle = point(0, 0, 1.5);
  m.within([middle[0], middle[2]], () => {
    const quad = [
      lip(slit[0], -half - 0.05, 0.36),
      lip(slit[0], half + 0.05, 0.36),
      lip(slit[1], half + 0.05, 0.36),
      lip(slit[1], -half - 0.05, 0.36),
    ];
    m.outward(quad, middle, 0x070d11);
    for (const [up, y] of [
      [slit[0], slit[0] + 0.02],
      [slit[1], slit[1] - 0.02],
    ] as const)
      m.outward(
        [lip(y, -half, -0.02), lip(y, half, -0.02), lip(y, half, 0.4), lip(y, -half, 0.4)],
        point(0, size(up), up === slit[0] ? 0 : 3),
        0x3a4d58,
      );
    // A lid on it, a little hollow.
    const ring = (k: number, up: number) =>
      Array.from({ length: 18 }, (_, i) => point((i / 18) * 2 * PI, size(tall) * k, up));
    const [rim, inner, pan] = [
      ring(0.975, tall + 0.02),
      ring(0.74, tall + 0.03),
      ring(0.6, tall - 0.12),
    ];
    for (const [near, far] of [
      [rim, inner],
      [inner, pan],
    ] as const)
      near.forEach((p, i) => {
        const k = (i + 1) % near.length;
        const face = [p, near[k], far[k], far[i]].filter((q) => q !== undefined);
        m.outward(face, middle, 0x6c808a, 1.04);
      });
    m.outward(pan, middle, 0x50646f);
  });
}

/** A broad hoop of metal, half of it in the rock, with a groove that points north. */
function collar(m: Mason) {
  const [x, y, z] = [0, -18.6, -236];
  /** Once across it: two raised edges, and a shallow trough between them. */
  const across: readonly (readonly [out: number, side: number])[] = [
    [-0.17, -0.85],
    [0.14, -0.85],
    [0.27, -0.79],
    [0.27, -0.62],
    [0.13, -0.5],
    [0.09, 0],
    [0.13, 0.5],
    [0.27, 0.62],
    [0.27, 0.79],
    [0.14, 0.85],
    [-0.17, 0.85],
  ];
  const parts = 34;
  const [from, to] = [-0.16 * PI, 1.17 * PI];
  const point = (a: number, out: number, side: number): Vec3 => {
    // Something heavy came down on it once.
    const dent = 0.16 * exp(-(((a - 2.05) / 0.2) ** 2)) * (1 + 0.8 * side);
    const r = 2.72 + out - dent;
    return [x + r * cos(a), y + r * sin(a), z + side];
  };
  const ring = (a: number) => across.map(([out, side]) => point(a, out, side));
  m.within([x, z], () => {
    for (let i = 0; i < parts; i++) {
      const [a, b] = [i, i + 1].map((k) => ring(from + ((to - from) * k) / parts)) as [
        Vec3[],
        Vec3[],
      ];
      a.forEach((p, k) => {
        const n = (k + 1) % a.length;
        const quad = [a[n], p, b[k], b[n]].filter((q) => q !== undefined);
        const edge = k === 2 || k === 7;
        const inside = k === a.length - 1;
        m.face(quad, edge ? tone.bright : 0xa57b57, [inside ? 0.7 : edge ? 1.05 : 0.95]);
      });
    }
  });
  // Bolts as thick as an arm hold it to the rock, and one has gone.
  for (const [i, a] of [0.12, 0.62, 1.08, 2.5, 2.98].entries())
    for (const side of [-0.3, 0.3])
      if (i !== 3 || side > 0) {
        const [p, q] = [point(a, 0.06, side), point(a, 0.2, side)];
        m.rod(p, q, 0.1, tone.alloy, { sides: 9 });
      }
  // The groove, over the top of it from south to north.
  const cut = (side: number, out: number, u: number) => point(PI / 2 + u, out, side);
  const line = Array.from({ length: 9 }, (_, i) => {
    const side = -0.88 + (1.72 * i) / 8;
    const out = 0.1 + 0.175 * min(1, max(0, (Math.abs(side) - 0.5) / 0.12));
    const w = 0.012 + 0.016 * min(1, (side + 0.88) / 0.5);
    return [
      cut(side, out - 0.03, -w),
      cut(side, out + 0.012, -w),
      cut(side, out + 0.012, w),
      cut(side, out - 0.03, w),
    ];
  });
  m.chain(line, () => tone.bone, { loose: true });
}

/** Small old things on the floor of the northern bay, each by itself. */
export function buildStones(m: Mason) {
  m.mark('ruins_submerged_alloy_seam', () => {
    seam(m);
  });
  m.mark('ruins_liquid_wave_glyphs', () => {
    waves(m);
  });
  m.mark('ruins_east_passage_carving', () => {
    branches(m);
  });
  m.mark('ruins_handover_slab', () => {
    handover(m);
  });
  m.mark('ruins_west_passage_vent', () => {
    slot(m);
  });
  m.mark('ruins_north_wall_collar', () => {
    collar(m);
  });
}
