import { Growth, blend, dice, mix, smooth, type Triple } from './growth';
import { GOLD, TURN, beside, folding, type Form } from './land-forms';

/** What grows in the red country, in the great deep and under the land. Each stands one unit tall. */

const line = (steps: number, at: (t: number) => Triple): Triple[] =>
  Array.from({ length: steps + 1 }, (_, i) => at(i / steps));

// ------------------------------------------------------------------------------ The red country
/**
 * A bladder of light gas on a long thread. It pulls straight up, or it would if the pull of the
 * ground were the same from one minute to the next.
 */
export const tether: Form = (far) => {
  const g = new Growth();
  const roll = dice(701);
  const sway = (t: number): Triple => [
    0.05 * Math.sin(t * 4.2) * t,
    0.72 * t,
    0.04 * Math.sin(t * 3.1 + 1) * t,
  ];
  if (!far)
    for (let i = 0; i < 6; i++) {
      const a = i * GOLD;
      const [c, s] = [Math.cos(a), Math.sin(a)];
      const long = 0.07 + 0.05 * roll();
      g.leaf(
        line(3, (t) => [c * long * t, 0.05 * Math.sin(t * 2.6) - 0.015, s * long * t]),
        beside(a),
        (t) => 0.035 * (1 - t),
        (t) => [blend(0x4a1f1c, 0xb8643c, t), 0],
      );
    }
  g.stem(
    line(far ? 4 : 12, sway),
    (t) => (far ? 0.009 : 0.0055) + 0.008 * (1 - t) ** 4,
    far ? 3 : 5,
    (t) => [blend(0x6b2c22, 0xe8a868, t), 0.55 * t * t],
  );
  const [tx, ty, tz] = sway(1);
  const meridians = 8;
  const shape = far
    ? [
        [0.27, 0.01],
        [0.2, 0.1],
        [0.1, 0.105],
        [-0.03, 0.01],
      ]
    : [
        [0.28, 0.004],
        [0.27, 0.045],
        [0.235, 0.092],
        [0.18, 0.122],
        [0.12, 0.118],
        [0.065, 0.085],
        [0.02, 0.045],
        [-0.03, 0.01],
      ];
  g.turned(
    shape.map(([y = 0, half = 0]) => [y, half] as const),
    far ? 6 : 24,
    (t, around) => {
      const seam = 0.5 + 0.5 * Math.cos(around * TURN * meridians);
      return [
        blend(blend(0xffd9a0, 0xd8643a, t), 0x7a2c28, 0.55 * smooth(seam, 0.78, 1)),
        0.62,
        0.5 * (1 - seam) * (1 - 0.6 * t) + 0.1,
      ];
    },
    { at: [tx, ty, tz], lobes: meridians, depth: far ? 0 : 0.06 },
  );
  for (let i = 0; i < (far ? 2 : 7); i++) {
    const a = i * GOLD;
    const [c, s] = [Math.cos(a) * 0.05, Math.sin(a) * 0.05];
    const long = 0.14 + 0.18 * roll();
    g.strip(
      line(far ? 1 : 4, (t) => [
        tx + c * (1 + 0.7 * t) + 0.012 * Math.sin(t * 9 + i),
        ty + 0.03 - long * t,
        tz + s * (1 + 0.7 * t),
      ]),
      beside(a),
      (t) => (far ? 0.012 : 0.006) + 0.01 * smooth(t, 0.8, 1),
      (t) => [blend(0x9c4030, 0xffd08a, t), 0.62 + 0.2 * t, 0.8 * smooth(t, 0.75, 1)],
    );
  }
  return g.build();
};

/** Two rows of bowed ribs along a low spine, that never quite close over whatever sits inside. */
export const ribs: Form = (far) => {
  const g = new Growth();
  const roll = dice(709);
  const spine = (t: number): Triple => [
    mix(-0.62, 0.62, t),
    0.04 + 0.06 * Math.sin(t * Math.PI),
    0.12 * Math.sin(t * 3.4 + 0.4),
  ];
  g.stem(
    line(far ? 3 : 9, spine),
    (t) => 0.034 * (0.35 + Math.sin(Math.PI * Math.min(1, t + 0.06))),
    far ? 3 : 6,
    () => [0x6a2e26, 0],
  );
  const pairs = far ? 5 : 10;
  for (let i = 0; i < pairs; i++) {
    const t = (i + 0.5) / pairs;
    const [x, y, z] = spine(t);
    const tall = (0.45 + 0.55 * Math.sin(Math.PI * t) ** 0.7) * (0.9 + 0.1 * roll());
    for (const side of [-1, 1]) {
      const out = 0.3 * tall * (0.9 + 0.2 * roll());
      const bow = (s: number): Triple => [
        x + 0.12 * s * (t - 0.35),
        y + tall * 0.94 * Math.sin(s * 1.75) ** 0.9,
        z + side * out * Math.sin(s * Math.PI * 0.86) * (1.05 - 0.2 * s),
      ];
      g.stem(
        line(far ? 3 : 8, bow),
        (s) => 0.02 * (1 - 0.8 * s) * (far ? 1.4 : 1),
        far ? 3 : 5,
        (s) => [
          blend(blend(0x7a3a2c, 0xd8a06a, s), 0xf6dcae, smooth(s, 0.7, 1)),
          0.05 * s * s,
          0.9 * smooth(s, 0.9, 1),
        ],
      );
    }
  }
  return g.build();
};

/** Saucers threaded on one stem, each tipped its own way. Whatever rain there is runs down them. */
export const saucers: Form = (far) => {
  const g = new Growth();
  const roll = dice(719);
  const bent = (t: number): Triple => [
    0.05 * Math.sin(t * 5),
    t * 0.98,
    0.05 * Math.sin(t * 4 + 2),
  ];
  g.stem(
    line(far ? 3 : 10, bent),
    (t) => 0.036 * (1 - 0.6 * t),
    far ? 4 : 7,
    (t) => [blend(0x4c2420, 0xa8583a, t), 0.03 * t],
  );
  const plates = far ? 5 : 9;
  for (let i = 0; i < plates; i++) {
    const t = 0.16 + (0.84 * i) / (plates - 1);
    const [x, y, z] = bent(t);
    const half = (0.27 * (1 - 0.72 * t) + 0.035) * (0.8 + 0.4 * roll());
    const tip: readonly [number, number] = [0, 0];
    const lift = 0.055 * (1 - 0.4 * t);
    g.turned(
      (far
        ? [
            [lift, 1],
            [0, 0.12],
            [-0.02, 0.1],
          ]
        : [
            [0.012, 0.05],
            [0.006, 0.55],
            [lift, 0.98],
            [lift * 0.9, 1.02],
            [lift * 0.1, 0.7],
            [-0.03, 0.12],
          ]
      ).map(([h = 0, w = 0]) => [h, w * half] as const),
      far ? 7 : 34,
      (s, around) => {
        const ray = 0.5 + 0.5 * Math.cos(around * TURN * 13);
        const under = s > (far ? 0.4 : 0.62);
        return [
          under
            ? blend(0x8a4a32, 0xffc27a, 0.4 * ray)
            : blend(blend(0x7a3428, 0xd89658, smooth(s, 0.1, 0.6)), 0xffe0a4, 0.35 * ray * s),
          0.03 * t,
          under ? 0.3 * ray : 0.5 * smooth(s, 0.36, 0.6),
        ];
      },
      { at: [x, y, z], lobes: 5, depth: far ? 0 : 0.07, turn: i * GOLD, lean: tip },
    );
  }
  return g.build();
};

/** Blades like broken red glass, out of one foot. They ring when the wind has sand in it. */
export const shards: Form = (far) => {
  const g = new Growth();
  const roll = dice(727);
  for (let i = 0; i < (far ? 6 : 13); i++) {
    const a = i * GOLD;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const tall = i ? 0.35 + 0.55 * roll() : 1;
    const out = i ? 0.2 + 0.34 * roll() : 0.05;
    const wide = 0.075 + 0.05 * roll();
    g.leaf(
      line(far ? 2 : 4, (t) => [
        c * (0.03 + out * t),
        tall * t * (1 - 0.1 * t) - 0.03,
        s * (0.03 + out * t),
      ]),
      beside(a + 0.5 * (roll() - 0.5)),
      (t) => wide * (t < 0.25 ? 0.6 + 1.6 * t : 1 - ((t - 0.25) / 0.75) ** 1.4),
      (t, edge) => [
        blend(blend(0x4a1420, 0xc8442c, t), 0xffc890, 0.7 * Math.abs(edge) * t + 0.25 * t * t),
        0.012 * t,
        0.25 * t * Math.abs(edge) + 0.5 * smooth(t, 0.85, 1),
      ],
      0.55,
    );
  }
  return g.build();
};

// ------------------------------------------------------------------------------ The great deep
/** A bowed stalk with a long drop of light at the end of it, and a collar of fringe over that. */
export const candle: Form = (far) => {
  const g = new Growth();
  const roll = dice(733);
  const stalks = far ? 1 : 3;
  for (let n = 0; n < stalks; n++) {
    const tall = n ? 0.35 + 0.2 * roll() : 1;
    const a = n * 2.3;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const reach = 0.2 * tall;
    // Up, over, and a little way down again.
    const bow = (t: number): Triple => {
      const over = smooth(t, 0.55, 1);
      return [
        c * (0.05 * n + reach * over),
        tall * (Math.sin(Math.min(1, t * 1.14) * 1.571) * 0.98 - 0.13 * smooth(t, 0.86, 1)) -
          (t ? 0.02 : 0.07),
        s * (0.05 * n + reach * over),
      ];
    };
    g.stem(
      line(far ? 5 : 14, bow),
      (t) => 0.018 * tall * (1.25 - t),
      far ? 3 : 6,
      (t) => [
        blend(0x1c2a34, 0x4f7f88, 0.5 * t + 0.35 * (0.5 + 0.5 * Math.sin(t * 60))),
        0.4 * t * t,
        0.1 * t,
      ],
    );
    const [x, y, z] = bow(1);
    g.turned(
      (far
        ? [
            [0.02, 0.012],
            [-0.05, 0.034],
            [-0.15, 0.002],
          ]
        : [
            [0.02, 0.01],
            [0, 0.024],
            [-0.045, 0.036],
            [-0.085, 0.03],
            [-0.125, 0.014],
            [-0.16, 0.001],
          ]
      ).map(([h = 0, w = 0]) => [h * tall, w * tall] as const),
      far ? 5 : 12,
      (t) => [blend(0xf4ffd8, 0xa8e0b0, t), 0.42, 1],
      { at: [x, y, z] },
    );
    for (let i = 0; i < (far ? 3 : 11); i++) {
      const b = i * GOLD;
      const long = 0.09 * tall * (0.8 + 0.5 * roll());
      g.strip(
        line(far ? 1 : 3, (t) => [
          x + Math.cos(b) * long * Math.sin(t * 1.8),
          y + 0.02 * tall + long * (0.35 * t - 0.95 * t * t),
          z + Math.sin(b) * long * Math.sin(t * 1.8),
        ]),
        beside(b),
        (t) => 0.014 * tall * (1 - 0.8 * t),
        (t) => [blend(0x2f5f70, 0xc8f0c0, t), 0.42 + 0.2 * t, 0.5 * t],
      );
    }
  }
  return g.build();
};

/** Black branches, all of them turned up at the end like arms that hold something. A light in each. */
export const candelabra: Form = (far) => {
  const g = new Growth();
  const roll = dice(739);
  const lights = (at: Triple, half: number, give: number) =>
    g.turned(
      far
        ? [
            [half * 1.6, 0],
            [half * 0.3, half],
            [-half, half * 0.3],
          ]
        : [
            [half * 1.5, 0],
            [half * 1.15, half * 0.6],
            [half * 0.25, half],
            [-half * 0.6, half * 0.74],
            [-half * 1.3, half * 0.25],
          ],
      far ? 3 : 7,
      // Bright at the tip, and dim where it sits in its cup, so that it has a shape.
      (t) => [blend(0xf2fff8, 0x3f8f8c, far ? 0.6 * t : t), give, 1 - 0.7 * t],
      { at },
    );
  g.stem(
    [
      [0, -0.04, 0],
      [0.012, 0.3, 0.01],
      [-0.01, 0.62, -0.012],
      [0, 0.94, 0],
    ],
    (t) => 0.034 * (1 - 0.72 * t),
    far ? 4 : 8,
    (t) => [blend(0x140f1a, 0x4a3a52, t), 0.02 * t],
  );
  lights([0, 0.965, 0], 0.017, 0.03);
  const arms = far ? 7 : 17;
  for (let i = 0; i < arms; i++) {
    const t = 0.2 + (0.66 * i) / arms;
    const a = i * GOLD;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const long = (0.36 - 0.26 * t) * (0.8 + 0.4 * roll());
    const rise = 0.2 * (0.7 + 0.5 * roll());
    const arm = (u: number): Triple => [
      c * long * Math.sin(u * 1.5),
      t + rise * (u ** 2.6 - 0.18 * Math.sin(u * 3)),
      s * long * Math.sin(u * 1.5),
    ];
    g.stem(
      line(far ? 2 : 6, arm),
      (u) => 0.012 * (1 - 0.6 * u),
      far ? 3 : 5,
      (u) => [blend(0x1c1522, 0x6a5468, u), 0.05 * u],
    );
    lights(arm(1), 0.013, 0.05);
    if (far) continue;
    // A smaller one off the side of it.
    const [bx, by, bz] = arm(0.55);
    const b = a + (i % 2 ? 1 : -1);
    const side = (u: number): Triple => [
      bx + Math.cos(b) * long * 0.42 * Math.sin(u * 1.5),
      by + rise * 0.7 * u ** 2,
      bz + Math.sin(b) * long * 0.42 * Math.sin(u * 1.5),
    ];
    g.stem(
      line(4, side),
      (u) => 0.0075 * (1 - 0.6 * u),
      4,
      (u) => [blend(0x33263a, 0x7a6478, u), 0.05],
    );
    lights(side(1), 0.0095, 0.06);
  }
  return g.build();
};

/** A tall vase spun out of glass threads. Something faint and warm goes on in the bottom of it. */
export const vase: Form = (far) => {
  const g = new Growth();
  const roll = dice(743);
  for (let n = 0; n < (far ? 2 : 3); n++) {
    const tall = n ? 0.4 + 0.25 * roll() : 1;
    const at: Triple = n ? [n === 1 ? 0.3 : -0.2, 0, n === 1 ? 0.1 : -0.26] : [0, 0, 0];
    const wall = (t: number) => 0.06 + 0.17 * Math.sin(t * 2.3) ** 1.4 + 0.05 * smooth(t, 0.8, 1);
    const steps = far ? 4 : 12;
    // Down the inside, and up the outside again.
    const profile = [
      ...Array.from({ length: far ? 2 : 6 }, (_, i) => {
        const t = 0.16 + (0.84 * i) / (far ? 1 : 5);
        return [t * tall, wall(t) * 0.86 * tall] as const;
      }),
      ...Array.from({ length: steps + 1 }, (_, i) => {
        const t = 1 - i / steps;
        return [t * tall - 0.03, wall(t) * tall] as const;
      }),
    ];
    const inner = (far ? 2 : 6) / (profile.length - 1);
    g.turned(
      profile,
      far ? 7 : 20,
      (step, around) => {
        const inside = step < inner;
        const up = inside ? step / inner : 1 - (step - inner) / (1 - inner);
        const thread =
          (0.5 + 0.5 * Math.cos(around * TURN * 10 + up * 9)) *
          (0.5 + 0.5 * Math.cos(around * TURN * 10 - up * 9));
        return [
          inside
            ? blend(0xffe2a0, 0x9cc8c0, up)
            : blend(blend(0x5c8890, 0xd8f0e4, up), 0xffffff, 0.5 * thread),
          0.02 * up,
          inside ? 0.85 * (1 - up) + 0.1 : 0.16 + 0.34 * thread * (1.1 - up),
        ];
      },
      { at, turn: n, lobes: 5, depth: far ? 0 : 0.05 },
    );
  }
  return g.build();
};

// ------------------------------------------------------------------------------ Under the land
/** A pale trunk and long boughs that fall over, each hung with bells. The light is in the bells. */
export const belltree: Form = (far) => {
  const g = new Growth();
  const roll = dice(751);
  const trunk = (t: number): Triple => [
    0.05 * Math.sin(t * 3.6),
    0.66 * t - 0.03,
    0.045 * Math.sin(t * 2.7 + 1),
  ];
  g.stem(
    line(far ? 3 : 10, trunk),
    (t) => 0.04 * (1 - 0.5 * t) + 0.045 * (1 - t) ** 7,
    far ? 5 : 11,
    (t, around) => [
      blend(
        blend(0x5a5846, 0xc8c8a4, t),
        0x3c3a30,
        0.35 * (0.5 + 0.5 * Math.cos(around * TURN * 5 + t * 14)),
      ),
      0,
    ],
  );
  const [x0, y0, z0] = trunk(1);
  const boughs = far ? 6 : 10;
  for (let i = 0; i < boughs; i++) {
    const a = i * GOLD + 0.3 * roll();
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const reach = 0.22 + 0.2 * roll();
    const high = 0.36 * (1 - (0.55 * i) / boughs);
    const bough = (t: number): Triple => [
      x0 + c * reach * t,
      y0 - 0.02 + high * Math.sin(t * 2.35) - 0.2 * t * t * t,
      z0 + s * reach * t,
    ];
    g.stem(
      line(far ? 3 : 8, bough),
      (t) => 0.015 * (1 - 0.8 * t) * (far ? 1.5 : 1),
      far ? 3 : 5,
      (t) => [blend(0xb8b894, 0x8a9a68, t), 0.05 * t * t],
    );
    for (const [k, at] of (far ? [0.98] : [0.5, 0.72, 0.88, 0.99]).entries()) {
      const [x, y, z] = bough(at);
      const drop = 0.05 + 0.07 * roll();
      const size = 0.027 * (0.7 + 0.6 * roll()) * (far ? 1.7 : 1);
      const give = 0.07 + 0.05 * k;
      g.strip(
        [
          [x, y, z],
          [x, y - drop, z],
        ],
        beside(a),
        () => 0.003,
        () => [0xa8a878, give],
      );
      g.turned(
        far
          ? [
              [0, 0.2],
              [-1.9, 1.1],
            ].map(([h = 0, w = 0]) => [h * size, w * size] as const)
          : [
              [0.1, 0.05],
              [-0.25, 0.55],
              [-1.1, 0.78],
              [-1.9, 1.25],
              [-1.7, 0.95],
              [-0.6, 0.3],
            ].map(([h = 0, w = 0]) => [h * size, w * size] as const),
        far ? 5 : 9,
        (t) => [blend(0xe8dca0, 0xfff2c4, t), give, 0.35 + 0.65 * t],
        { at: [x, y - drop, z] },
      );
    }
    if (far) continue;
    // Long narrow leaves along the top of the bough.
    for (let k = 0; k < 6; k++) {
      const t = 0.2 + 0.13 * k;
      const [x, y, z] = bough(t);
      const b = a + (k % 2 ? 1.1 : -1.1);
      g.leaf(
        line(3, (u) => [
          x + Math.cos(b) * 0.1 * u,
          y + 0.05 * Math.sin(u * 2.4) - 0.05 * u * u,
          z + Math.sin(b) * 0.1 * u,
        ]),
        beside(b),
        (u) => 0.024 * Math.sin(Math.PI * (0.12 + 0.88 * u)),
        (u) => [blend(0x55683e, 0xb4c084, u), 0.06 + 0.06 * u],
      );
    }
  }
  return g.build();
};

/** Fronds that have all grown towards one light, with gold along the edges. Local +X is that way. */
export const gilt: Form = (far) => {
  const g = new Growth();
  const roll = dice(757);
  const fronds = far ? 5 : 11;
  for (let i = 0; i < fronds; i++) {
    const a = ((i + 0.5) / fronds - 0.5) * 2.5 + 0.2 * (roll() - 0.5);
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const long = 0.75 + 0.35 * roll();
    const rise = 0.62 + 0.42 * roll();
    const rib = (t: number): Triple => [
      c * long * t ** 1.4,
      rise * Math.sin(t * 2) * (1 - 0.16 * t) - 0.02,
      s * long * t ** 1.4,
    ];
    if (far) {
      g.strip(
        line(3, rib),
        beside(a),
        (t) => 0.3 * Math.sin(Math.PI * (0.1 + 0.88 * t)),
        (t) => [blend(0x46562e, 0xcabf78, t), 0.16 * t, 0.2 * t],
      );
      continue;
    }
    g.stem(
      line(7, rib),
      (t) => 0.009 * (1 - 0.8 * t),
      3,
      (t) => [blend(0x3a3a26, 0xc8b060, t), 0.16 * t],
    );
    for (let k = 0; k < 13; k++) {
      const t = 0.14 + 0.066 * k;
      const [x, y, z] = rib(t);
      const w = 0.23 * Math.sin(Math.PI * (0.08 + 0.88 * t)) + 0.02;
      for (const side of [-1, 1]) {
        const b = a + side * 1.15;
        g.leaf(
          line(2, (u) => [
            x + Math.cos(b) * w * u,
            y + 0.03 * Math.sin(u * 3) - 0.06 * w * u * 4 * u,
            z + Math.sin(b) * w * u,
          ]),
          beside(b),
          (u) => 0.05 * Math.sin(Math.PI * (0.2 + 0.8 * u)),
          (u, edge) => [
            blend(blend(0x3c4d2a, 0x92a45a, u), 0xf0d880, 0.8 * Math.abs(edge) * u),
            0.16 * t + 0.05 * u,
            0.4 * Math.abs(edge) * u,
          ],
        );
      }
    }
  }
  return g.build();
};

/** Threads that hang from the roof, with a bead of light wherever one was once broken off. */
export const strings: Form = (far) => {
  const g = new Growth();
  const roll = dice(761);
  const many = far ? 4 : 9;
  for (let i = 0; i < many; i++) {
    const a = i * GOLD;
    const out = i ? 0.035 + 0.05 * roll() : 0;
    const [x, z] = [Math.cos(a) * out, Math.sin(a) * out];
    const long = i ? 0.3 + 0.6 * roll() : 1;
    const hang = (t: number): Triple => [
      x * (1 + 0.5 * t) + 0.006 * Math.sin(t * 7 + i),
      0.02 - long * t,
      z * (1 + 0.5 * t) + 0.006 * Math.cos(t * 6 + i),
    ];
    g.strip(
      line(far ? 2 : 8, hang),
      beside(a),
      () => (far ? 0.0035 : 0.0016),
      (t) => [blend(0x4c4a38, 0xa8a478, t), 0.3 * t * t, 0.08],
    );
    const beads = far ? 2 : 5;
    for (let k = 0; k < beads; k++) {
      const t = Math.min(1, 0.3 + (0.7 * (k + 1)) / beads - 0.05 * roll());
      const size = (0.0055 + 0.006 * roll()) * (far ? 1.6 : 1) * (0.7 + 0.6 * t);
      g.turned(
        far
          ? [
              [size * 1.5, 0],
              [0, size],
              [-size * 1.9, 0],
            ]
          : [
              [size * 1.5, 0],
              [size * 0.8, size * 0.62],
              [-size * 0.1, size],
              [-size * 1.1, size * 0.72],
              [-size * 1.9, 0],
            ],
        far ? 3 : 6,
        (s) => [blend(0xfff0c0, 0xf0d078, s), 0.3 * t * t, 1],
        { at: hang(t) },
      );
    }
  }
  return g.build();
};

/** A stalk with a bell of fine threads, leaning to the light. It opens and shuts as a breath does. */
export const chorister: Form = folding((far, open) => {
  const g = new Growth();
  const roll = dice(769);
  for (let n = 0; n < (far ? 2 : 4); n++) {
    const tall = n ? 0.45 + 0.35 * roll() : 0.86;
    const a = n * 2.1;
    const [x0, z0] = n ? [0.13 * Math.cos(a), 0.13 * Math.sin(a)] : [0, 0];
    const stalk = (t: number): Triple => [x0 + 0.2 * tall * t * t, tall * t - 0.02, z0];
    g.stem(
      line(far ? 2 : 6, stalk),
      (t) => 0.016 * (1 - 0.45 * t),
      far ? 3 : 5,
      (t) => [blend(0x6a6c4c, 0xe4e0bc, t), 0.12 * t * t],
    );
    const [x, y, z] = stalk(1);
    const threads = far ? 6 : 17;
    for (let i = 0; i < threads; i++) {
      const b = (i / threads) * TURN;
      const [c, s] = [Math.cos(b), Math.sin(b)];
      const long = 0.17 * (0.85 + 0.3 * roll());
      g.strip(
        line(far ? 2 : 4, (t) => {
          const wide = mix(0.02 + 0.03 * Math.sin(t * 3), 0.13 * Math.sin(t * 1.9), open);
          return [
            x + 0.06 * t + c * wide,
            y + long * t * mix(1, 0.72 - 0.3 * t, open),
            z + s * wide,
          ];
        }),
        [-s, 0, c],
        (t) => (far ? 0.04 : 0.016) * (1 - 0.55 * t),
        (t) => [blend(0xd8d4a0, 0xfff6d0, t), 0.14 + 0.1 * t, 0.15 + 0.85 * smooth(t, 0.55, 1)],
      );
    }
  }
  return g;
});
