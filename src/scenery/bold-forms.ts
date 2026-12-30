import { Growth, blend, dice, mix, smooth, type Triple } from './growth';
import { GOLD, TURN, arc, beside, folding, type Form } from './land-forms';

/** The plants that give each part of the land its own outline. Each stands one unit tall. */

/** A swollen trunk that holds a year of rain, with a few short arms and a tuft on each. */
export const bottle: Form = (far) => {
  const g = new Growth();
  const roll = dice(131);
  const girth = (t: number) =>
    0.052 + 0.135 * Math.sin(Math.PI * Math.min(1, t * 1.12 + 0.1)) ** 1.5 * (1 - 0.35 * t);
  const steps = far ? 5 : 12;
  g.turned(
    Array.from({ length: steps + 1 }, (_, i) => {
      const t = 1 - i / steps;
      return [t * 0.66 - 0.03, girth(t)] as const;
    }),
    far ? 7 : 18,
    (s, around) => {
      const t = 1 - s;
      const ring = 0.5 + 0.5 * Math.sin(t * 46);
      return [
        blend(
          blend(
            0x5b4a5e,
            blend(0xc7b3bd, 0x9c8fae, 0.5 + 0.5 * Math.sin(around * TURN * 9)),
            t * 2,
          ),
          0x6d5866,
          0.35 * ring * (1 - t * 0.4),
        ),
        0,
      ];
    },
    { lobes: 9, depth: far ? 0 : 0.045 },
  );
  const arms = far ? 4 : 7;
  for (let i = 0; i < arms; i++) {
    const angle = i * GOLD + 0.4 * roll();
    const [x, z] = [Math.cos(angle), Math.sin(angle)];
    const reach = 0.1 + 0.11 * roll();
    const top = 0.74 + 0.16 * roll();
    const spine: Triple[] = [
      [x * 0.02, 0.58, z * 0.02],
      [x * reach * 0.75, mix(0.58, top, 0.4), z * reach * 0.75],
      [x * reach, top, z * reach],
    ];
    g.stem(
      spine,
      (t) => 0.027 * (1 - 0.45 * t),
      far ? 3 : 6,
      (t) => [blend(0x9c8fae, 0x6f5d72, t), 0.02 * t],
    );
    // A rosette of straps. Every one of them is held up to the light.
    const straps = far ? 5 : 13;
    for (let k = 0; k < straps; k++) {
      const a = k * GOLD + i;
      const rise = 0.5 + 0.5 * (k / straps);
      const long = 0.12 + 0.05 * roll();
      const [fx, fz] = [Math.cos(a), Math.sin(a)];
      const path = [0, 0.5, 1].map((t): Triple => [
        x * reach + fx * long * t * (1.1 - 0.5 * rise),
        top + long * (rise * 1.1 * t - 0.75 * t * t * (1.15 - rise)),
        z * reach + fz * long * t * (1.1 - 0.5 * rise),
      ]);
      const skin = (t: number, edge = 0) =>
        [
          blend(blend(0x2f5f5e, 0x6fb7a0, t), 0xf3e2a4, smooth(t, 0.7, 1) * (edge ? 1 : 0.6)),
          0.05 + 0.12 * t,
          0.35 * smooth(t, 0.75, 1),
        ] as const;
      const width = (t: number) => (far ? 0.05 : 0.03) * (1 - t ** 3);
      if (far) g.strip(path, beside(a), width, skin);
      else g.leaf(path, beside(a), width, skin, 0.5);
    }
  }
  return g.build();
};

/**
 * One great leaf on a short stalk, held square to the wind like a sail. A field of them all faces the
 * same way. Local +X is where the wind goes.
 */
export const sail: Form = (far) => {
  const g = new Growth();
  const roll = dice(137);
  for (let n = 0; n < 3; n++) {
    const tall = n ? 0.34 + 0.2 * roll() : 1;
    const [x0, z0] = n
      ? [0.08 * (roll() - 0.5), (n === 1 ? 1 : -1) * (0.2 + 0.1 * roll())]
      : [0, 0];
    const steps = far ? 4 : 11;
    const ribs = far ? 4 : 10;
    const wide = 0.36 * tall;
    let before = -1;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const half = wide * Math.sin(Math.PI * Math.min(1, 0.03 + t * 0.94)) ** 0.62 * (1 - 0.28 * t);
      const first = [...Array(ribs + 1).keys()].map((k) => {
        const s = (k / ribs) * 2 - 1;
        const vein = far ? 0.3 : 0.5 + 0.5 * Math.cos((s * 5 + t * 0.6 * Math.sign(s)) * TURN);
        const rim = Math.max(smooth(Math.abs(s), 0.82, 1), smooth(t, 0.9, 1));
        // The middle of it is blown out, and the top leans after that.
        const belly = 0.17 * tall * (1 - s * s) * Math.sin(Math.PI * t) + 0.2 * tall * t * t;
        const tatter = far ? 0 : 0.02 * Math.sin(s * 19 + n) * rim;
        return g.point(
          x0 + belly + 0.012 * vein,
          (0.12 + 0.88 * t + tatter) * tall,
          z0 + s * half,
          [
            blend(
              blend(blend(0x3a1c33, 0xa83f5c, t * 0.9 + 0.1), 0xe88f6a, 0.55 * vein * (0.4 + t)),
              0xffd9a0,
              0.7 * rim,
            ),
            0.02 + 0.1 * t * (0.5 + 0.5 * Math.abs(s)),
            0.12 + 0.55 * vein * t + 0.3 * rim,
          ],
        );
      })[0];
      if (first === undefined) continue;
      if (before >= 0)
        for (let k = 0; k < ribs; k++) {
          g.face(before + k, first + k, first + k + 1);
          g.face(before + k, first + k + 1, before + k + 1);
        }
      before = first;
    }
    g.stem(
      [
        [x0 - 0.02, -0.03, z0],
        [x0 + 0.01, 0.1 * tall, z0],
        [x0 + 0.17 * tall * 0.9, 0.55 * tall, z0],
        [x0 + 0.2 * tall, 0.97 * tall, z0],
      ],
      (t) => 0.021 * tall * (1 - 0.75 * t),
      far ? 3 : 5,
      (t) => [blend(0x2a1826, 0x74304a, t), 0.02 + 0.1 * t * t],
    );
  }
  return g.build();
};

/** Black glassy twigs that branch and branch, with an ember on the end of each. */
export const wire: Form = (far) => {
  const g = new Growth();
  const roll = dice(149);
  const twig = (from: Triple, way: Triple, long: number, depth: number): void => {
    const to: Triple = [from[0] + way[0] * long, from[1] + way[1] * long, from[2] + way[2] * long];
    const thin = 0.013 * 0.66 ** depth;
    g.stem(
      [from, to],
      (t) => (far ? 1.9 : 1) * thin * (1 - 0.3 * t),
      3,
      (t) => [blend(0x1d1a24, 0x54465e, (depth + t) / 3.4), 0.04 * depth],
    );
    if (depth >= (far ? 1 : 2)) {
      g.turned(
        [
          [0.022, 0],
          [0, 0.016],
          [-0.02, 0],
        ],
        far ? 3 : 4,
        () => [0xff9a5c, 0.04 * depth, 0.9],
        { at: to },
      );
      return;
    }
    const forks = far ? 2 : 3;
    for (let i = 0; i < forks; i++) {
      const a = (i / forks) * TURN + roll() * 2;
      const next: Triple = [
        way[0] * 0.7 + Math.cos(a) * 0.62,
        way[1] * 0.8 + 0.18 * roll(),
        way[2] * 0.7 + Math.sin(a) * 0.62,
      ];
      const size = Math.hypot(...next);
      twig(to, [next[0] / size, next[1] / size, next[2] / size], long * 0.76, depth + 1);
    }
  };
  for (let i = 0; i < (far ? 4 : 6); i++) {
    const a = i * GOLD;
    const out = 0.35 + 0.3 * roll();
    const size = Math.hypot(out, 1);
    twig(
      [Math.cos(a) * 0.02, -0.02, Math.sin(a) * 0.02],
      [(Math.cos(a) * out) / size, 1 / size, (Math.sin(a) * out) / size],
      0.34 + 0.08 * roll(),
      0,
    );
  }
  return g.build();
};

/** A slim trunk wound round nothing, with a long leaf at every half turn, like steps. */
export const corkscrew: Form = (far) => {
  const g = new Growth();
  const roll = dice(151);
  const at = (t: number): Triple => {
    const a = t * TURN * 2.6;
    const r = 0.052 * Math.sin(Math.PI * Math.min(1, t * 1.05)) + 0.004;
    return [Math.cos(a) * r, t * 0.97 - 0.03, Math.sin(a) * r];
  };
  const steps = far ? 10 : 30;
  g.stem(
    Array.from({ length: steps + 1 }, (_, i) => at(i / steps)),
    (t) => 0.021 * (1 - 0.68 * t) + 0.018 * (1 - t) ** 8,
    far ? 4 : 7,
    (t, around) => [
      blend(
        blend(0x2d3542, 0x5f8f8d, smooth(t, 0, 0.6)),
        0xe7c98a,
        0.5 * smooth(Math.sin(around * TURN + t * 40), 0.2, 0.9),
      ),
      0.05 * t * t,
    ],
  );
  const leaves = far ? 9 : 17;
  for (let i = 0; i < leaves; i++) {
    const t = 0.2 + 0.78 * (i / (leaves - 1));
    const a = t * TURN * 2.6 + (i % 2) * Math.PI + 0.3 * roll();
    const foot = at(t);
    const long = (0.05 + 0.15 * Math.sin(Math.PI * (0.18 + 0.72 * t))) * (0.85 + 0.3 * roll());
    const [x, z] = [Math.cos(a), Math.sin(a)];
    const path = (far ? [0, 0.5, 1] : [0, 0.25, 0.5, 0.75, 1]).map((s): Triple => [
      foot[0] + x * long * s,
      foot[1] + long * (0.42 * Math.sin(Math.PI * s * 0.7) - 0.34 * s * s),
      foot[2] + z * long * s,
    ]);
    const give = 0.05 * t * t;
    const skin = (s: number, edge = 0) =>
      [
        blend(blend(0x7a4a2c, 0xe9a24c, s), 0xfff0b8, smooth(s, 0.6, 1) * (edge ? 0.9 : 0.4)),
        give + 0.07 * s,
        0.25 + 0.5 * smooth(s, 0.5, 1),
      ] as const;
    const width = (s: number) => 0.062 * Math.sin(Math.PI * Math.min(1, 0.12 + 0.88 * s)) ** 0.8;
    if (far) g.strip(path, beside(a), width, skin);
    else g.leaf(path, beside(a), width, skin, 0.45);
  }
  return g.build();
};

/** Bent over for life by the wind on the heights, all of it streaming off to one side. Local +X. */
export const flag: Form = (far) => {
  const g = new Growth();
  const roll = dice(157);
  const trunk = (t: number): Triple => [
    0.44 * t ** 1.7,
    0.82 * Math.sin((Math.PI / 2) * Math.min(1, t * 1.02)) - 0.03,
    0.03 * Math.sin(t * 6),
  ];
  const steps = far ? 4 : 10;
  g.stem(
    Array.from({ length: steps + 1 }, (_, i) => trunk(i / steps)),
    (t) => 0.033 * (1 - 0.6 * t) + 0.03 * (1 - t) ** 5,
    far ? 4 : 7,
    (t, around) => [
      blend(
        blend(0x3c3036, 0x8f7a78, t),
        0xd6c3b0,
        0.4 * smooth(Math.sin(around * TURN * 2), 0, 1),
      ),
      0.02 * t,
    ],
  );
  const tails = far ? 9 : 26;
  for (let i = 0; i < tails; i++) {
    const t = 0.42 + 0.58 * ((i + 0.5) / tails);
    const foot = trunk(t);
    const spread = (roll() - 0.5) * 1.1;
    const long = 0.3 + 0.26 * roll();
    const lift = 0.16 * roll() + 0.1 * (1 - Math.abs(spread));
    const path = (far ? [0, 0.5, 1] : [0, 0.17, 0.35, 0.53, 0.7, 0.86, 1]).map((s): Triple => [
      foot[0] + long * s * (1 - 0.18 * Math.abs(spread)),
      foot[1] + lift * Math.sin(Math.PI * Math.min(1, s * 0.85)) - 0.05 * s * s,
      foot[2] + spread * long * 0.5 * s,
    ]);
    const pale = roll();
    g.strip(
      path,
      [0, 0.55, 0.83],
      (s) => (far ? 0.062 * (1 - 0.75 * s * s) : 0.034 * (1 - s ** 2.4)),
      (s) => [
        blend(
          blend(0x2f4a4c, pale > 0.6 ? 0x9fb86a : 0x5f9a86, s * 1.4),
          0xf2efc4,
          smooth(s, 0.6, 1),
        ),
        0.05 + 0.3 * s * s,
        0.3 * smooth(s, 0.7, 1),
      ],
    );
  }
  return g.build();
};

/** Hollow stalks of all lengths, open at the top. The wind blows across them. */
export const pipes: Form = (far) => {
  const g = new Growth();
  const roll = dice(163);
  const count = far ? 6 : 13;
  for (let i = 0; i < count; i++) {
    const a = i * GOLD;
    const away = 0.05 + 0.062 * Math.sqrt(i) * (far ? 1.4 : 1);
    const high = (i === 0 ? 1 : 0.3 + 0.62 * roll()) * (1 - 0.018 * i);
    const r = 0.026 + 0.02 * roll();
    const at: Triple = [Math.cos(a) * (i ? away : 0), 0, Math.sin(a) * (i ? away : 0)];
    const lean: readonly [number, number] = [Math.cos(a) * 0.09, Math.sin(a) * 0.09];
    const wall = (y: number, half: number) => [y * high, half] as const;
    g.turned(
      far
        ? [wall(0.9, 0.004), wall(1, r * 1.25), wall(0.8, r), wall(-0.05, r * 0.9)]
        : [
            // Down inside it first, then over the lip and down the outside.
            wall(0.78, r * 0.5),
            wall(0.93, r * 0.86),
            wall(1, r * 1.45),
            wall(0.985, r * 1.5),
            wall(0.93, r * 1.02),
            wall(0.62, r * 0.9),
            wall(0.6, r * 1.12),
            wall(0.57, r * 0.92),
            wall(0.3, r),
            wall(0.28, r * 1.2),
            wall(0.25, r * 1.02),
            wall(-0.05, r * 1.1),
          ],
      far ? 5 : 9,
      (s) => {
        const inside = s < (far ? 0.2 : 0.15);
        const lip = !inside && s < (far ? 0.5 : 0.32);
        return [
          inside
            ? 0x35203e
            : lip
              ? 0xf2d3e0
              : blend(
                  blend(0x8c6aa8, 0x5a7fa0, roll() * 0.4 + s * 0.6),
                  0x2c2c40,
                  smooth(s, 0.7, 1),
                ),
          0.03 * (1 - s),
          inside ? 0.8 : lip ? 0.6 : 0,
        ];
      },
      { at, lean },
    );
  }
  return g.build();
};

/** Leaves as wide as a table on thick stalks. There is room to stand under the largest. */
export const broadleaf: Form = (far) => {
  const g = new Growth();
  const roll = dice(167);
  const leaves = far ? 4 : 6;
  for (let i = 0; i < leaves; i++) {
    const a = i * GOLD + 0.5 * roll();
    const high = (0.94 - 0.13 * i) * (0.92 + 0.12 * roll());
    const out = 0.12 + 0.07 * i;
    const spine = arc(a, 0.02, out, high, 0.1, far ? 2 : 6);
    g.stem(
      spine,
      (t) => 0.02 * (1 - 0.5 * t),
      far ? 3 : 5,
      (t) => [blend(0x5a2f4a, 0xb8668a, t), 0.1 * t * t],
    );
    const [cx, cy, cz] = spine[spine.length - 1] ?? [0, 1, 0];
    const r = 0.27 - 0.018 * i;
    const sides = far ? 7 : 18;
    // A dish that tips outward, notched where the stalk meets it, with a scalloped rim.
    const rings = far ? [0.05, 1] : [0.04, 0.35, 0.72, 1];
    let before = -1;
    for (const share of rings) {
      let first = -1;
      for (let k = 0; k < sides; k++) {
        const b = (k / sides) * TURN;
        const vein = 0.5 + 0.5 * Math.cos(b * 9);
        const notch = 1 - 0.5 * smooth(Math.cos(b), 0.86, 1);
        const wave = share === 1 && !far ? 0.93 + 0.1 * vein : 1;
        const d = r * share * wave * notch;
        const [lx, lz] = [-Math.cos(b) * d, Math.sin(b) * d];
        const x = Math.cos(a) * lx - Math.sin(a) * lz;
        const z = Math.sin(a) * lx + Math.cos(a) * lz;
        const y = 0.34 * r * share ** 2 - 0.3 * lx - 0.05 * share * vein * r;
        const n = g.point(cx + x, cy + y - 0.02, cz + z, [
          blend(
            blend(0x274a44, 0x4f8f6c, share),
            share > 0.95 ? 0xe59ab0 : 0xc8d98a,
            share > 0.95 ? 0.7 : 0.55 * vein * share,
          ),
          0.1 + 0.12 * share,
          0.3 * vein * share,
        ]);
        if (first < 0) first = n;
      }
      if (before >= 0)
        for (let k = 0; k < sides; k++) {
          const j = (k + 1) % sides;
          g.face(before + k, first + j, first + k);
          g.face(before + k, before + j, first + j);
        }
      before = first;
    }
  }
  return g.build();
};

/** A paper-thin bag of spores on a stalk. It swells and sinks, as if it were asleep. */
export const puff: Form = folding((far, full) => {
  const g = new Growth();
  const roll = dice(173);
  for (let i = 0; i < 3; i++) {
    const high = i ? 0.35 + 0.2 * roll() : 0.68;
    const a = i * 2.2;
    const [x, z] = i ? [Math.cos(a) * 0.26, Math.sin(a) * 0.26] : [0, 0];
    const r = (i ? 0.13 : 0.27) * mix(0.8, 1, full);
    g.stem(
      [
        [x * 0.5, -0.03, z * 0.5],
        [x * 0.9 + 0.02, high * 0.5, z * 0.9],
        [x, high - r * 0.7, z],
      ],
      (t) => 0.026 * (1 - 0.3 * t),
      far ? 3 : 8,
      (t) => [blend(0x6a4a3c, 0xe2c9a4, t), 0.12 * t * t],
    );
    g.turned(
      (far ? [1, 0, -1] : [1, 0.94, 0.78, 0.45, 0, -0.45, -0.78, -0.94, -1]).map((s) => {
        const y = r * s * mix(0.94, 0.8, full);
        return [y, r * Math.sqrt(Math.max(0, 1 - s * s)) + (s === 1 ? 0.012 : 0)] as const;
      }),
      far ? 6 : 28,
      (s, around) => [
        blend(
          blend(0xfff2d6, 0xf0b9a4, s),
          0xb86f6e,
          0.5 * smooth(Math.sin(around * TURN * 7), 0.4, 1) + (s < 0.05 ? 0.4 : 0),
        ),
        0.13,
        0.45 + 0.3 * s,
      ],
      { at: [x, high, z], lobes: 7, depth: 0.03 },
    );
  }
  return g;
});

/** What is left of a tree that came down: a hollow trunk, half sunk, with new life all along it. */
export const log: Form = (far) => {
  const g = new Growth();
  const roll = dice(179);
  // It lies along X, and is as thick through as it is told to be tall.
  const spine = Array.from({ length: far ? 4 : 11 }, (_, i): Triple => {
    const t = i / (far ? 3 : 10);
    return [(t - 0.5) * 3.4, 0.36 + 0.05 * Math.sin(t * 5), 0.16 * Math.sin(t * 3.4)];
  });
  g.stem(
    spine,
    (t) => 0.44 * (1 - 0.42 * t) * (1 + 0.05 * Math.sin(t * 31)),
    far ? 6 : 11,
    (t, around) => {
      const top = smooth(Math.sin(around * TURN), 0.1, 0.8);
      return [
        blend(
          blend(0x5b4a4a, 0xa28d80, 0.5 + 0.5 * Math.sin(around * TURN * 6 + t * 5)),
          0x6f9c6a,
          0.75 * top * smooth(Math.sin(t * 17), -0.3, 0.4),
        ),
        0,
      ];
    },
  );
  if (!far)
    for (let i = 0; i < 9; i++) {
      const t = 0.1 + 0.8 * roll();
      const n = Math.round(t * (spine.length - 1));
      const [x, y, z] = spine[n] ?? [0, 0, 0];
      const side = roll() > 0.5 ? 1 : -1;
      const r = 0.12 + 0.14 * roll();
      g.turned(
        [
          [0.05, 0],
          [0.045, r * 0.7],
          [0, r],
          [-0.03, r * 0.8],
          [-0.02, 0],
        ],
        9,
        (s) => [blend(blend(0xc06a58, 0xffdcae, s * 1.5), 0x7d4a4e, smooth(s, 0.6, 1)), 0, 0.5 * s],
        { at: [x, y + 0.06 + 0.2 * roll(), z + side * 0.4 * (1 - 0.42 * t)] },
      );
    }
  return g.build();
};
