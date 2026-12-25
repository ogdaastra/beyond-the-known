import { Growth, ball, blend, clamp, dice, mix, smooth, type Triple } from './growth';
import type { Form } from './land-forms';

const TURN = Math.PI * 2;
const GOLD = 2.39996;
const beside = (angle: number): Triple => [-Math.sin(angle), 0, Math.cos(angle)];

/** Long stipes from one holdfast, with blades on both sides and a float under each. */
export const kelp: Form = (far) => {
  const g = new Growth();
  const roll = dice(101);
  // What it holds on with: a fist of short roots that go into the ground all round.
  const grip = dice(149);
  if (!far)
    for (let i = 0; i < 9; i++) {
      const angle = i * GOLD + 0.5 * grip();
      const reach = 0.026 + 0.022 * grip();
      const high = 0.012 + 0.012 * grip();
      g.stem(
        [0, 0.45, 0.8, 1].map((t): Triple => {
          const turn = angle + 0.5 * (t - 0.5) * (i % 3);
          return [Math.cos(turn) * reach * t, high * (1 - 2.6 * t * t), Math.sin(turn) * reach * t];
        }),
        (t) => 0.0042 * (1 - 0.6 * t),
        3,
        (t) => [blend(0x5a4632, 0x35291f, t)],
      );
    }
  for (let i = 0; i < (far ? 3 : 4); i++) {
    const angle = i * GOLD;
    const foot = i ? 0.018 + 0.02 * roll() : 0;
    const height = 1 - 0.17 * i;
    const lean = 0.05 + 0.05 * roll();
    const wave = roll() * TURN;
    const at = (t: number): Triple => [
      Math.cos(angle) * (foot + lean * t) + 0.018 * Math.sin(t * 9 + wave),
      height * t - 0.005,
      Math.sin(angle) * (foot + lean * t) + 0.018 * Math.cos(t * 8 + wave),
    ];
    const steps = far ? 5 : 13;
    g.stem(
      // From well below the ground, so that none of it hangs in the air on a slope.
      Array.from({ length: steps + 1 }, (_, k) => at(k ? k / steps : -0.03)),
      (t) => 0.0035 * (1 - 0.5 * t),
      far ? 3 : 4,
      (t) => [blend(0x3e2f2a, 0xa9b06a, t), t],
    );
    const blades = far ? 8 : 19;
    for (let k = 0; k < blades; k++) {
      // They crowd towards the top, where the light is. The current has had some of the old ones.
      const t = 0.13 + 0.87 * clamp((k + 0.7 * roll()) / blades) ** 0.86;
      const torn = !far && t < 0.6 && roll() < 0.3;
      const [x, y, z] = at(t);
      const a = k * 2.6 + i + 0.9 * (roll() - 0.5);
      const [ox, oz] = [Math.cos(a), Math.sin(a)];
      const long = (torn ? 0.035 + 0.03 * roll() : 0.085 + 0.085 * roll()) * (far ? 1.25 : 1);
      const rise = 0.35 + 0.4 * t;
      const droop = 0.45 + 0.65 * roll();
      const twist = 0.5 * (roll() - 0.5);
      const path = Array.from({ length: far ? 3 : 8 }, (_, n): Triple => {
        const s = n / (far ? 2 : 7);
        const aside = twist * long * s * s;
        return [
          x + ox * long * s - oz * aside,
          y + long * (rise * s - droop * s * s) + 0.004 * Math.sin(s * 9 + a),
          z + oz * long * s + ox * aside,
        ];
      });
      const skin = (s: number, edge = 0) =>
        [
          blend(
            blend(0x4b5a2e, 0x9fae4d, s),
            0xe9dc8d,
            smooth(t, 0.5, 1) * 0.6 + (edge ? 0.12 : 0),
          ),
          clamp(t + 0.12 * s),
          0.12 * smooth(t, 0.85, 1),
        ] as const;
      const width = (s: number) =>
        (far ? 0.034 : 0.022) *
          Math.sin(Math.PI * clamp(0.1 + 0.9 * s ** 0.8)) *
          (far ? 1 : 1 + 0.13 * Math.sin(s * 21 + a)) +
        0.0005;
      const side: Triple = [-oz * 0.8, 0.6, ox * 0.8];
      if (far) g.strip(path, side, width, skin);
      else g.leaf(path, side, width, skin, 0.35);
      if (!far && k % 2 === 0)
        g.turned(
          [
            [0.012, 0],
            [0.008, 0.0036],
            [0.002, 0.0052],
            [-0.005, 0.004],
            [-0.01, 0.0008],
          ],
          7,
          () => [0xd6c873, t, 0.12],
          { at: [x + ox * 0.006, y + 0.004, z + oz * 0.006] },
        );
    }
  }
  return g.build();
};

/** A meadow in one tuft. */
export const seagrass: Form = (far) => {
  const g = new Growth();
  const roll = dice(103);
  for (let i = 0; i < (far ? 8 : 20); i++) {
    const angle = i * GOLD;
    const foot = 0.05 * Math.sqrt(i) * (far ? 1.6 : 1);
    const [x, z] = [Math.cos(angle) * foot, Math.sin(angle) * foot];
    const height = 0.6 + 0.4 * roll();
    const lean = 0.1 + 0.16 * roll();
    const a = roll() * TURN;
    const steps = far ? 2 : 5;
    const spine = Array.from({ length: steps + 1 }, (_, k): Triple => {
      const t = k / steps;
      return [
        x + Math.cos(a) * lean * t * t,
        height * t - 0.03 * (1 - t),
        z + Math.sin(a) * lean * t * t,
      ];
    });
    g.strip(
      spine,
      beside(a),
      (t) => (far ? 0.05 : 0.03) * (1 - 0.75 * t * t),
      (t) => [blend(blend(0x2f4a3c, 0x5f9c6c, t * 1.6), 0xc8e6a0, smooth(t, 0.55, 1)), t * t],
    );
  }
  return g.build();
};

/** Stacked plates on one stem, ragged at the rim, each one shading the next. */
export const tables: Form = (far) => {
  const g = new Growth();
  const roll = dice(107);
  const lean: readonly [number, number] = [0.16, 0.08];
  g.turned(
    [
      [0.9, 0.05],
      [0.5, 0.075],
      [0.14, 0.13],
      [-0.08, 0.24],
    ],
    far ? 5 : 9,
    (t) => [blend(0x8c6a7a, 0x3e3247, t)],
    { lobes: 3, depth: 0.12, lean },
  );
  for (let i = 0; i < 4; i++) {
    const y = [1, 0.74, 0.52, 0.31][i] ?? 1;
    const r = [0.66, 0.46, 0.55, 0.32][i] ?? 0.5;
    const angle = i * 2.2 + 0.3;
    const off = i === 0 ? 0.03 : r * 0.36;
    const at: Triple = [
      lean[0] * y + Math.cos(angle) * off,
      y - 0.05,
      lean[1] * y + Math.sin(angle) * off,
    ];
    const n = far ? 10 : 30;
    const ragged = { at, lobes: 9, depth: 0.075, turn: i, lean: [0.3, 0.12] as const };
    const warm = roll() > 0.5;
    g.turned(
      far
        ? [
            [0.03, 0],
            [0.06, r],
            [0.02, r * 0.97],
            [-0.03, 0.05],
          ]
        : [
            [0.02, 0.01],
            [0.03, r * 0.4],
            [0.045, r * 0.72],
            [0.075, r * 0.95],
            [0.055, r],
            [0.02, r * 0.95],
            [-0.02, r * 0.5],
            [-0.055, 0.06],
          ],
      n,
      (t, around) => [
        t < 0.5
          ? blend(
              warm ? 0xb0697b : 0x8b6fa6,
              warm ? 0xffc3a6 : 0xd3c2f0,
              smooth(t, 0.18, 0.5) + 0.16 * Math.sin(around * TURN * 15),
            )
          : blend(0xfff0d8, 0x47384f, smooth(t, 0.55, 0.85)),
        0,
        0.3 * smooth(t, 0.35, 0.5) * (1 - smooth(t, 0.55, 0.7)),
      ],
      ragged,
    );
  }
  return g.build();
};

/** A flat fan that branches over and over, set across the current. */
export const seaFan: Form = (far) => {
  const g = new Growth();
  const roll = dice(109);
  const grow = (
    x: number,
    y: number,
    angle: number,
    long: number,
    thick: number,
    depth: number,
  ) => {
    const bend = (roll() - 0.5) * 0.3;
    const [mx, my] = [x + Math.sin(angle) * long * 0.5, y + Math.cos(angle) * long * 0.5];
    const [ex, ey] = [
      mx + Math.sin(angle + bend) * long * 0.5,
      my + Math.cos(angle + bend) * long * 0.5,
    ];
    const depthy = (a: number) => 0.03 * Math.sin(a * 7);
    const give = (h: number) => clamp(h) ** 1.5 * 0.45;
    const last = depth === 0;
    g.stem(
      [
        [x, y, depthy(x)],
        [mx, my, depthy(mx)],
        [ex, ey, depthy(ex)],
      ],
      (t) => thick * (1 - 0.3 * t),
      far ? 3 : depth > 2 ? 5 : 3,
      (t) => [
        blend(0x7a2f55, last ? 0xffc79a : 0xe0697a, clamp((ey + (t - 1) * long) * 1.1)),
        give(y + t * long * 0.8),
        last ? 0.55 * t : 0,
      ],
    );
    if (last) return;
    const forks = depth > 2 ? 3 : 2;
    for (let i = 0; i < forks; i++) {
      const spread = (i / (forks - 1) - 0.5) * (depth > 2 ? 1.35 : 0.9);
      grow(ex, ey, angle * 0.86 + spread, long * (0.72 + 0.12 * roll()), thick * 0.66, depth - 1);
    }
  };
  grow(0, -0.03, 0, 0.27, 0.028, far ? 3 : 4);
  return g.build();
};

/** Hollow chimneys of different heights, fused at the foot. */
export const chimneys: Form = (far) => {
  const g = new Growth();
  const roll = dice(113);
  for (let i = 0; i < (far ? 5 : 8); i++) {
    const high = i === 0 ? 1 : 0.34 + 0.56 * roll();
    const r = 0.1 + 0.055 * roll();
    const away = i ? 0.17 + 0.13 * roll() : 0;
    const angle = i * GOLD;
    g.turned(
      far
        ? [
            [high * 0.86, r * 0.35],
            [high, r * 0.85],
            [high * 0.94, r * 1.1],
            [high * 0.4, r * 0.85],
            [-0.05, r * 0.8],
          ]
        : [
            [high * 0.72, r * 0.3],
            [high * 0.88, r * 0.62],
            [high, r * 0.88],
            [high * 0.985, r * 1.08],
            [high * 0.92, r * 1.12],
            [high * 0.7, r * 0.93],
            [high * 0.45, r],
            [high * 0.2, r * 0.8],
            [-0.05, r * 0.9],
          ],
      far ? 7 : 12,
      (t, around) => [
        t < 0.26
          ? blend(0x2a2036, 0xf2c79a, t * 3)
          : blend(
              0xf0dcc0,
              0x84606a,
              smooth(t, 0.3, 0.95) + 0.12 * Math.sin(around * TURN * 3 + t * 14),
            ),
        0,
        t < 0.3 ? 0.55 : 0.08,
      ],
      {
        at: [Math.cos(angle) * away, 0, Math.sin(angle) * away],
        lobes: 5,
        depth: 0.05,
        turn: i,
        lean: [Math.cos(angle) * 0.3, Math.sin(angle) * 0.3],
      },
    );
  }
  return g.build();
};

/** A soft column and a crown of arms that feel about in the current. */
export const anemone: Form = (far) => {
  const g = new Growth();
  const roll = dice(127);
  g.turned(
    [
      [0.4, 0.02],
      [0.44, 0.24],
      [0.38, 0.3],
      [0.2, 0.24],
      [-0.04, 0.3],
    ],
    far ? 7 : 14,
    (t) => [blend(0xf0a8a0, 0x5a2f4e, smooth(t, 0.2, 1)), 0.1 * (1 - t)],
    { lobes: 7, depth: 0.05 },
  );
  const arms = far ? 11 : 30;
  for (let i = 0; i < arms; i++) {
    const ring = i / arms;
    const angle = i * GOLD;
    const from = 0.08 + 0.17 * Math.sqrt(ring);
    const reach = 0.06 + 0.34 * ring;
    const high = 0.5 - 0.22 * ring + 0.12 * roll();
    const [x, z] = [Math.cos(angle), Math.sin(angle)];
    const steps = far ? 2 : 4;
    g.stem(
      Array.from({ length: steps + 1 }, (_, k): Triple => {
        const t = k / steps;
        const out = from + reach * t;
        return [x * out, 0.41 + high * (t - 0.35 * t * t), z * out];
      }),
      (t) => 0.021 * (1 - 0.55 * t) + (t > 0.9 ? 0.008 : 0),
      far ? 3 : 4,
      (t) => [blend(0xa84f78, 0xfff0cf, t * t), 0.25 + 0.75 * t, smooth(t, 0.6, 1)],
    );
  }
  return g.build();
};

/** Thin rods that wind as they rise. */
export const whip: Form = (far) => {
  const g = new Growth();
  const roll = dice(131);
  for (let i = 0; i < (far ? 4 : 8); i++) {
    const angle = i * GOLD;
    const high = 0.55 + 0.45 * roll();
    const lean = 0.08 + 0.2 * roll();
    const wind = 0.025 + 0.02 * roll();
    const steps = far ? 5 : 15;
    g.stem(
      Array.from({ length: steps + 1 }, (_, k): Triple => {
        const t = k / steps;
        return [
          Math.cos(angle) * (0.02 + lean * t * t) + wind * t * Math.sin(t * 15 + i),
          high * t - 0.02,
          Math.sin(angle) * (0.02 + lean * t * t) + wind * t * Math.cos(t * 15 + i),
        ];
      }),
      (t) => 0.0085 * (1 - 0.4 * t),
      far ? 3 : 4,
      (t) => [
        blend(0x5a2f3a, blend(0xe88a5c, 0xffe2a6, t), smooth(t, 0, 0.6)),
        t * t * 0.8,
        0.5 * t ** 3,
      ],
    );
  }
  return g.build();
};

/** Bowed stalks with a light at the end of each, for where there is no other. */
export const lantern: Form = (far) => {
  const g = new Growth();
  const roll = dice(139);
  const { points, faces } = ball(far ? 0 : 1);
  for (let i = 0; i < 7; i++) {
    const angle = i * GOLD;
    const high = 0.42 + 0.58 * roll();
    const out = (0.1 + 0.24 * roll()) * (0.5 + 0.5 * high);
    const steps = far ? 3 : 9;
    const way = Array.from({ length: steps + 1 }, (_, k): Triple => {
      const t = k / steps;
      const lean = 0.02 + out * t * t;
      return [Math.cos(angle) * lean, high * (t - 0.1 * t ** 6) - 0.02, Math.sin(angle) * lean];
    });
    g.stem(
      way,
      (t) => 0.007 * (1 - 0.5 * t),
      far ? 3 : 4,
      (t) => [blend(0x2c3550, 0x8fd8e0, t * t), t * t * 0.7, 0.06 + 0.4 * t ** 3],
    );
    const [x, y, z] = way[steps] ?? [0, 0, 0];
    const r = 0.017 + 0.014 * roll();
    const from = points.map((p) =>
      g.point(x + p.x * r, y + p.y * r * 1.35, z + p.z * r, [0xe8ffff, 0.7, 1]),
    );
    for (const face of faces) {
      const [a, b, c] = face.map((n) => from[n] ?? 0);
      g.face(a ?? 0, b ?? 0, c ?? 0);
    }
  }
  return g.build();
};

/** A dome with one long groove folded all over it. */
export const labyrinth: Form = (far) => {
  const g = new Growth();
  const { points, faces } = ball(far ? 2 : 4);
  for (const p of points) {
    const maze =
      Math.sin(p.x * 11 + 2.2 * Math.sin(p.z * 7)) *
      Math.sin(p.z * 10 + 2.4 * Math.sin(p.y * 8 + p.x * 5));
    const ridge = smooth(Math.abs(maze), 0.05, 0.42);
    const r = (0.94 + 0.06 * ridge) * (1 + 0.1 * Math.sin(p.x * 2.4 + 1) * Math.cos(p.z * 2.1));
    g.point(p.x * r * 0.9, p.y * r * 0.72 + 0.28, p.z * r * 0.82, [
      blend(blend(0x34504e, 0x7a5a78, ridge * 0.5), 0xe6c99a, ridge * smooth(p.y, -0.5, 0.7)),
      0,
      0.22 * (1 - ridge),
    ]);
  }
  for (const [a, b, c] of faces) g.face(a, b, c);
  return g.build();
};

/** Small stars on short stalks. Where the sun stops, these are the light. */
export const starlet: Form = (far) => {
  const g = new Growth();
  const roll = dice(137);
  for (let i = 0; i < (far ? 5 : 11); i++) {
    const angle = i * GOLD;
    const away = 0.11 * Math.sqrt(i) + 0.03;
    const high = 0.4 + 0.6 * roll();
    const [x, z] = [Math.cos(angle) * away, Math.sin(angle) * away];
    const [tx, tz] = [x * 1.4, z * 1.4];
    g.stem(
      [
        [x, -0.03, z],
        [mix(x, tx, 0.4), high * 0.55, mix(z, tz, 0.4)],
        [tx, high, tz],
      ],
      (t) => 0.016 * (1 - 0.4 * t),
      3,
      (t) => [blend(0x263548, 0x6fa7a6, t), t * t * 0.6, 0.12 * t],
    );
    const petals = far ? 4 : 7;
    for (let k = 0; k < petals; k++) {
      const a = (k / petals) * TURN + i;
      const [px, pz] = [Math.cos(a), Math.sin(a)];
      const r = 0.1 + 0.05 * roll();
      g.strip(
        [
          [tx, high, tz],
          [tx + px * r * 0.6, high + 0.055, tz + pz * r * 0.6],
          [tx + px * r, high + 0.02, tz + pz * r],
        ],
        beside(a),
        (t) => 0.05 * (1.05 - t),
        (t) => [blend(0xeafff0, 0x54c9b6, t), 0.6 + 0.3 * t, 1 - 0.45 * t],
      );
    }
  }
  return g.build();
};

/** Spines on a small round body. */
export const urchin: Form = (far) => {
  const g = new Growth();
  const count = far ? 16 : 54;
  if (!far)
    g.turned(
      [
        [0.5, 0],
        [0.42, 0.2],
        [0.24, 0.27],
        [0.02, 0.16],
      ],
      9,
      (t) => [blend(0x5a3a6a, 0x1f1a2e, t)],
    );
  for (let i = 0; i < count; i++) {
    const up = 1 - ((i + 0.5) / count) * 1.25;
    const flat = Math.sqrt(Math.max(0, 1 - up * up));
    const angle = i * GOLD;
    const long = 0.62 + 0.14 * Math.sin(i * 7);
    const way: Triple = [Math.cos(angle) * flat, up, Math.sin(angle) * flat];
    const at = (t: number): Triple => [way[0] * t, 0.26 + way[1] * t, way[2] * t];
    g.stem(
      [at(0.16), at(long)],
      (t) => 0.018 * (1 - t) + 0.0015,
      3,
      (t) => [blend(0x3a2a55, 0xc9a7e8, t * t), 0.12 * t, 0.35 * t * t],
    );
  }
  return g.build();
};
