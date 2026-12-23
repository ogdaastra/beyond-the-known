import type { BufferGeometry } from 'three';
import { Growth, blend, dice, smooth, type Triple } from './growth';
import { GOLD, TURN } from './land-forms';

/** The small bodies of what moves among the plants. +X is ahead. */

/** One wing, one unit long, from its root at the origin out along +Z. The other is this one mirrored. */
export function wing(): BufferGeometry {
  const g = new Growth();
  const rows = 6;
  let before = -1;
  for (let i = 0; i <= rows; i++) {
    const t = i / rows;
    // A long fore edge, and a hind edge drawn out into a tail.
    const fore = 0.34 * Math.sin(Math.PI * Math.min(1, 0.16 + t * 0.8)) ** 0.7 - 0.1 * t;
    const hind =
      -0.5 * Math.sin(Math.PI * Math.min(1, 0.1 + t * 0.92)) -
      0.3 * Math.exp(-(((t - 0.42) / 0.16) ** 2));
    const eye = Math.exp(-(((t - 0.62) / 0.13) ** 2));
    const rim = smooth(t, 0.82, 1);
    const first = g.point(fore, 0, t, [blend(0xffffff, 0x3a2438, 0.75), 0, 0]);
    g.point(fore * 0.45 + hind * 0.2, 0.03 * Math.sin(t * 3), t, [
      blend(blend(0xffffff, 0x2c1c3a, 0.9 * eye), 0x3a2438, rim),
      0,
      0,
    ]);
    g.point(hind * 0.72, 0.02, t * 0.98, [blend(0xffffff, 0xffd9a0, 0.5 + 0.5 * eye), 0, 0]);
    g.point(hind, 0, t * 0.95, [blend(0x3a2438, 0xffffff, 0.2), 0, 0]);
    if (before >= 0)
      for (let k = 0; k < 3; k++) {
        g.face(before + k, first + k, first + k + 1);
        g.face(before + k, first + k + 1, before + k + 1);
      }
    before = first;
  }
  return g.build();
}

/** What the wings are on, with two long feelers. One unit from end to end. */
export function thorax(): BufferGeometry {
  const g = new Growth();
  g.stem(
    [
      [-0.62, -0.06, 0],
      [-0.3, 0, 0],
      [0, 0.02, 0],
      [0.26, 0.01, 0],
      [0.34, 0, 0],
    ],
    (t) => 0.012 + 0.07 * Math.sin(Math.PI * Math.min(1, 0.1 + t * 0.86)),
    5,
    (t) => [blend(0x2c1c2c, 0x8a6a5a, 0.5 + 0.5 * Math.sin(t * 30)), 0, 0],
  );
  for (const side of [-1, 1])
    g.strip(
      [
        [0.3, 0.02, side * 0.02],
        [0.5, 0.16, side * 0.12],
        [0.66, 0.2, side * 0.24],
      ],
      [0, 0.5, 0.8],
      (t) => 0.014 + 0.03 * smooth(t, 0.8, 1),
      (t) => [blend(0x2c1c2c, 0xffc890, t), 0, 0],
    );
  return g.build();
}

/** A low shell on many short legs, with two stalked eyes. One unit from end to end. */
export function scuttler(): BufferGeometry {
  const g = new Growth();
  g.turned(
    [
      [0.34, 0],
      [0.31, 0.16],
      [0.22, 0.32],
      [0.1, 0.42],
      [0.05, 0.4],
      [0.08, 0.2],
    ],
    12,
    (t, around) => [
      blend(
        blend(0xffffff, 0xb09080, t),
        0x3a2a30,
        0.7 * smooth(Math.sin(around * TURN * 6 + t * 5), 0.2, 0.9),
      ),
      0,
      0,
    ],
    { lobes: 6, depth: 0.05 },
  );
  for (let i = 0; i < 8; i++) {
    const side = i % 2 ? 1 : -1;
    const x = 0.27 - 0.18 * Math.floor(i / 2);
    g.stem(
      [
        [x, 0.1, side * 0.3],
        [x * 1.15, 0.17, side * 0.46],
        [x * 1.3, 0, side * 0.56],
      ],
      (t) => 0.026 * (1 - 0.6 * t),
      3,
      (t) => [blend(0x5a3a38, 0xe8b898, t), 0, 0],
    );
  }
  for (const side of [-1, 1]) {
    g.stem(
      [
        [0.34, 0.14, side * 0.1],
        [0.46, 0.34, side * 0.14],
      ],
      () => 0.016,
      3,
      () => [0x6a4a44, 0, 0],
    );
    g.turned(
      [
        [0.045, 0],
        [0, 0.045],
        [-0.045, 0],
      ],
      5,
      () => [0x141018, 0, 0],
      { at: [0.47, 0.37, side * 0.145] },
    );
  }
  return g.build();
}

/** A dry plant that has let go of the ground and rolled itself up. Its middle is at the origin. */
export function tumbler(): BufferGeometry {
  const g = new Growth();
  const roll = dice(401);
  for (let i = 0; i < 15; i++) {
    const tilt = Math.acos(1 - (2 * (i + 0.5)) / 15);
    const spin = i * GOLD;
    const pole: Triple = [
      Math.sin(tilt) * Math.cos(spin),
      Math.cos(tilt),
      Math.sin(tilt) * Math.sin(spin),
    ];
    const flat = Math.hypot(pole[0], pole[2]) || 1;
    const u: Triple = [-pole[2] / flat, 0, pole[0] / flat];
    const v: Triple = [pole[1] * u[2], pole[2] * u[0] - pole[0] * u[2], -pole[1] * u[0]];
    const from = roll() * TURN;
    const long = 2.4 + 2.4 * roll();
    const off = 0.5 * (roll() - 0.5);
    const path = Array.from({ length: 11 }, (_, k): Triple => {
      const a = from + (long * k) / 10;
      const r = Math.sqrt(1 - off * off) * (0.94 + 0.08 * Math.sin(k * 2 + i));
      const at = (n: 0 | 1 | 2) => (u[n] * Math.cos(a) + v[n] * Math.sin(a)) * r + pole[n] * off;
      return [at(0), at(1), at(2)];
    });
    g.strip(
      path,
      pole,
      (t) => 0.02 + 0.05 * Math.sin(Math.PI * t),
      (t) => [blend(0x7a5a4a, 0xe8c49a, 0.5 + 0.5 * Math.sin(t * 14 + i)), 0, 0],
    );
  }
  return g.build();
}

/** Something far overhead, all wing. +X is ahead, and this is the half of it along +Z. */
export function pinion(): BufferGeometry {
  const g = new Growth();
  const rows: readonly (readonly [z: number, fore: number, hind: number, y: number])[] = [
    [0, 0.42, -0.62, 0],
    [0.3, 0.22, -0.2, 0.03],
    [0.66, 0.1, -0.1, 0.05],
    [1, -0.24, -0.26, 0.02],
  ];
  let before = -1;
  for (const [z, fore, hind, y] of rows) {
    const first = g.point(fore, y, z, [0xffffff, 0, 0]);
    g.point(hind, y, z, [0xb8a0a8, 0, 0]);
    if (before >= 0) {
      g.face(before, first, first + 1);
      g.face(before, first + 1, before + 1);
    }
    before = first;
  }
  return g.build();
}
