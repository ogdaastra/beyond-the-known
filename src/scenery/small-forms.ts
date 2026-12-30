import { Growth, blend, dice, mix, smooth, type Triple } from './growth';
import { GOLD, TURN, arc, beside, downy, folding, type Form } from './land-forms';

/** What covers the ground and hangs from the rock. Each is one unit tall, or one unit long. */

/** Long soft hair, combed one way by the wind. Local +X is where the wind goes. */
export const mane: Form = downy((far) => {
  const g = new Growth();
  const roll = dice(211);
  // It grows in tussocks: a few feet of unequal size, and every blade leans out of its own.
  const feet = [
    [0.1, -0.08, 1, 8],
    [-0.62, 0.3, 0.74, 5],
    [0.52, 0.58, 0.86, 6],
    [0.34, -0.78, 0.62, 4],
    [-0.5, -0.62, 0.5, 3],
  ] as const;
  const blades = far
    ? feet.flatMap((foot) => (foot[3] > 4 ? [foot, foot, foot] : [foot]))
    : feet.flatMap((foot) => Array.from({ length: foot[3] }, () => foot));
  for (const [i, [fx, fz, size]] of blades.entries()) {
    const a = i * 2.1 + 1.3 * roll();
    const lean = roll();
    const [x, z] = [
      fx + Math.cos(a) * 0.09 * (0.3 + lean) * size,
      fz + Math.sin(a) * 0.09 * (0.3 + lean) * size,
    ];
    // The ones in the middle are tall and nearly upright, and those round them short and bent.
    const high = size * (1.12 - 0.62 * lean) * (0.85 + 0.3 * roll());
    // All of it leans a little with the wind that blows off the sea.
    const over = 0.2 + Math.cos(a) * (0.12 + 0.42 * lean) * size;
    const veer = Math.sin(a) * (0.12 + 0.42 * lean) * size;
    const tone = roll();
    // Each is twisted its own way, so that there is no side from which all of them are thin.
    const twist = 1.93 + 1.9 * (roll() - 0.5);
    const path = (far ? [0, 0.6, 1] : [0, 0.32, 0.66, 1]).map((t): Triple => [
      x + over * t * t,
      high * (1.18 * t - 0.34 * t ** 3) - 0.03 * (1 - t),
      z + veer * t * t,
    ]);
    g.strip(
      path,
      [Math.cos(twist), 0, Math.sin(twist)],
      (t) => (far ? 0.15 : 0.05) * (1 - t ** 1.8),
      (t) => [
        blend(
          blend(0x5a4438, tone > 0.5 ? 0xc0946c : 0xaa9a6a, smooth(t, 0, 0.5)),
          0xfff0d2,
          smooth(t, 0.45, 1),
        ),
        0.9 * t * t,
      ],
    );
  }
  return g.build();
});

/** Shaggy hair of a bank. It springs out of the slope and falls down it. Local +Z is downhill. */
export const thatch: Form = downy((far) => {
  const g = new Growth();
  const roll = dice(263);
  const count = far ? 8 : 24;
  for (let i = 0; i < count; i++) {
    const side = 2 * ((i + 0.5) / count) - 1;
    const start: Triple = [side * 0.34, -0.04, 0.22 * (roll() - 0.5)];
    const long = (0.66 + 0.34 * roll()) * (1 - 0.3 * side * side);
    const high = 0.2 + 0.16 * roll();
    const veer = side * 0.24 + 0.16 * (roll() - 0.5);
    const tone = roll();
    const path = (far ? [0, 0.45, 1] : [0, 0.12, 0.3, 0.6, 1]).map((t): Triple => [
      start[0] + veer * t,
      start[1] + high * Math.sin(Math.PI * Math.min(1, 1.06 * t) ** 0.7),
      start[2] + long * t,
    ]);
    g.strip(
      path,
      [Math.cos(tone * 2 - 1), 0.5 * (tone - 0.5), 0],
      (t) => (far ? 0.15 : 0.052) * (1 - t ** 1.7),
      (t) => [
        blend(
          blend(0x4c4034, tone > 0.55 ? 0x9a9460 : 0xa88a5e, smooth(t, 0, 0.45)),
          0xfbeccb,
          smooth(t, 0.4, 1),
        ),
        0.7 * t * t,
      ],
    );
  }
  return g.build();
});

/** Low sprigs that need next to nothing, scattered wide of one foot. */
export const sprig: Form = downy((far) => {
  const g = new Growth();
  const roll = dice(307);
  const count = far ? 5 : 9;
  for (let i = 0; i < count; i++) {
    const a = i * GOLD;
    const away = 0.95 * Math.sqrt((i + 0.4) / count);
    const [x, z] = [Math.cos(a) * away, Math.sin(a) * away];
    const size = 0.5 + 0.5 * roll();
    const leaves = far ? 2 : 4;
    const ripe = roll() > 0.7;
    for (let k = 0; k < leaves; k++) {
      const b = (k / leaves) * TURN + i;
      const [c, s] = [Math.cos(b), Math.sin(b)];
      const long = 0.2 * size;
      const spine: Triple[] = [
        [x, -0.04, z],
        [x + c * long * 0.55, 0.62 * size, z + s * long * 0.55],
        [x + c * long, 0.95 * size, z + s * long],
      ];
      g.strip(
        far ? spine.filter((_, n) => n !== 1) : spine,
        [-s, 0, c],
        (t) => (far ? 0.2 : 0.11) * size * (1 - t * t),
        (t) => [
          blend(blend(0x4a3f3c, 0xbfae8a, smooth(t, 0, 0.6)), ripe ? 0xff9a8a : 0xfff3d0, t * t),
          0.4 * t * t,
        ],
      );
    }
  }
  return g.build();
});

/** One flower: a ring of petals round `at`, from shut (0) to wide open (1). */
function flower(
  g: Growth,
  [x, y, z]: Triple,
  r: number,
  petals: number,
  open: number,
  far: boolean,
  give: number,
  tone: (t: number, edge: number) => readonly [number, number],
): void {
  const lean = mix(1.42, 0.24, open);
  for (let k = 0; k < petals; k++) {
    const a = (k / petals) * TURN;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const point = (t: number): Triple => {
      const out = r * t * Math.cos(lean - 0.35 * t * open) * mix(0.8, 1, open);
      const up = r * t * Math.sin(lean - 0.75 * t * open);
      return [x + c * out, y + up, z + s * out];
    };
    const width = (t: number) =>
      r *
      mix(0.42, 0.9, open) *
      Math.sin(Math.PI * Math.min(1, 0.1 + 0.8 * t)) *
      Math.sqrt(1 - t ** 5);
    g.strip(
      far ? [point(0.9), point(0)] : [point(0), point(0.35), point(0.65), point(0.87), point(1)],
      [-s, 0, c],
      (t) => (far ? 0.8 * r * mix(0.42, 0.9, open) * (1 - t) : width(t)),
      (t) => {
        const [tint, glow] = tone(far ? 1 - t : t, 0);
        return [tint, give, glow];
      },
    );
  }
}

/** A handful of stars on thin stalks. They follow the day, and are shut by dark. */
export const bloom: Form = folding((far, open) => {
  const g = new Growth();
  const roll = dice(223);
  for (let i = 0; i < (far ? 4 : 8); i++) {
    const a = i * GOLD;
    const high = 0.5 + 0.44 * roll();
    const spine = arc(a, 0.03 + 0.05 * roll(), 0.12 + 0.36 * roll(), high, 0.06, far ? 1 : 2);
    const stalk = (t: number) => [blend(0x43553c, 0x9fb06a, t), 0.7 * t * t] as const;
    if (far) g.strip(spine, beside(a), () => 0.022, stalk);
    else g.stem(spine, (t) => 0.009 * (1 - 0.3 * t), 3, stalk);
    const top = spine[spine.length - 1] ?? [0, 1, 0];
    const r = (far ? 0.17 : 0.14) * (0.8 + 0.4 * roll());
    flower(g, top, r, far ? 3 : 6, open, far, 0.7, (t, edge) => [
      blend(blend(0xffd873, 0xffffff, smooth(t, 0.05, 0.3)), 0xe4d4ff, edge === 0 ? 0 : 0.5 * t),
      0.25 * t,
    ]);
    if (far) continue;
    // Leaves near the foot.
    const b = a + 1.3;
    g.strip(
      arc(b, 0.02, 0.2, 0.2 + 0.12 * roll(), 0.8, 3),
      beside(b),
      (t) => 0.055 * (1 - t * t),
      (t) => [blend(0x3b4c34, 0x93a860, t), 0.3 * t * t],
    );
  }
  return g;
});

/** Pale horns that only open after dark, and are lit from inside. */
export const nightbell: Form = folding((far, open) => {
  const g = new Growth();
  const roll = dice(227);
  for (let i = 0; i < (far ? 3 : 5); i++) {
    const a = i * GOLD + 0.8;
    const high = (0.92 - 0.12 * i) * (0.88 + 0.16 * roll());
    const spine = arc(a, 0.02, 0.13 + 0.05 * i, high, 0.24, far ? 2 : 5);
    const stalk = (t: number) => [blend(0x2b3346, 0x7f8fb4, t), 0.6 * t * t] as const;
    if (far) g.strip(spine, beside(a), () => 0.026, stalk);
    else g.stem(spine, (t) => 0.014 * (1 - 0.4 * t), 3, stalk);
    const [x, y, z] = spine[spine.length - 1] ?? [0, 1, 0];
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const r = 0.13 * mix(0.3, 1, open);
    const sides = far ? 5 : 25;
    g.turned(
      far
        ? [
            [0.2, r],
            [-0.02, 0.012],
          ]
        : [
            [0.205, r * 1.14],
            [0.19, r * 0.86],
            [0.12, r * 0.42 + 0.01],
            [0.05, 0.026],
            [-0.02, 0.013],
          ],
      sides,
      (t, around) => [
        blend(
          blend(0xf4f6ff, 0x9fb2f0, t * 1.3),
          0x6a5ab0,
          0.45 * smooth(Math.sin(around * TURN * 5), 0.3, 1) + 0.3 * t,
        ),
        0.6,
        0.35 + 0.65 * (1 - t),
      ],
      { at: [x, y, z], lobes: 5, depth: far ? 0 : 0.12 * open, lean: [c * 0.5, s * 0.5] },
    );
  }
  for (let i = 0; i < (far ? 3 : 6); i++) {
    const a = i * GOLD + 2;
    g.leaf(
      arc(a, 0.02, 0.26, 0.24, 1, far ? 2 : 3),
      beside(a),
      (t) => 0.1 * Math.sin(Math.PI * Math.min(1, 0.15 + 0.85 * t)),
      (t, edge) => [blend(0x2f4048, edge === 0 ? 0xa7c2b0 : 0x5f7f7c, t), 0.15 * t],
    );
  }
  return g;
});

/** Thick pointed leaves in a spiral, as regular as something made. */
export const rosette: Form = (far) => {
  const g = new Growth();
  const count = far ? 13 : 44;
  for (let i = 0; i < count; i++) {
    const t = i / (count - 1);
    const a = i * GOLD;
    // The outermost lie almost flat, and the newest stand up in the middle.
    const long = mix(1, 0.2, t ** 0.8);
    const lift = mix(0.16, 1.34, t ** 0.9);
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const path = (far ? [0, 0.6, 1] : [0, 0.45, 0.8, 1]).map((u): Triple => [
      c * long * u * Math.cos(lift),
      0.03 + long * u * Math.sin(lift) * 0.92 + 0.14 * long * u * u * (1 - t),
      s * long * u * Math.cos(lift),
    ]);
    const skin = (u: number, edge = 0) =>
      [
        blend(
          blend(blend(0x39506a, 0x7f97b4, u), 0xb9d0c4, 0.5 * t),
          0xff9d86,
          smooth(u, 0.68, 1) * (edge ? 1 : 0.75) * (1 - 0.4 * t),
        ),
        0,
        0.4 * smooth(u, 0.8, 1),
      ] as const;
    const width = (u: number) => 0.34 * long ** 0.8 * (0.62 + 0.9 * u) * (1 - u ** 3.4);
    if (far) g.strip(path, beside(a), width, skin);
    else g.leaf(path, beside(a), width, skin, 0.55);
  }
  return g.build();
};

/** Beads of water-filled leaves in a low mat that follows the ground. It lies in the plane of it. */
export const sedum: Form = (far) => {
  const g = new Growth();
  const roll = dice(233);
  const count = far ? 13 : 64;
  for (let i = 0; i < count; i++) {
    const away = 0.98 * Math.sqrt((i + 0.5) / count) * (0.9 + 0.2 * roll());
    const a = i * GOLD + 0.4 * roll();
    const r = (far ? 0.2 : 0.082) * (0.7 + 0.6 * roll()) * (1.1 - 0.35 * away);
    const tone = roll();
    const high = 0.1 * (1.1 - 0.7 * away) + 0.04 * roll() + r * 0.75;
    g.bead(
      [Math.cos(a) * away, 0, Math.sin(a) * away],
      r,
      high,
      far ? 4 : 6,
      (t) => [
        blend(
          blend(0xfff0c0, tone > 0.6 ? 0xf0a070 : 0xe07a6e, 0.25 + t),
          0x5a3038,
          smooth(t, 0.5, 1),
        ),
        0,
        0.12 * (1 - t),
      ],
      !far,
    );
  }
  return g.build();
};

/** Deep moss in small tight pillows, with a haze of spore stalks. It lies in the plane of the ground. */
export const moss: Form = (far) => {
  const g = new Growth();
  const roll = dice(239);
  const count = far ? 9 : 30;
  for (let i = 0; i < count; i++) {
    const away = 0.95 * Math.sqrt((i + 0.3) / count);
    const a = i * GOLD + 0.5 * roll();
    const r = (far ? 0.3 : 0.17) * (0.7 + 0.7 * roll()) * (1.1 - 0.4 * away);
    const at: Triple = [Math.cos(a) * away, 0, Math.sin(a) * away];
    const high = r * (0.55 + 0.35 * roll()) + 0.08 * (1 - away);
    const tone = roll();
    const top = tone > 0.7 ? 0xb0a468 : tone > 0.35 ? 0x8a9560 : 0x64806a;
    g.bead(
      at,
      r,
      high,
      far ? 5 : 8,
      (t, around) => [
        blend(
          blend(top, 0x3c5a3e, t * 1.2),
          0x1d2f2b,
          0.75 * smooth(t, 0.6, 1) + 0.22 * Math.sin(around * TURN * 4 + i),
        ),
        0,
      ],
      !far,
    );
    if (far || i % 2) continue;
    for (let k = 0; k < 3; k++) {
      const b = roll() * TURN;
      const d = r * 0.7 * roll();
      const [x, z] = [at[0] + Math.cos(b) * d, at[2] + Math.sin(b) * d];
      const foot = high * (1 - (d / r) ** 2);
      g.strip(
        [
          [x, foot * 0.8, z],
          [x + 0.02, foot + 0.09 + 0.07 * roll(), z],
        ],
        beside(b),
        (t) => 0.005 + 0.012 * t,
        (t) => [blend(0x7a3a34, 0xffb070, t), 0.4 * t, 0.8 * t],
      );
    }
  }
  return g.build();
};

/** Tall cups that catch the rain. Something small usually lives in it. */
export const cups: Form = (far) => {
  const g = new Growth();
  const roll = dice(241);
  for (let i = 0; i < (far ? 4 : 7); i++) {
    const a = i * GOLD;
    const high = (0.98 - 0.09 * i) * (0.86 + 0.16 * roll());
    const away = i ? 0.1 + 0.05 * i : 0;
    const r = 0.1 + 0.03 * roll();
    const lean: readonly [number, number] = [Math.cos(a) * 0.22, Math.sin(a) * 0.22];
    const at: Triple = [Math.cos(a) * away, 0, Math.sin(a) * away];
    const rows: readonly (readonly [number, number])[] = far
      ? [
          [high * 0.8, r * 0.3],
          [high, r * 1.2],
          [-0.03, r * 0.24],
        ]
      : [
          // The water in it, then up the inside, over the lip and down.
          [high * 0.7, 0],
          [high * 0.7, r * 0.72],
          [high * 0.95, r * 0.88],
          [high, r * 1.4],
          [high * 0.97, r * 1.36],
          [high * 0.9, r * 0.96],
          [high * 0.45, r * 0.72],
          [-0.03, r * 0.26],
        ];
    g.turned(
      rows,
      far ? 6 : 12,
      (t, around) => {
        const water = !far && t < 0.2;
        const lip = far ? t === 0.5 : t > 0.35 && t < 0.62;
        const vein = 0.5 + 0.5 * Math.sin(around * TURN * 6);
        return [
          water
            ? 0x3f7f88
            : lip
              ? 0xd8506a
              : blend(blend(0xd9e08a, 0x6f9a4a, t), 0xa03a52, 0.55 * vein * (1 - t)),
          0.12 * (1 - t),
          water ? 0.5 : lip ? 0.35 : 0,
        ];
      },
      { at, lean, lobes: 2, depth: 0.05, turn: a },
    );
  }
  return g.build();
};

/** Ribbons of root and leaf that hang from a roof. The foot is at the top, and it is one unit long. */
export const curtain: Form = (far) => {
  const g = new Growth();
  const roll = dice(251);
  for (let i = 0; i < (far ? 5 : 11); i++) {
    const a = i * GOLD;
    const away = 0.2 * Math.sqrt(i / 11);
    const [x, z] = [Math.cos(a) * away, Math.sin(a) * away];
    const long = i ? 0.42 + 0.55 * roll() : 1;
    const swing = roll() * TURN;
    const steps = far ? 3 : 8;
    const path = Array.from({ length: steps + 1 }, (_, k): Triple => {
      const t = k / steps;
      return [
        x + 0.03 * Math.sin(t * 6 + swing),
        0.03 - long * t,
        z + 0.03 * Math.cos(t * 5 + swing),
      ];
    });
    g.strip(
      path,
      beside(a),
      (t) => (far ? 0.055 : 0.009) * (1 - 0.6 * t),
      (t) => [blend(0x4a3f38, far ? 0x9db268 : 0x7d7a50, t), 0.32 * t * t],
    );
    if (far) continue;
    const warm = roll() > 0.75;
    for (let k = 1; k <= steps; k++) {
      const at = path[k];
      if (!at) continue;
      const t = k / steps;
      for (const hand of [-1, 1]) {
        const size = (0.036 + 0.016 * roll()) * (1 - 0.4 * t);
        const b = a + hand * 1.1 + k;
        g.leaf(
          [
            at,
            [
              at[0] + Math.cos(b) * size * 0.8,
              at[1] - size * 0.35,
              at[2] + Math.sin(b) * size * 0.8,
            ],
            [
              at[0] + Math.cos(b) * size * 1.2,
              at[1] - size * 1.4,
              at[2] + Math.sin(b) * size * 1.2,
            ],
          ],
          beside(b),
          (s) => size * 0.9 * (1.05 - s * s),
          (s) => [
            blend(warm ? 0x9a4a5a : 0x4f7a4a, warm ? 0xffb898 : 0xd6e48e, s),
            0.32 * t * t + 0.02 * s,
            k === steps ? 0.8 * s : 0.12 * s,
          ],
          0.35,
        );
      }
    }
  }
  return g.build();
};

/** Bare threads of root that have found a cave. There is a drop on the end of every one. */
export const roots: Form = (far) => {
  const g = new Growth();
  const roll = dice(257);
  for (let i = 0; i < (far ? 6 : 15); i++) {
    const a = i * GOLD;
    const away = 0.05 + 0.3 * Math.sqrt(i / 15);
    const [x, z] = [Math.cos(a) * away, Math.sin(a) * away];
    const long = i ? 0.25 + 0.6 * roll() ** 1.4 : 1;
    const steps = far ? 2 : 11;
    const bend = roll() * TURN;
    const path = Array.from({ length: steps + 1 }, (_, k): Triple => {
      const t = k / steps;
      return [
        x * (1 + 0.3 * t) + 0.035 * Math.sin(t * 9 + bend),
        0.03 - long * t,
        z * (1 + 0.3 * t) + 0.035 * Math.cos(t * 7 + bend),
      ];
    });
    g.stem(
      path,
      (t) => (far ? 0.012 : 0.0085) * (1 - 0.8 * t) + 0.0015,
      3,
      (t) => [blend(0x7a5f52, 0xf2dcc4, t), 0.1 * t * t, 0.1 * t],
    );
    const end = path[steps];
    if (end)
      g.turned(
        far
          ? [
              [0.014, 0],
              [-0.004, 0.0085],
              [-0.014, 0],
            ]
          : [
              [0.016, 0],
              [0.004, 0.006],
              [-0.006, 0.0085],
              [-0.014, 0],
            ],
        far ? 3 : 7,
        () => [0xbff4ff, 0.1, 1],
        { at: end },
      );
  }
  return g.build();
};

/** Grows out of a crack in a cliff and spills down it. Local +Y is out of the rock, +Z is down. */
export const swag: Form = (far) => {
  const g = new Growth();
  const roll = dice(263);
  const arms = far ? 8 : 18;
  for (let i = 0; i < arms; i++) {
    const s = ((i + 0.5) / arms) * 2 - 1;
    // A few long ones in the middle, and most of them short. All of one length would be a comb.
    const long = (0.26 + 0.74 * roll() ** 1.6) * (1 - 0.55 * s * s);
    const out = 0.12 + 0.16 * roll();
    const steps = far ? 2 : 6;
    const path = Array.from({ length: steps + 1 }, (_, k): Triple => {
      const t = k / steps;
      return [
        s * (0.1 + 0.34 * Math.sin((Math.PI / 2) * Math.min(1, t * 1.6))),
        out * Math.sin(Math.PI * Math.min(1, 0.06 + t * 0.8)),
        -0.1 * Math.sin(Math.PI * Math.min(1, t * 2.4)) + long * t * t * 0.96,
      ];
    });
    const tone = roll();
    const lay = (t: number, edge = 0) =>
      [
        blend(
          blend(0x35503f, tone > 0.55 ? 0x8fae62 : 0x5f9a78, smooth(t, 0, 0.45)),
          0xd9c98a,
          smooth(t, 0.6, 1) * (edge === 0 ? 0.6 : 0.35),
        ),
        0.16 * t * t,
        0.25 * smooth(t, 0.6, 1),
      ] as const;
    if (far) {
      g.strip(path, [0.94, 0, 0.2 * -s], (t) => 0.13 * (1 - t * t), lay);
      continue;
    }
    g.leaf(
      path,
      [0.94, 0, 0.2 * -s],
      (t) => 0.064 * Math.sin(Math.PI * Math.min(1, 0.12 + 0.88 * t)) ** 0.7,
      lay,
      0.4,
    );
  }
  if (!far)
    for (let i = 0; i < 9; i++) {
      const a = roll() * TURN;
      const r = 0.05 + 0.2 * roll();
      g.turned(
        [
          [0.024, 0],
          [0.016, 0.018],
          [-0.002, 0.025],
          [-0.024, 0.01],
        ],
        8,
        (t) => [blend(0xffe9b0, 0xd8607a, t), 0.02, 0.8 * (1 - t)],
        { at: [Math.cos(a) * r, 0.2 + 0.08 * roll(), Math.sin(a) * r * 0.7 + 0.08] },
      );
    }
  return g.build();
};

/** Shut shells, packed on any rock that the tide reaches. It lies in the plane of the rock. */
export const barnacles: Form = (far) => {
  const g = new Growth();
  const roll = dice(269);
  const count = far ? 9 : 34;
  for (let i = 0; i < count; i++) {
    const away = Math.sqrt((i + 0.4) / count);
    const a = i * GOLD;
    const r = (far ? 0.15 : 0.085) * (0.6 + 0.8 * roll());
    const high = r * (0.9 + 0.7 * roll());
    g.turned(
      far
        ? [
            [high, r * 0.3],
            [-0.02, r],
          ]
        : [
            [high * 0.72, 0],
            [high, r * 0.36],
            [high * 0.5, r * 0.74],
            [-0.02, r],
          ],
      far ? 5 : 7,
      (t, around) => [
        !far && t === 0
          ? 0x4a3346
          : blend(
              blend(0xf6ecdc, 0xb9a7a0, t),
              0x7f6f7c,
              0.4 * smooth(Math.sin(around * TURN * 3), 0, 1),
            ),
        0,
      ],
      { at: [Math.cos(a) * away, 0, Math.sin(a) * away], turn: roll() * 3, lobes: 6, depth: 0.1 },
    );
  }
  return g.build();
};

/** What the last high tide left: dried ribbons, floats and a few empty shells. */
export const wrack: Form = (far) => {
  const g = new Growth();
  const roll = dice(271);
  for (let i = 0; i < (far ? 6 : 15); i++) {
    const a = (roll() - 0.5) * 1.2 + (roll() > 0.5 ? Math.PI : 0);
    const [x, z] = [(roll() - 0.5) * 1.5, (roll() - 0.5) * 0.5];
    const long = 0.4 + 0.6 * roll();
    const wind = roll() * TURN;
    const steps = far ? 2 : 13;
    const tint = roll() > 0.4 ? 0x8a5a3c : 0x5f6a3c;
    g.strip(
      Array.from({ length: steps + 1 }, (_, k): Triple => {
        const t = k / steps - 0.5;
        return [
          x + Math.cos(a) * long * t + 0.06 * Math.sin(t * 9 + wind),
          0.03 + 0.07 * (0.5 + 0.5 * Math.sin(t * 13 + wind)) + 0.006 * i,
          z + Math.sin(a) * long * t + 0.08 * Math.cos(t * 7 + wind),
        ];
      }),
      [-Math.sin(a), 0.3, Math.cos(a)],
      (t) =>
        (far ? 0.13 : 0.075) *
        (0.5 + 0.5 * Math.sin(Math.PI * t)) *
        (far ? 1 : Math.sqrt(1 - (2 * t - 1) ** 6)),
      (t) => [blend(0x3a2a2c, tint, 0.3 + 0.7 * t), 0.02],
    );
  }
  if (!far)
    for (let i = 0; i < 12; i++) {
      const r = 0.026 + 0.03 * roll();
      const shell = roll() > 0.6;
      g.turned(
        [
          [r * 1.7, 0],
          [r, r * 0.8],
          [r * 0.2, r],
          [-0.01, r * 0.6],
        ],
        12,
        (t) => [shell ? blend(0xffe6d8, 0xd88a9a, t) : blend(0xd0a45a, 0x6a4a2c, t), 0],
        { at: [(roll() - 0.5) * 1.7, 0.04 * roll(), (roll() - 0.5) * 0.8], lobes: 3, depth: 0.1 },
      );
    }
  return g.build();
};

/** Runners over dry sand, with a fleshy leaf at every joint and here and there a flower. */
export const runner: Form = folding((far, open) => {
  const g = new Growth();
  const roll = dice(277);
  for (let i = 0; i < (far ? 5 : 8); i++) {
    const a = i * GOLD;
    const long = 0.65 + 0.35 * roll();
    const steps = far ? 3 : 7;
    const wind = roll() * TURN;
    const at = (t: number): Triple => {
      const b = a + 0.5 * Math.sin(t * 3 + wind);
      return [Math.cos(b) * long * t, 0.03 + 0.03 * Math.sin(t * 9), Math.sin(b) * long * t];
    };
    const path = Array.from({ length: steps + 1 }, (_, k) => at(k / steps));
    g.strip(
      path,
      beside(a),
      () => (far ? 0.1 : 0.016),
      () => [far ? 0x8a86a0 : 0xa8687a, 0],
    );
    if (far) continue;
    for (let k = 1; k <= steps; k++) {
      const p = path[k];
      if (!p) continue;
      for (const hand of [-1, 1]) {
        const b = a + hand * 1.2;
        const size = 0.1 + 0.05 * roll();
        g.leaf(
          [
            p,
            [p[0] + Math.cos(b) * size * 0.6, p[1] + 0.07, p[2] + Math.sin(b) * size * 0.6],
            [p[0] + Math.cos(b) * size, p[1] + 0.09, p[2] + Math.sin(b) * size],
          ],
          beside(b),
          (t) => 0.05 * (1.1 - t * t),
          (t) => [blend(0x5f7f94, 0xc9e2dc, t), 0.02],
          0.6,
        );
      }
      if ((k + i) % 3) continue;
      flower(g, [p[0], p[1] + 0.07, p[2]], 0.11, 7, open, false, 0.02, (t) => [
        blend(0xfff2a0, 0xe86ab0, smooth(t, 0.1, 0.5)),
        0.35 * t,
      ]);
    }
  }
  return g;
});

/** Round leaves that lie on still water, turned up at the rim, and a flower that stands in the light. */
export const lily: Form = folding((far, open) => {
  const g = new Growth();
  const roll = dice(281);
  for (let i = 0; i < (far ? 4 : 7); i++) {
    const a = i * GOLD;
    const away = i ? 0.42 + 0.5 * roll() : 0;
    const r = i ? 0.16 + 0.15 * roll() : 0.36;
    const [cx, cz] = [Math.cos(a) * away, Math.sin(a) * away];
    const sides = far ? 8 : 20;
    const rows = far ? [0.02, 1] : [0.02, 0.55, 0.93, 1];
    let before = -1;
    for (const share of rows) {
      let first = -1;
      for (let k = 0; k < sides; k++) {
        const b = (k / sides) * TURN;
        const slit = 1 - 0.8 * smooth(Math.cos(b - a), 0.95, 1);
        const d = r * share * slit;
        const vein = 0.5 + 0.5 * Math.cos(b * 10);
        const n = g.point(
          cx + Math.cos(b) * d,
          share === 1 ? 0.055 : 0.02 + 0.006 * vein * share,
          cz + Math.sin(b) * d,
          [
            share === 1
              ? 0xd06a86
              : blend(blend(0x4f9a7a, 0x2f6a60, share), 0xbfe0a0, 0.5 * vein * share),
            0,
            share === 1 ? 0.3 : 0.1 * vein,
          ],
        );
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
  for (let i = 0; i < 2; i++) {
    const at: Triple = i ? [0.5, 0.05, 0.28] : [-0.44, 0.07, 0.3];
    for (let ring = 0; ring < (far ? 1 : 2); ring++)
      flower(
        g,
        [at[0], at[1] + 0.02 * ring, at[2]],
        0.2 - 0.06 * ring,
        far ? 4 : 8,
        open * (1 - 0.4 * ring),
        far,
        0,
        (t) => [
          blend(0xffe08a, blend(0xffffff, 0xf4b6e4, ring ? 0.2 : 0.7), smooth(t, 0, 0.35)),
          0.6 * t,
        ],
      );
  }
  return g;
});

/** What the tall ones let fall. It lies in the plane of the ground. */
export const litter: Form = (far) => {
  const g = new Growth();
  const roll = dice(283);
  for (let i = 0; i < (far ? 7 : 22); i++) {
    const a = i * GOLD;
    const away = 1.05 * Math.sqrt((i + 0.5) / 22) * (far ? 1.6 : 1);
    const b = roll() * TURN;
    const long = 0.13 + 0.16 * roll();
    const [x, z] = [Math.cos(a) * away, Math.sin(a) * away];
    const curl = 0.02 + 0.09 * roll();
    const tone = roll();
    const path = [-0.5, 0, 0.5].map((t): Triple => [
      x + Math.cos(b) * long * t,
      0.012 + (t ? curl : 0) + 0.004 * (i % 5),
      z + Math.sin(b) * long * t,
    ]);
    g.strip(
      path,
      beside(b),
      (t) => 0.13 * long * (far ? 6 : 4) * Math.sin(Math.PI * Math.min(1, 0.12 + 0.8 * t)),
      (t) => [blend(tone > 0.5 ? 0xa04a4a : 0x8a5a4a, tone > 0.3 ? 0xf0a07a : 0xd8c08a, t), 0],
    );
  }
  return g.build();
};

/** Ruffled fans packed together, that need neither sun nor rain. */
export const frills: Form = (far) => {
  const g = new Growth();
  const roll = dice(293);
  for (let i = 0; i < (far ? 4 : 8); i++) {
    const a = i * GOLD;
    const away = i ? 0.2 + 0.26 * roll() : 0;
    const high = (i ? 0.4 + 0.4 * roll() : 1) * 0.96;
    const [x, z] = [Math.cos(a) * away, Math.sin(a) * away];
    const face = a + 1.2 + roll();
    const [c, s] = [Math.cos(face), Math.sin(face)];
    const across = far ? 4 : 32;
    const tone = roll();
    let before = -1;
    for (const t of far ? [0, 0.6, 1] : [0, 0.36, 0.7, 0.92, 1]) {
      const first = [...Array(across + 1).keys()].map((k) => {
        const u = (k / across) * 2 - 1;
        const spread = 0.06 + 0.36 * t ** 0.7;
        const wave = far ? 0 : Math.sin(u * 8 + i * 2);
        const scallop = far ? 0 : 0.04 * Math.abs(Math.sin(u * 8 + i * 2)) * t ** 3;
        const y = high * (t * (1 - 0.42 * u * u * t) + scallop) - 0.02;
        const [lx, lz] = [u * spread, 0.075 * t * t * wave + 0.16 * t * t];
        const rib = 0.5 + 0.5 * Math.cos(u * (far ? 36 : 21));
        const rim = smooth(t, 0.8, 1);
        return g.point(x + c * lx - s * lz, y, z + s * lx + c * lz, [
          blend(
            blend(0x2c2038, tone > 0.5 ? 0x7a5aa0 : 0x4a7a9a, t * (0.7 + 0.3 * rib)),
            0xe8fff4,
            0.8 * rim,
          ),
          0.03 * t,
          0.05 + 0.2 * t * rib + 0.75 * rim,
        ]);
      })[0];
      if (first === undefined) continue;
      if (before >= 0)
        for (let k = 0; k < across; k++) {
          g.face(before + k, first + k, first + k + 1);
          g.face(before + k, first + k + 1, before + k + 1);
        }
      before = first;
    }
  }
  return g.build();
};
