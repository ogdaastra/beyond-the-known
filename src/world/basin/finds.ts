import type { Vec3 } from '../../contracts';
import { Mason, type CityServices } from '../city/mason';
import { hitbox } from '../../core/hitbox';
import { breathing, crack, drowned, summit, tunnel } from './plan';
import type { Pool } from './pools';
import { old, pick } from './stone';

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
export const dishFronds = Array.from({ length: 34 }, (_, i) => {
  const a = i * 2.39996;
  const far = 3.9 + 2.1 * pick(i, 4, 4);
  return [
    dx + far * Math.cos(a),
    dy - 0.05,
    dz + far * Math.sin(a),
    0.6 + 0.9 * pick(i, 1, 9),
  ] as const;
});

/** One stone, set up on the highest place for a long way round, with a cap of metal. */
function buildUpright(m: Mason) {
  const [x, y, z] = summit;
  m.block([x, y + 0.1, z], [1.5, 0.3, 1.5], old.deep, { turn: 0.5, bevel: 0.08 });
  m.block([x, y + 0.5, z], [1, 0.2, 1], old.mid, { turn: 0.5, bevel: 0.06 });
  m.block([x, y + 2.6, z], [0.42, 2, 0.3], old.slate, { turn: 0.5, taper: 0.24, bevel: 0.03 });
  m.block([x, y + 4.68, z], [0.36, 0.12, 0.27], old.bright, { turn: 0.5, bevel: 0.04 });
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
function buildDrowned(m: Mason) {
  const [x, y, z] = drowned.at;
  m.mark('basin_sunken_rib_arch');
  // Five pairs of ribs, each pair farther from the last in the proportion of one to two to three.
  const along = [-13, -10.4, -5.2, 2.6, 7.8];
  along.forEach((v, i) => {
    const tall = [6.4, 9.6, 8.6, 9.6, 4.6][i] ?? 8;
    for (const s of [-1, 1]) {
      // One of them has lost its upper half, but nothing is lying under it.
      const top = i === 4 && s > 0 ? 0.42 : 1;
      const rib = (t: number, grow: number): Vec3[] => {
        const lean = 5.4 - 5 * t ** 1.8;
        const h = -1.2 + (tall + 1.2) * t;
        const u = s * lean;
        const half = 0.62 * grow;
        const deep = 0.5 * grow;
        return [
          [x + u - half, y + h, z + v - deep],
          [x + u - half, y + h, z + v + deep],
          [x + u + half, y + h, z + v + deep],
          [x + u + half, y + h, z + v - deep],
        ];
      };
      const steps = [0, 0.2, 0.4, 0.42, 0.45, 0.62, 0.8, 1].map((t) => t * top);
      m.loft(
        steps.map((t, k) => rib(t, k === 3 ? 1.1 : 1 - 0.36 * t)),
        [old.deep, old.slate, old.alloy, old.alloy, old.slate, old.mid, old.pale],
      );
    }
  });
  // Ledges of dressed stone down the middle, broad and shallow, going north-west to the pit.
  const [ax, az] = [x, z - 13];
  for (let i = 0; i < 7; i++) {
    const t = i / 6;
    m.block(
      [ax + (dx + 3 - ax) * t, y - 0.5 + (dy + 0.6 - y) * t, az + (dz + 3 - az) * t],
      [2.6, 0.5, 1.6],
      i % 2 ? old.slate : old.mid,
      { turn: 0.85, bevel: 0.08 },
    );
  }
  for (const v of [-11.6, -7.6, -1.4, 5.2])
    m.block([x, y - 0.32, z + v], [3.4, 0.3, 1.9], pick(v, 1, 1) > 0.5 ? old.slate : old.deep, {
      bevel: 0.08,
    });
  m.mark('basin_submerged_vent_flute');
  // Round the pit stands a low broken wall with pipes of stone let into it.
  for (let i = 0; i < 9; i++) {
    const a = 2.1 + i * 0.26;
    const [u, v] = [dx + 6.6 * Math.cos(a), dz - 6.6 * Math.sin(a)];
    const high = 2 + 2.4 * pick(i, 3, 3);
    m.block([u, dy + high / 2 - 0.4, v], [0.34, high / 2 + 0.4, 0.8], old.slate, { turn: a });
    m.post(
      [dx + 6 * Math.cos(a), dy - 0.3, dz - 6 * Math.sin(a)],
      0.34,
      0.24,
      high * 0.8,
      old.pale,
      7,
    );
  }
  m.mark('basin_seabed_resonator');
  // The rim of the dish.
  for (let i = 0; i < 24; i++) {
    const a = ((i + 0.5) / 24) * Math.PI * 2;
    m.block(
      [dx + 3.4 * Math.cos(a), dy + 0.08, dz + 3.4 * Math.sin(a)],
      [0.26, 0.22, 0.43],
      i % 4 ? old.alloy : old.bright,
      { turn: -a, bevel: 0.05 },
    );
  }
}

/** Everything small that somebody left standing outside the headland. */
export function buildFinds(services: CityServices): () => void {
  const m = new Mason();
  m.mark('basin_gravity_reading');
  buildUpright(m);
  m.mark('basin_east_passage_fluting');
  buildFluting(m);
  m.mark('basin_west_ridge_vent');
  buildCrack(m);
  buildDrowned(m);
  const drop = m.build('basin-stones', services);
  // Its edges are low, and the dark between them is no wider than a hand.
  const forget = hitbox(services.physics, 'basin_west_ridge_vent', crack, split.half, split.turn);
  return () => {
    forget();
    drop();
  };
}
