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

/** Broad plates on one stem, each wavy at the rim and lit through from above, shading the next. */
export const tables: Form = (far) => {
  const g = new Growth();
  const roll = dice(107);
  const lean: readonly [number, number] = [0.16, 0.08];
  g.turned(
    [
      [0.95, 0.05],
      [0.5, 0.07],
      [0.12, 0.12],
      [-0.28, 0.26],
    ],
    far ? 5 : 9,
    (t) => [blend(0xa07c88, 0x4a3b50, t)],
    { lobes: 3, depth: 0.12, lean },
  );
  const sides = far ? 11 : 32;
  // From the middle of the top, over the rim, and back along the underside.
  const profile: readonly (readonly [share: number, thick: number])[] = far
    ? [
        [1, 0.012],
        [0.1, -0.06],
      ]
    : [
        [0.5, 0.008],
        [0.86, 0.006],
        [1, 0],
        [0.955, -0.022],
        [0.6, -0.034],
        [0.09, -0.08],
      ];
  for (let i = 0; i < 4; i++) {
    const y = [1, 0.74, 0.5, 0.3][i] ?? 1;
    const r = [0.66, 0.46, 0.56, 0.3][i] ?? 0.5;
    const angle = i * 2.2 + 0.9 * roll();
    const off = i === 0 ? 0.05 : r * 0.42;
    const [cx, cz] = [lean[0] * y + Math.cos(angle) * off, lean[1] * y + Math.sin(angle) * off];
    const [p, q] = [roll() * TURN, roll() * TURN];
    const warm = roll() > 0.5;
    // It grows furthest away from the stem, and unevenly.
    const reach = (a: number) =>
      r *
      (1 +
        0.13 * Math.cos(a - angle) +
        0.07 * Math.sin(2 * a + p) +
        0.05 * Math.sin(3 * a + q) +
        0.022 * Math.sin(7 * a + p + q));
    const level = (a: number, share: number) =>
      y -
      0.045 +
      share * share * (0.05 + 0.035 * Math.sin(2 * a + q) + 0.02 * Math.sin(5 * a + p)) +
      0.14 * r * share * Math.cos(a - angle);
    const top = g.point(cx, y - 0.035, cz, [warm ? 0xb0697b : 0x8b6fa6, 0, 0.05]);
    let before = -1;
    profile.forEach(([share, thick], row) => {
      const first = top + 1 + row * sides;
      const under = thick < 0;
      for (let k = 0; k < sides; k++) {
        const a = (k / sides) * TURN;
        const out = reach(a) * share;
        const rib = 0.5 + 0.5 * Math.sin(a * 8 + p);
        const rim = smooth(share, 0.84, 1) * (far ? 0.4 : 1);
        g.point(cx + Math.cos(a) * out, level(a, share) + thick, cz + Math.sin(a) * out, [
          under
            ? blend(blend(0x6d5566, 0xa98a94, rib * 0.6), 0xf0d4c0, rim * 0.8)
            : blend(
                blend(
                  warm ? 0xb0697b : 0x8b6fa6,
                  warm ? 0xe09a8c : 0xb49bd6,
                  share * (0.6 + 0.4 * rib),
                ),
                0xffecd4,
                rim,
              ),
          0,
          // Thin enough at the rim for the light to come through.
          under ? 0.06 + 0.16 * rim : 0.3 * rim,
        ]);
      }
      for (let k = 0; k < sides; k++) {
        const j = (k + 1) % sides;
        if (before < 0) g.face(top, first + j, first + k);
        else {
          g.face(before + k, first + j, first + k);
          g.face(before + k, before + j, first + j);
        }
      }
      before = first;
    });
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

/** Soft chimneys of different heights, each bent its own way, fused at the foot. */
export const chimneys: Form = (far) => {
  const g = new Growth();
  const roll = dice(113);
  let angle = roll() * TURN;
  for (let i = 0; i < (far ? 5 : 8); i++) {
    const high = i === 0 ? 1 : 0.3 + 0.55 * roll() ** 1.2;
    const r = 0.085 + 0.06 * roll();
    const away = i ? 0.13 + 0.17 * roll() : 0;
    angle += 0.55 + 0.7 * roll();
    const [out, curl, phase] = [0.12 + 0.3 * roll(), 0.05 + 0.05 * roll(), roll() * TURN];
    const [c, s] = [Math.cos(angle), Math.sin(angle)];
    const swell = (t: number) => 1 + 0.1 * Math.sin(t * 9 + phase);
    g.turned(
      far
        ? [
            [high * 0.8, r * 0.3],
            [high, r * 0.92],
            [high * 0.45, r * swell(0.45)],
            [-0.22, r * 1.15],
          ]
        : [
            [high - 1.5 * r, r * 0.34],
            [high - 0.5 * r, r * 0.68],
            [high, r * 0.84],
            [high + 0.02 * r, r * 0.98],
            [high - 0.2 * r, r * 1.06],
            [high * 0.72, r * swell(0.72)],
            [high * 0.42, r * swell(0.42)],
            [high * 0.14, r * swell(0.14)],
            [-0.22, r * 1.25],
          ],
      far ? 8 : 12,
      (t, around) => [
        t < 0.26
          ? blend(0x2a2036, 0xf2c79a, t * 3)
          : blend(
              0xf0dcc0,
              0x84606a,
              smooth(t, 0.3, 0.95) + 0.1 * Math.sin(around * TURN * 2 + t * 9 + phase),
            ),
        0,
        t < 0.3 ? 0.55 : 0.08,
      ],
      {
        at: [c * away, 0, s * away],
        lobes: 3,
        depth: 0.05,
        turn: i,
        // Out from the others first, and then up to the light.
        bend: (y) => {
          const t = clamp(y);
          const over = out * (t - 0.42 * t * t);
          const wave = curl * Math.sin(t * 5 + phase) * t;
          return [c * over - s * wave, s * over + c * wave];
        },
      },
    );
  }
  return g.build();
};

/** A soft column that spreads its foot over the rock, and a crown of arms that feel about. */
export const anemone: Form = (far) => {
  const g = new Growth();
  const roll = dice(127);
  g.turned(
    far
      ? [
          [0.42, 0.02],
          [0.4, 0.28],
          [0.14, 0.23],
          [-0.12, 0.36],
        ]
      : [
          [0.4, 0.02],
          [0.445, 0.21],
          [0.41, 0.285],
          [0.31, 0.275],
          [0.13, 0.225],
          [0.02, 0.29],
          [-0.12, 0.4],
        ],
    far ? 9 : 18,
    (t) => [blend(0xf0a8a0, 0x6a3a58, smooth(t, 0.2, 1)), 0.1 * (1 - t)],
    { lobes: 5, depth: 0.045 },
  );
  const arms = far ? 11 : 27;
  for (let i = 0; i < arms; i++) {
    const ring = i / arms;
    const angle = i * GOLD + 0.5 * (roll() - 0.5);
    const from = 0.07 + 0.17 * Math.sqrt(ring);
    const reach = 0.04 + 0.36 * ring * (0.8 + 0.4 * roll());
    const high = 0.5 - 0.22 * ring + 0.14 * (roll() - 0.3);
    const curl = 0.5 * (roll() - 0.5);
    const steps = far ? 2 : 4;
    g.stem(
      Array.from({ length: steps + 1 }, (_, k): Triple => {
        const t = 1 - (1 - k / steps) ** 1.5;
        const out = from + reach * t;
        const a = angle + curl * t * t;
        return [Math.cos(a) * out, 0.41 + high * (t - 0.4 * t * t), Math.sin(a) * out];
      }),
      // A little thicker just before the end, which is round.
      (t) => 0.023 * (1 - 0.4 * t),
      far ? 3 : 4,
      (t) => [blend(0xa84f78, 0xfff0cf, t * t), 0.25 + 0.75 * t, smooth(t, 0.6, 1)],
      true,
    );
  }
  return g.build();
};

/** Thin rods that swing round as they rise, no two by the same amount. */
export const whip: Form = (far) => {
  const g = new Growth();
  const roll = dice(131);
  for (let i = 0; i < (far ? 4 : 8); i++) {
    const angle = i * GOLD + 0.9 * roll();
    const high = 0.5 + 0.5 * roll();
    const lean = 0.06 + 0.24 * roll();
    const wind = 0.03 + 0.035 * roll();
    // About half a turn to one and a half, slow enough for every step to follow the curve.
    const [turns, from] = [(3.5 + 5 * roll()) * (roll() > 0.35 ? 1 : -1), roll() * TURN];
    const foot = 0.01 + 0.03 * roll();
    const steps = far ? 5 : 15;
    g.stem(
      Array.from({ length: steps + 1 }, (_, k): Triple => {
        const t = k / steps;
        const out = foot + lean * t * t;
        const a = from + turns * t;
        return [
          Math.cos(angle) * out + wind * t * (Math.sin(a) - Math.sin(from)),
          high * t - 0.04 * (1 - t),
          Math.sin(angle) * out + wind * t * (Math.cos(a) - Math.cos(from)),
        ];
      }),
      (t) => 0.0095 * (1 - 0.62 * t) + 0.006 * Math.exp(-t * 22),
      far ? 3 : 4,
      (t) => [
        blend(0x5a2f3a, blend(0xe88a5c, 0xffe2a6, t), smooth(t, 0, 0.6)),
        t * t * 0.8,
        0.5 * t ** 3,
      ],
      true,
    );
  }
  return g.build();
};

/** Bowed stalks, each with a drop of light hanging from it in a dark cap. */
export const lantern: Form = (far) => {
  const g = new Growth();
  const roll = dice(139);
  let angle = roll() * TURN;
  for (let i = 0; i < 7; i++) {
    angle += 0.5 + 0.8 * roll();
    const high = 0.36 + 0.6 * roll();
    const out = (0.08 + 0.26 * roll()) * (0.5 + 0.5 * high);
    const foot = 0.01 + 0.035 * roll();
    const r = 0.017 + 0.013 * roll();
    const [c, s] = [Math.cos(angle), Math.sin(angle)];
    const nod = 0.05 + 0.03 * roll();
    // Up, over, and down again at the end under the weight of the light.
    const way = (far ? [0, 0.5, 0.86, 1] : [0, 0.22, 0.45, 0.65, 0.8, 0.89, 0.95, 1]).map(
      (t): Triple => {
        const over = Math.max(0, (t - 0.76) / 0.24);
        const at = foot + out * t * t + nod * over;
        return [c * at, high * (1 - (1 - t) ** 1.5) - 0.03 * (1 - t) - 0.05 * over ** 2.4, s * at];
      },
    );
    g.stem(
      way,
      (t) => 0.0085 * (1 - 0.6 * t),
      far ? 3 : 4,
      (t) => [blend(0x2c3550, 0x7fbccb, t * t), t * t * 0.7, 0.05 + 0.2 * t ** 3],
    );
    const [x, y, z] = way.at(-1) ?? [0, 0, 0];
    g.turned(
      far
        ? [
            [0.2, 0.2],
            [-0.9, 1],
            [-2.2, 0.1],
          ].map(([up = 0, wide = 0]) => [up * r, wide * r] as const)
        : [
            [0.35, 0.22],
            [-0.1, 0.62],
            [-0.75, 0.98],
            [-1.45, 0.86],
            [-2.05, 0.42],
            [-2.3, 0.04],
          ].map(([up = 0, wide = 0]) => [up * r, wide * r] as const),
      far ? 5 : 8,
      (t) => {
        // Brightest low in the belly of the drop, and shaded by the cap round its neck.
        const lit = smooth(t, 0.08, 0.6);
        return [blend(0x24506a, 0xdcfbff, lit), 0.7, 0.12 + 0.88 * lit - 0.25 * smooth(t, 0.8, 1)];
      },
      { at: [x, y, z] },
    );
  }
  return g.build();
};

/** A dome with one long groove folded all over it, and the ground hiding its foot. */
export const labyrinth: Form = (far) => {
  const g = new Growth();
  const { points, faces } = ball(far ? 2 : 4);
  const kept = points.map((p) => p.y > -0.62);
  // Waves of one length from all sides add up to hills and hollows. The groove runs between them.
  const roll = dice(151);
  const waves = Array.from({ length: 6 }, () => {
    const [up, turn] = [2 * roll() - 1, roll() * TURN];
    const flat = 13 * Math.sqrt(1 - up * up);
    return [Math.cos(turn) * flat, 13 * up, Math.sin(turn) * flat, roll() * TURN] as const;
  });
  for (const p of points) {
    let [sum, gx, gy, gz] = [0, 0, 0, 0];
    for (const [x, y, z, from] of waves) {
      const at = x * p.x + y * p.y + z * p.z + from;
      const fall = -Math.sin(at);
      sum += Math.cos(at);
      gx += x * fall;
      gy += y * fall;
      gz += z * fall;
    }
    // A point close to the groove moves onto it, or the line would follow the corners of the mesh.
    const out = gx * p.x + gy * p.y + gz * p.z;
    [gx, gy, gz] = [gx - out * p.x, gy - out * p.y, gz - out * p.z];
    const steep = Math.hypot(gx, gy, gz) + 1e-6;
    if (!far && Math.abs(sum) / steep < 0.036) {
      const step = sum / (steep * steep);
      p.set(p.x - gx * step, p.y - gy * step, p.z - gz * step).normalize();
      sum = 0;
    }
    const ridge = smooth(Math.abs(sum), 0, 1.3);
    const r = (0.925 + 0.075 * ridge) * (1 + 0.1 * Math.sin(p.x * 2.4 + 1) * Math.cos(p.z * 2.1));
    const sky = smooth(p.y, -0.5, 0.7);
    g.point(p.x * r * 0.9, p.y * r * 0.72 + 0.28, p.z * r * 0.82, [
      far
        ? blend(0x4a5a50, 0xb89a80, sky)
        : blend(blend(0x23403e, 0x4d5650, sky), blend(0x86647c, 0xe6c99a, sky), ridge),
      0,
      0.2 * (1 - ridge),
    ]);
  }
  for (const [a, b, c] of faces) if (kept[a] || kept[b] || kept[c]) g.face(a, b, c);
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
