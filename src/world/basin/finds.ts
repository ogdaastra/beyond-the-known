import type { Vec3 } from '../../contracts';
import { carved, Mason, type CityServices } from '../city/mason';
import { hitbox } from '../../core/hitbox';
import { buildBay } from './bay';
import { breathing, crack, drowned, summit, tunnel } from './plan';
import type { Pool } from './pools';
import { old, pick } from './stone';
import { buildPegs, buildSeat } from './watch';

/** Pools round the edge of the dry shelf in the breathing cave, big and small. */
export const cavePools: readonly Pool[] = [
  [111.4, breathing[1] + 0.35, -51.2, 1.5],
  [114.2, breathing[1] + 0.42, -54.6, 1.05],
  [107.6, breathing[1] + 0.34, -48.4, 0.95],
  [115.2, breathing[1] + 0.44, -50.6, 0.7],
  [104.4, breathing[1] + 0.32, -50.6, 0.6],
];
/** Stalks in the cracks between them, and in the shallow water by the entrance. */
export const caveFronds = cavePools.flatMap(([x, y, z, r], n) =>
  Array.from({ length: Math.round(3 + r * 4) }, (_, i) => {
    const a = i * 2.39996 + n;
    const far = r + 0.42 + 0.35 * pick(i, x, z);
    return [
      x + far * Math.cos(a),
      y - 0.1,
      z + far * Math.sin(a),
      0.32 + 0.3 * pick(i, z, n),
    ] as const;
  }),
);

const [dx, dy, dz] = drowned.dish;
/** They stand in clumps between the kerb of the dish and the pipes, wherever sand has gathered. */
export const dishFronds = (
  [
    [2.35, 5.3, 6],
    [2.94, 5.15, 4],
    [3.62, 5.2, 7],
    [4.1, 5.5, 3],
    [4.75, 5.7, 6],
    [5.5, 5.6, 5],
    [1.62, 5.9, 3],
  ] as const
).flatMap(([turn, r, many], n) =>
  Array.from({ length: many }, (_, i) => {
    // Every clump has one tall one, and the rest crowd against it.
    const a = turn + (0.62 * (pick(i, n, 4) - 0.5) * many) / 6;
    const far = r + 0.7 * (pick(i, n, 5) - 0.5);
    return [
      dx + far * Math.cos(a),
      dy - 0.05,
      dz + far * Math.sin(a),
      (i ? 0.5 : 1.25) + 0.45 * pick(i, 1, n),
    ] as const;
  }),
);

/** One stone, set up on the highest place for a long way round, with a cap of metal. */
function buildUpright(m: Mason) {
  const [x, y, z] = summit;
  const turn = 0.5;
  const at = (u: number, h: number, v: number): Vec3 => [
    x + u * Math.cos(turn) + v * Math.sin(turn),
    y + h,
    z - u * Math.sin(turn) + v * Math.cos(turn),
  ];
  // The steps have sunk on one side, and lost their corners to the frost.
  for (const [half, low, high, colour, sag] of [
    [1.62, -0.6, 0.18, old.deep, 0.14],
    [1.05, 0.1, 0.62, old.mid, 0.05],
  ] as const) {
    const ring = (h: number, inset: number): Vec3[] =>
      [0, 1, 2, 3].flatMap((k) => {
        const lost = 0.14 + 0.34 * pick(k, half * 10, 3);
        const [c, s] = [Math.cos((k * Math.PI) / 2), Math.sin((k * Math.PI) / 2)];
        const r = half - inset;
        return [
          [r, r - lost * 0.8],
          [r - lost, r],
        ].map(([p = 0, q = 0]) => {
          const [u, v] = [p * c - q * s, p * s + q * c];
          return at(u, h - (sag * (u + 0.6 * v)) / half, v);
        });
      });
    m.loft([ring(low, 0), ring(high - 0.06, 0), ring(high, 0.07)], [colour]);
  }
  // Eight-sided, a little out of true, with flakes gone from its edges and one side of its head.
  const cut = (h: number, k: number, n: number): Vec3[] =>
    (
      [
        [-0.42, -0.2],
        [-0.42, 0.2],
        [-0.33, 0.3],
        [0.33, 0.3],
        [0.42, 0.2],
        [0.42, -0.2],
        [0.33, -0.3],
        [-0.33, -0.3],
      ] as const
    ).map(([u, v], i) => {
      const flake = pick(i, n, 7) > 0.74 ? 0.86 : 1;
      return at(u * k * flake + 0.012 * h, h, v * k * flake);
    });
  const levels = [0.5, 0.95, 1.4, 1.52, 2.1, 2.75, 2.88, 3.5, 4.15, 4.55];
  m.loft(
    levels.map((h, n) => cut(h, 1 - 0.055 * h, n)),
    levels.map((_, n) => (n === 2 || n === 5 ? old.mid : old.slate)),
  );
  // The cap slants, like the heads of everything that they built afterwards.
  const cap = (h: number, k: number, slant: number): Vec3[] =>
    (
      [
        [-0.42, -0.3],
        [-0.42, 0.3],
        [0.42, 0.3],
        [0.42, -0.3],
      ] as const
    ).map(([u, v]) => at(u * k + 0.055, h + slant * u, v * k));
  m.loft([cap(4.5, 0.84, 0), cap(4.62, 0.86, 0), cap(5.1, 0.7, 0.95)], [old.bright]);
  // A plumb line of bronze let into the face, down to a point on the foot.
  const face = (h: number, out: number): Vec3 => [
    x + out * Math.sin(0.5),
    y + h,
    z + out * Math.cos(0.5),
  ];
  m.beam(face(4.4, 0.27), face(0.8, 0.33), 0.05, 0.05, old.bright, { loose: true });
}

/** Dressed footings on both sides of the tunnel, with grooves worn smooth from the knee down. */
function buildFluting(m: Mason) {
  const [x, y, z] = tunnel;
  // The way runs from north-west to south-east here.
  const turn = 0.12;
  for (const s of [-1, 1]) {
    const cx = x + s * Math.sin(turn) * 1.9;
    const cz = z + s * Math.cos(turn) * 1.9;
    m.block([cx, y + 0.35, cz], [3.4, 0.75, 0.5], old.slate, { turn, bevel: 0.06 });
    m.block([cx, y + 1.14, cz], [3.5, 0.08, 0.56], old.salt, { turn, bevel: 0.04 });
    let u = -3.1;
    for (let i = 0; u < 3.1; i++) {
      const wide = i % 2 ? 0.18 : 0.12;
      m.block(
        [
          cx + u * Math.cos(turn) - s * Math.sin(turn) * 0.5,
          y + 0.36,
          cz - u * Math.sin(turn) - s * Math.cos(turn) * 0.5,
        ],
        [wide / 2, 0.64, 0.06],
        i % 2 ? old.mid : old.pale,
        { turn, bevel: 0.03, loose: true },
      );
      u += wide + (i % 2 ? 0.24 : 0.36);
    }
  }
}

/** How the split lies, and half of the ground that it takes up. */
const split = { turn: 0.24 + Math.PI / 2, half: [2.75, 0.4, 1] as Vec3 };

/** A split in the living rock that goes a long way down. Two lips of stone, and the dark between. */
function buildCrack(m: Mason) {
  const [x, y, z] = crack;
  const { turn } = split;
  const lip = (s: number) => {
    const points = Array.from({ length: 9 }, (_, i) => {
      const t = (i / 8) * 2 - 1;
      const open = 0.05 + 0.1 * (1 - t * t) + 0.04 * pick(i, s, 2);
      return [t * 2.7, s * open] as const;
    });
    const at = (u: number, h: number, v: number): Vec3 => [
      x + u * Math.cos(turn) + v * Math.sin(turn),
      y + h,
      z - u * Math.sin(turn) + v * Math.cos(turn),
    ];
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1];
      const b = points[i];
      if (!a || !b) continue;
      const high = 0.24 + 0.16 * pick(i, s, 5) * (1 - Math.abs(a[0]) / 3);
      m.loft(
        [
          [
            at(a[0], -0.4, a[1]),
            at(b[0], -0.4, b[1]),
            at(b[0], -0.4, s * 1),
            at(a[0], -0.4, s * 1),
          ],
          [
            at(a[0], high, a[1]),
            at(b[0], high, b[1]),
            at(b[0], -0.05, s * 0.95),
            at(a[0], -0.05, s * 0.95),
          ],
        ],
        [0x7a5b46, 0x8d6c53],
      );
    }
  };
  lip(-1);
  lip(1);
  m.block([x, y - 0.12, z], [2.6, 0.06, 0.16], 0x050505, { turn, loose: true });
}

/** A nave of leaning ribs on the bed of the bay, with a floor in long steps down to a round pit. */
/** Everything small that somebody left standing outside the headland. */
export function buildFinds(services: CityServices): () => void {
  const m = new Mason();
  m.mark('basin_gravity_reading');
  buildUpright(m);
  m.mark('basin_east_passage_fluting');
  buildFluting(m);
  m.mark('basin_west_ridge_vent');
  buildCrack(m);
  buildBay(m);
  m.mark('basin_watch_pegs');
  buildPegs(m);
  m.mark('basin_pit_seat');
  buildSeat(m);
  const drop = m.build('basin-stones', services, carved());
  // Its edges are low, and the dark between them is no wider than a hand.
  const forget = hitbox(services.physics, 'basin_west_ridge_vent', crack, split.half, split.turn);
  return () => {
    forget();
    drop();
  };
}
