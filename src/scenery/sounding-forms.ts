import { Growth, blend, dice, mix, smooth, type Paint, type Triple } from './growth';
import { GOLD, TURN, beside, downy, folding, type Form } from './land-forms';

/**
 * What grows in the four rooms under the trench. Each stands one unit tall with its foot at the
 * origin, or hangs one unit down from it. On a wall, +Y is out of the rock and +Z is down it.
 */

const { abs, cos, max, min, PI, sin } = Math;

const line = (steps: number, at: (t: number) => Triple): Triple[] =>
  Array.from({ length: steps + 1 }, (_, i) => at(i / steps));

/** A band whose way across turns as it goes. `edge` is -1 and 1, and 0 down the middle of a wide one. */
function band(
  g: Growth,
  spine: readonly Triple[],
  across: (t: number) => Triple,
  width: (t: number) => number,
  skin: (t: number, edge: number) => Paint,
  ruffle?: (t: number, edge: number) => number,
): void {
  const edges = ruffle ? [-1, 0, 1] : [-1, 1];
  let before = -1;
  spine.forEach(([x, y, z], n) => {
    const t = n / (spine.length - 1);
    const [ax, ay, az] = across(t);
    const half = width(t) / 2;
    const first = edges.map((edge) => {
      // Out of its own plane, which for something that hangs is square to it and level.
      const out = ruffle ? ruffle(t, edge) * half : 0;
      return g.point(
        x + ax * half * edge - az * out,
        y + ay * half * edge,
        z + az * half * edge + ax * out,
        skin(t, edge),
      );
    })[0];
    if (first === undefined) return;
    if (before >= 0)
      for (let k = 0; k < edges.length - 1; k++) {
        g.face(before + k, before + k + 1, first + k);
        g.face(first + k, before + k + 1, first + k + 1);
      }
    before = first;
  });
}

interface Tipped {
  /** Which way it is tipped, as an angle about the upright, and by how much. */
  readonly way?: number;
  readonly tip?: number;
  /** The part of the whole way round that is there, as angles from the way it is tipped. */
  readonly from?: number;
  readonly to?: number;
  /** What the edge does on the way round: how much further out, and how much higher. */
  readonly edge?: (around: number, step: number) => readonly [out: number, up: number];
}
/** Something turned about an axis that need not be upright: a cup, a parasol, a shelf on a wall. */
function dish(
  g: Growth,
  [x, y, z]: Triple,
  profile: readonly (readonly [up: number, half: number])[],
  sides: number,
  skin: (step: number, around: number) => Paint,
  { way = 0, tip = 0, from = 0, to = TURN, edge }: Tipped = {},
): void {
  const whole = to - from > TURN - 1e-6;
  const many = whole ? sides : sides + 1;
  const [cw, sw, ct, st] = [cos(way), sin(way), cos(tip), sin(tip)];
  let before = -1;
  profile.forEach(([up, half], n) => {
    const step = n / (profile.length - 1);
    let first = -1;
    for (let i = 0; i < many; i++) {
      const around = i / sides;
      const a = from + (to - from) * around;
      const [out, more] = edge?.(around, step) ?? [0, 0];
      const wide = max(1e-4, half * (1 + out));
      // Along the way it is tipped, across that, and up its own axis.
      const [u, v, w] = [cos(a) * wide, sin(a) * wide, up + more * half];
      const [along, high] = [u * ct + w * st, w * ct - u * st];
      const p = g.point(
        x + along * cw - v * sw,
        y + high,
        z + along * sw + v * cw,
        skin(step, around),
      );
      if (i === 0) first = p;
    }
    if (before >= 0)
      for (let i = 0; i < sides; i++) {
        const j = whole ? (i + 1) % sides : i + 1;
        g.face(before + i, first + j, first + i);
        g.face(before + i, before + j, first + j);
      }
    before = first;
  });
}

/** A drop of light. */
const lamp = (g: Growth, at: Triple, half: number, far: boolean, give: number, tone: number) =>
  g.turned(
    far
      ? [
          [half * 1.4, 0],
          [0, half],
          [-half * 1.6, 0],
        ]
      : [
          [half * 1.4, 0],
          [half * 0.5, half * 0.85],
          [-half * 0.4, half * 0.9],
          [-half * 1.8, 0],
        ],
    far ? 3 : 6,
    (t) => [blend(0xffffff, tone, 0.45 + 0.55 * t), give, 0.7],
    { at },
  );

// ------------------------------------------------------------------------------------- The Fall
/**
 * A net spun between ribs, cupped towards the sand that comes down. Whatever is in it is caught.
 * Local +X is the way that it faces.
 */
export const sandlace: Form = (far) => {
  const g = new Growth();
  const roll = dice(809);
  const wide = 1.05;
  /** A place on the net: `u` across it from -1 to 1, and `t` out from its foot. */
  const net = (u: number, t: number): Triple => {
    const long = (1 - 0.14 * u * u) * t;
    return [
      0.34 * t * t - 0.1 * t + 0.1 * u * u * t,
      cos(u * wide) * long - 0.02 * (1 - t),
      sin(u * wide) * long * 0.92,
    ];
  };
  const ribs = far ? 4 : 8;
  for (let i = 0; i <= ribs; i++) {
    const u = (i / ribs) * 2 - 1;
    const end = 0.94 + 0.08 * roll();
    const spine = line(far ? 2 : 7, (t) => net(u, t * end));
    if (far)
      g.strip(
        spine,
        [0, -sin(u * wide), cos(u * wide)],
        (t) => 0.026 * (1.2 - t),
        (t) => [blend(0x50627a, 0xd3e1ec, t), 0.3 * t * t, 0.24 * t],
      );
    else
      g.stem(
        spine,
        (t) => 0.0115 * (1.25 - t) + 0.02 * (1 - t) ** 9,
        4,
        (t) => [blend(0x3e4d63, 0xcfdeea, t), 0.3 * t * t, 0.08 + 0.18 * t],
      );
  }
  // The threads sag between one rib and the next, and at the rim they stand out in scallops.
  const rows = far ? 4 : 9;
  const steps = far ? 2 : 4;
  for (let k = 0; k < rows; k++) {
    const t = 0.24 + (0.74 * (k + 0.6 * roll() * (k < rows - 1 ? 0.5 : 0))) / (rows - 1);
    const rim = k === rows - 1;
    for (let i = 0; i < ribs; i++)
      g.strip(
        line(steps, (s) => {
          const u = ((i + s) / ribs) * 2 - 1;
          return net(u, t + (rim ? 0.055 : -0.05 * (0.5 + t)) * sin(PI * s));
        }),
        [0.25, 0.95, 0],
        () => (far ? 0.02 : rim ? 0.013 : 0.0075),
        (s) => [blend(0x9db8d0, 0xdfeaf3, sin(PI * s)), 0.3 * t * t, 0.18 + 0.38 * sin(PI * s) * t],
      );
  }
  if (far) return g.build();
  for (let k = 0; k < rows - 2; k++)
    for (let i = 0; i < ribs; i++) {
      if (roll() > 0.62) continue;
      const [t, s] = [0.27 + (0.74 * k) / (rows - 1), roll() > 0.5 ? 0.2 : 0.8];
      const [a, b] = [((i + s) / ribs) * 2 - 1, ((i + 1 - s) / ribs) * 2 - 1];
      g.strip(
        [net(a, t - 0.02), net(b, t + 0.07)],
        [0, 0.6, 0.8],
        () => 0.006,
        () => [0xb6cfe2, 0.3 * t * t, 0.22],
      );
    }
  // A few grains that it has not eaten yet.
  for (let i = 0; i < 9; i++) {
    const [u, t] = [1.5 * roll() - 0.75, 0.4 + 0.5 * roll()];
    lamp(g, net(u, t), 0.009 + 0.007 * roll(), true, 0.3 * t * t, 0xdcefff);
  }
  return g.build();
};

/** Quills that stand along the dunes, and lie down flat while the water is drawn past them. */
export const windquill: Form = folding((far, open) => {
  const g = new Growth();
  const roll = dice(811);
  for (let i = 0; i < (far ? 4 : 9); i++) {
    const a = i * GOLD;
    const away = 0.34 * Math.sqrt(i / 9);
    const [x0, z0] = [cos(a) * away, sin(a) * away];
    const long = i ? 0.55 + 0.45 * roll() : 1;
    const aside = 0.5 * (roll() - 0.5);
    const lean = 0.12 + 0.25 * roll();
    const shaft = (t: number): Triple => {
      const over = mix(1.32, lean, open) + mix(0.12, 0.85, open) * t * t;
      return [
        x0 - long * t * sin(over),
        long * t * cos(over) - 0.03 * (1 - t) + 0.02,
        z0 + aside * long * t,
      ];
    };
    const give = (t: number) => 0.5 * t * t;
    if (far) {
      g.strip(
        line(3, shaft),
        [0, 0, 1],
        (t) => 0.15 * sin(PI * (0.1 + 0.85 * t)),
        (t) => [blend(0x63748c, 0xd8e4ee, t), give(t), 0.28 * t * t],
      );
      continue;
    }
    g.stem(
      line(6, shaft),
      (t) => 0.012 * (1.1 - t),
      3,
      (t) => [blend(0x4d5b70, 0xdfe9f2, t), give(t), 0.34 * t * t],
    );
    for (let k = 0; k < 11; k++) {
      const t = 0.2 + 0.075 * k;
      const [x, y, z] = shaft(t);
      const [bx, by, bz] = shaft(min(1, t + 0.17));
      const wide = 0.12 * sin(PI * (0.12 + 0.82 * t));
      for (const side of [-1, 1])
        g.strip(
          [
            [x, y, z],
            [bx, by, bz + side * wide],
          ],
          [0.35, 0.93, 0],
          (s) => (s < 0.5 ? 0.03 : 0),
          (s) => [blend(0x8ea6c0, 0xdbe6f0, s), give(t), 0.18 * s * t],
        );
    }
  }
  return g;
});

/** Tiers of thin shelves on a wall, each with a fringe of glass under its edge. */
export const rimeshelf: Form = (far) => {
  const g = new Growth();
  const roll = dice(821);
  const tiers = far ? 3 : 6;
  for (let i = 0; i < tiers; i++) {
    const down = -0.42 + (0.86 * i) / (tiers - 1);
    const half = (0.24 + 0.2 * sin(PI * ((i + 0.8) / (tiers + 0.6)))) * (0.8 + 0.35 * roll());
    const aside = 0.26 * (roll() - 0.5);
    const phase = roll() * TURN;
    const sectors = far ? 5 : 14;
    // Its axis is up the wall, which is -Z here, and it opens a little towards the top.
    const at = (a: number, r: number): Triple => {
      const wave = r > 0.5 ? 1 + 0.12 * cos(a * 9 + phase) * r : 1;
      return [
        aside + sin(a) * half * r * wave,
        cos(a) * half * r * wave - 0.03,
        down - 0.14 * half * r * r + 0.05 * half * sin(a * 9 + phase) * r,
      ];
    };
    const rings = far ? [0, 1] : [0, 0.45, 0.8, 1];
    let before = -1;
    for (const r of rings) {
      let first = -1;
      for (let j = 0; j <= sectors; j++) {
        const p = g.point(...at((j / sectors - 0.5) * PI, r), [
          blend(blend(0x3a526b, 0x7fa2bd, r), 0xaec6d8, smooth(r, 0.75, 1)),
          0,
          0.06 + 0.26 * smooth(r, 0.6, 1),
        ]);
        if (j === 0) first = p;
      }
      if (before >= 0)
        for (let j = 0; j < sectors; j++) {
          g.face(before + j, first + j, first + j + 1);
          g.face(before + j, first + j + 1, before + j + 1);
        }
      before = first;
    }
    for (let j = 1; j < (far ? 0 : sectors); j++) {
      const a = (j / sectors - 0.5) * PI;
      const [x, y, z] = at(a, 0.98);
      const long = half * (0.16 + 0.5 * roll() ** 2);
      g.strip(
        [
          [x, y, z],
          [x, y - 0.01, z + long],
        ],
        [cos(a), -sin(a), 0],
        (s) => (s < 0.5 ? 0.026 * half * 3 : 0),
        (s) => [0x9fbcd2, 0.05 * s, 0.12 + 0.3 * s],
      );
    }
  }
  return g.build();
};

/** Ribbons of pale glass that hang from the edge of a slab, twisting, with light at their ends. */
export const glassbeard: Form = (far) => {
  const g = new Growth();
  const roll = dice(823);
  for (let i = 0; i < (far ? 5 : 13); i++) {
    const a = i * GOLD;
    const out = 0.09 * Math.sqrt(i / 13) * 1.5;
    const long = i ? 0.3 + 0.62 * roll() : 1;
    const [spin, phase] = [(3 + 5 * roll()) * (roll() > 0.5 ? 1 : -1), roll() * TURN];
    const hang = (t: number): Triple => [
      cos(a) * out * (1 + 0.5 * t) + 0.012 * sin(t * 5 + phase),
      0.03 - long * t,
      sin(a) * out * (1 + 0.5 * t) + 0.012 * cos(t * 4 + phase),
    ];
    const give = (t: number) => 0.5 * t * t * long;
    band(
      g,
      line(far ? 3 : 12, hang),
      (t) => [cos(phase + spin * t), 0, sin(phase + spin * t)],
      (t) => (far ? 0.036 : 0.026) * (0.35 + sin(PI * min(1, 0.1 + 0.8 * t))) * (1.02 - t ** 3),
      (t, edge) => [
        blend(blend(0x546d8b, 0xb7d0e4, t), 0xf0f7fc, 0.18 + 0.24 * edge),
        give(t),
        0.08 + 0.34 * t * t + (edge > 0 ? 0.14 : 0),
      ],
    );
    if (!far || i < 2) lamp(g, hang(1), 0.0075 + 0.004 * roll(), far, give(1), 0x86aecf);
  }
  return g.build();
};

/**
 * Cups on one stem, each tipped over the next. Sand runs from the first to the last of them, and
 * they have all been emptied and filled more often than there have been days.
 */
export const spillcup: Form = (far) => {
  const g = new Growth();
  const roll = dice(827);
  const bent = (t: number): Triple => [0.035 * sin(t * 6), t * 0.96, 0.035 * cos(t * 5) - 0.035];
  g.stem(
    line(far ? 3 : 10, bent),
    (t) => 0.026 * (1 - 0.55 * t) + 0.03 * (1 - t) ** 8,
    far ? 3 : 7,
    (t) => [blend(0x46556c, 0xb9cfe2, t), 0.05 * t, 0.06],
  );
  const cups = far ? 3 : 6;
  let lip: Triple | null = null;
  for (let i = cups - 1; i >= 0; i--) {
    const t = 0.2 + (0.8 * i) / (cups - 1);
    const [x, y, z] = bent(t);
    const half = 0.2 - 0.105 * t + 0.02 * roll();
    const way = i * 2.75;
    const [tip, reach] = [0.34, half * 0.72];
    const at: Triple = [x + cos(way) * reach, y - 0.01, z + sin(way) * reach];
    dish(
      g,
      at,
      (far
        ? [
            [0.42, 1],
            [-0.3, 0.12],
          ]
        : [
            [-0.02, 0.05],
            [0.02, 0.62],
            [0.42, 0.97],
            [0.44, 1.05],
            [0, 0.8],
            [-0.3, 0.3],
            [-0.36, 0.05],
          ]
      ).map(([up = 0, wide = 0]) => [up * half, wide * half] as const),
      far ? 6 : 14,
      (s) =>
        far
          ? [blend(0x9caebd, 0x566a80, s), 0.05 * t, 0.12 * (1 - s)]
          : [
              s < 0.2 ? 0xa8946c : blend(0x9cafbe, 0x506479, smooth(s, 0.45, 1)),
              0.05 * t,
              s < 0.2 ? 0.14 : 0.2 * sin(PI * min(1, s * 1.05)) ** 3,
            ],
      { way, tip },
    );
    // What the one above lets go falls into this one.
    if (lip && !far) {
      const [lx, ly, lz] = lip;
      g.strip(
        line(3, (s) => [mix(lx, at[0], s ** 0.5), mix(ly, at[1], s * s), mix(lz, at[2], s ** 0.5)]),
        beside(way),
        (s) => 0.012 + 0.01 * s,
        () => [0xe6d6b4, 0.05 * t, 0.3],
      );
    }
    lip = [at[0] + cos(way) * half * 0.95, at[1] + half * 0.1, at[2] + sin(way) * half * 0.95];
  }
  return g.build();
};

// ------------------------------------------------------------------------------------- The Wood
/**
 * A tree that hangs from the roof. It holds on with short thick roots, and far down its boughs go
 * out and turn up again like the arms of a lamp, with long leaves under them.
 */
export const downwood: Form = (far) => {
  const g = new Growth();
  const roll = dice(829);
  const trunk = (t: number): Triple => [
    0.022 * sin(t * 4.3) * (1 - 0.3 * t),
    0.03 - 0.95 * t,
    0.02 * sin(t * 3.4 + 0.8) - 0.014,
  ];
  const give = (y: number) => 0.55 * smooth(-y, 0.3, 1) ** 1.5;
  g.stem(
    line(far ? 5 : 16, trunk),
    (t) => 0.0175 * (1 - 0.72 * t) * (1 + 0.1 * sin(t * 38)) + 0.02 * (1 - t) ** 12,
    far ? 5 : 10,
    (t, around) => [
      blend(
        blend(0x241c38, 0x4d4a72, t),
        0x7e6fb0,
        0.4 * (0.5 + 0.5 * cos(around * TURN * 4 + t * 26)),
      ),
      give(-t),
      // Light runs down the bark in a thread or two.
      far ? 0.1 : 0.42 * smooth(cos(around * TURN * 2 + t * 13), 0.55, 1),
    ],
  );
  for (let i = 0; i < 7; i++) {
    const a = i * GOLD;
    const long = 0.05 + 0.03 * roll();
    if (far) continue;
    g.stem(
      line(4, (t) => [
        cos(a) * (0.012 + long * t),
        -0.012 - 0.02 * sin(t * PI) + 0.045 * t * t,
        sin(a) * (0.012 + long * t),
      ]),
      (t) => 0.0125 * (1 - 0.75 * t),
      5,
      (t) => [blend(0x2c2442, 0x463d62, t), 0],
    );
  }
  const boughs = 15;
  for (let i = 0; i < boughs; i++) {
    const t = 0.4 + (0.56 * i) / (boughs - 1);
    const [x0, y0, z0] = trunk(t);
    const a = i * GOLD + 0.4 * roll();
    const [c, s] = [cos(a), sin(a)];
    const reach = (0.215 - 0.13 * (t - 0.4)) * (0.72 + 0.45 * roll());
    const violet = roll() > 0.62;
    const [leafy, tip] = violet ? [0x6a4aa8, 0xd0a8ff] : [0x1f7a5c, 0xa8f5c0];
    const bough = (u: number): Triple => [
      x0 + c * reach * sin(u * 1.5),
      y0 - 0.085 * u + 0.12 * u ** 3.2,
      z0 + s * reach * sin(u * 1.5),
    ];
    const loose = give(y0) + 0.05;
    g.stem(
      line(far ? 2 : 8, bough),
      (u) => 0.0058 * (1 - 0.72 * u) * (far ? 1.3 : 1),
      far ? 3 : 5,
      (u) => [blend(0x3a3258, violet ? 0x8a78c0 : 0x5a8f88, u), loose + 0.05 * u, 0.12 * u],
    );
    for (let k = 0; k < 7; k++) {
      const u = 0.24 + 0.125 * k;
      const [x, y, z] = bough(u);
      const long = (0.07 + 0.075 * roll()) * (0.7 + 0.5 * sin(PI * u));
      const b = a + (k % 2 ? 1 : -1) * (0.7 + 0.5 * roll());
      // From far off half as many, twice as wide, hang in the same places.
      if (far && k % 2) continue;
      const hang = (v: number): Triple => [
        x + cos(b) * long * 0.42 * sin(v * 1.9),
        y - long * v ** 1.25,
        z + sin(b) * long * 0.42 * sin(v * 1.9),
      ];
      const own = (v: number, edge = 0): Paint => [
        blend(blend(leafy, tip, 0.75 * v), 0xffffff, 0.16 * abs(edge) * v),
        loose + 0.12 * v,
        0.05 + 0.34 * v * v,
      ];
      if (far)
        g.strip(
          line(3, hang),
          beside(b),
          (v) => 0.028 * sin(PI * min(1, 0.22 + 0.78 * v)),
          (v) => own(v),
        );
      else
        g.leaf(
          line(7, hang),
          beside(b),
          (v) => 0.0175 * sin(PI * min(1, 0.14 + 0.86 * v)) ** 0.8,
          own,
          0.45,
        );
    }
    const [ex, ey, ez] = bough(1);
    lamp(g, [ex, ey, ez], 0.0052 + 0.0022 * roll(), far, loose, violet ? 0xc79cff : 0x8dffc0);
  }
  // It ends in a bud that has never been seen open.
  const [bx, by, bz] = trunk(1);
  g.turned(
    (far
      ? [
          [0.01, 0.004],
          [-0.03, 0.017],
          [-0.075, 0.001],
        ]
      : [
          [0.012, 0.004],
          [-0.006, 0.011],
          [-0.026, 0.0175],
          [-0.046, 0.0135],
          [-0.066, 0.005],
          [-0.08, 0.0005],
        ]
    ).map(([y = 0, half = 0]) => [y, half] as const),
    far ? 5 : 12,
    (t, around) => [
      blend(0x55479a, 0xc2ffd8, smooth(t, 0.2, 1)),
      give(-1),
      0.25 + 0.75 * smooth(cos(around * TURN * 4), 0.2, 1) * t,
    ],
    { at: [bx, by, bz], lobes: 4, depth: far ? 0 : 0.12 },
  );
  return g.build();
};

/** Broad ruffled leaves that hang from the roof between the trees, spotted with light. */
export const tress: Form = (far) => {
  const g = new Growth();
  const roll = dice(839);
  for (let i = 0; i < (far ? 3 : 7); i++) {
    const a = i * GOLD;
    const out = 0.075 * Math.sqrt(i / 7) * 1.4;
    const long = i ? 0.42 + 0.5 * roll() : 1;
    const [phase, spin] = [roll() * TURN, 2.4 * (roll() - 0.5) + 1.5];
    const violet = roll() > 0.5;
    const hang = (t: number): Triple => [
      cos(a) * out * (1 + 0.8 * t) + 0.02 * sin(t * 4.4 + phase),
      0.03 - long * t,
      sin(a) * out * (1 + 0.8 * t) + 0.02 * cos(t * 3.7 + phase),
    ];
    const give = (t: number) => 0.7 * t * t * long;
    const steps = far ? 4 : 18;
    band(
      g,
      line(steps, hang),
      (t) => [cos(phase + spin * t), 0, sin(phase + spin * t)],
      (t) => (far ? 0.05 : 0.046) * smooth(t, -0.12, 0.2) * (1.04 - t ** 4),
      (t, edge) => [
        blend(
          violet ? blend(0x33265c, 0x9a74dc, t) : blend(0x14443c, 0x58c090, t),
          edge ? 0xe8fff0 : 0x1a2436,
          edge ? 0.22 * t : 0.3,
        ),
        give(t),
        // Rows of spots down the middle, and a thin bright edge.
        edge ? 0.3 * t : far ? 0.3 : 0.75 * smooth(sin(t * 57 + phase), 0.2, 0.9),
      ],
      far
        ? undefined
        : (t, edge) => 0.42 * edge * sin(t * 34 + phase + edge) * smooth(t, 0.05, 0.3),
    );
  }
  return g.build();
};

/** Coiled heads on tall stalks. They unwind by one turn when the light goes by, and wind up again. */
export const crozier: Form = folding((far, shut) => {
  const g = new Growth();
  const roll = dice(853);
  // While the wave is there it is `folded`, and that is when it stands open.
  const loose = 1 - shut;
  for (let n = 0; n < (far ? 2 : 4); n++) {
    const tall = n ? 0.36 + 0.34 * roll() : 0.86;
    const a = n * 2.2 + 0.5;
    const [c, s] = [cos(a), sin(a)];
    const foot = n ? 0.13 + 0.05 * roll() : 0;
    const violet = n % 2 === 0;
    const turns = far ? mix(1.05, 0.7, loose) : mix(1.75, 1.05, loose);
    const wide = tall * mix(0.15, 0.185, loose);
    const rise = tall * 0.86;
    const path = (t: number): Triple => {
      let [out, y] = [0.1 * tall * (t / 0.55) ** 2, rise * (t / 0.55) * (1.12 - 0.12 * (t / 0.55))];
      if (t > 0.55) {
        // Up and over, and in towards the middle of the coil.
        const u = (t - 0.55) / 0.45;
        const angle = u * turns * TURN;
        const r = wide * (1 - 0.86 * u);
        out = 0.1 * tall + wide - r * cos(angle);
        y = rise + r * sin(angle);
      }
      return [c * (foot + out), y - 0.03, s * (foot + out)];
    };
    const give = (t: number) => 0.22 * min(1, t / 0.55) ** 2;
    g.stem(
      line(far ? 11 : 30, path),
      (t) => tall * (0.024 * (1 - 0.74 * t) + 0.012 * (1 - t) ** 8) * (far ? 1.3 : 1),
      far ? 3 : 6,
      (t, around) => [
        blend(
          violet ? blend(0x35285c, 0xb692f0, t) : blend(0x1d4a44, 0x84dcae, t),
          0xf0ffe8,
          0.3 * (0.5 + 0.5 * cos(around * TURN)) * t,
        ),
        give(t),
        0.45 * smooth(t, 0.5, 1),
      ],
    );
    if (far) continue;
    // Small leaves up the back of it, and beads of light on the inside of the coil.
    for (let k = 0; k < 22; k++) {
      const t = 0.12 + 0.037 * k;
      const [x, y, z] = path(t);
      const [px, py, pz] = path(t - 0.02);
      const run: Triple = [x - px, y - py, z - pz];
      const long = tall * 0.1 * (1.15 - 0.8 * t) * (0.8 + 0.4 * roll());
      const size = max(1e-6, Math.hypot(...run));
      for (const side of [-1, 1])
        g.strip(
          [
            [x, y, z],
            [
              x + (run[0] / size) * long * 0.7 - s * side * long,
              y + (run[1] / size) * long * 0.7,
              z + (run[2] / size) * long * 0.7 + c * side * long,
            ],
          ],
          [run[0] / size, run[1] / size, run[2] / size],
          (u) => (u < 0.5 ? tall * 0.044 : 0),
          (u) => [blend(violet ? 0x6b4fb0 : 0x2f8f6c, 0xe6ffe0, 0.7 * u), give(t), 0.3 * u * t],
        );
    }
    for (let k = 0; k < 6; k++) {
      const [x, y, z] = path(0.62 + 0.076 * k);
      lamp(g, [x, y - 0.018 * tall, z], tall * 0.0135 * (1 - 0.09 * k), true, give(1), 0xb9ffd2);
    }
  }
  return g;
});

/** Low broad leaves in the half dark, where what falls from the trees is taken apart again. */
export const underleaf: Form = downy((far) => {
  const g = new Growth();
  const roll = dice(857);
  const leaves = far ? 5 : 10;
  for (let i = 0; i < leaves; i++) {
    const a = i * GOLD;
    const [c, s] = [cos(a), sin(a)];
    const long = 0.5 + 0.35 * roll();
    const high = (i < 3 ? 0.85 : 0.45) * (0.7 + 0.4 * roll());
    const violet = roll() > 0.7;
    const spine = line(far ? 2 : 5, (t): Triple => [
      c * long * t,
      high * sin(t * 2.1) * (1 - 0.35 * t) + 0.01,
      s * long * t,
    ]);
    const skin = (t: number, edge = 0): Paint => [
      blend(
        violet ? blend(0x31244e, 0x8a66c8, t) : blend(0x12352e, 0x3f9c72, t),
        0xd8ffd0,
        0.45 * abs(edge) * t,
      ),
      0.16 * t,
      0.5 * abs(edge) * t * t,
    ];
    if (far) g.strip(spine, beside(a), (t) => 0.32 * sin(PI * (0.1 + 0.88 * t)), skin);
    else
      g.leaf(
        spine,
        beside(a),
        // Notched, as if something had been at it, which it has.
        (t) => 0.3 * sin(PI * min(1, 0.1 + 0.9 * t)) * (0.82 + 0.18 * cos(t * 31)),
        skin,
        0.4,
      );
  }
  return g.build();
});

/** Half moons that grow out of rock, one over the other. What light they have is on the underside. */
export const gillshelf: Form = (far) => {
  const g = new Growth();
  const roll = dice(859);
  const shelves = far ? 3 : 6;
  for (let i = 0; i < shelves; i++) {
    const down = -0.4 + (0.82 * i) / (shelves - 1) + 0.06 * (roll() - 0.5);
    const aside = 0.34 * (roll() - 0.5);
    const half = (0.17 + 0.2 * roll()) * (far ? 1.15 : 1);
    const sectors = far ? 5 : 18;
    const thick = 0.16 * half;
    const at = (a: number, r: number, under: number): Triple => [
      aside + sin(a) * half * r * (1 + 0.05 * cos(a * 5 + i)),
      cos(a) * half * r * (1 + 0.05 * cos(a * 5 + i)) - 0.03,
      // Up the wall is -Z. The rim turns down.
      down + (under ? thick * (1.5 - r) : -thick * (0.5 - r * r)) + 0.2 * half * r ** 4,
    ];
    for (const under of [0, 1]) {
      let before = -1;
      for (const r of far ? [0, 1] : [0, 0.6, 1]) {
        let first = -1;
        for (let j = 0; j <= sectors; j++) {
          const gill = j % 2;
          const p = g.point(
            ...at((j / sectors - 0.5) * PI, r, under),
            under
              ? [
                  blend(gill ? 0x8f6be0 : 0x3a2a6a, 0xd6fff0, 0.6 * r),
                  0,
                  (gill || far ? 0.95 : 0.12) * (0.45 + 0.55 * r),
                ]
              : [blend(blend(0x2a2145, 0x6f55a8, r), 0xf0e0ff, 0.6 * smooth(r, 0.7, 1)), 0, 0],
          );
          if (j === 0) first = p;
        }
        if (before >= 0)
          for (let j = 0; j < sectors; j++) {
            g.face(before + j, first + j, first + j + 1);
            g.face(before + j, first + j + 1, before + j + 1);
          }
        before = first;
      }
    }
  }
  return g.build();
};

// ------------------------------------------------------------------------------------ The Kilns
/** Ringed pipes out of one foot, with a red plume in each that goes in when somebody comes close. */
export const kilnpipe: Form = folding((far, open) => {
  const g = new Growth();
  const roll = dice(863);
  const pipes = far ? 6 : 11;
  for (let i = 0; i < pipes; i++) {
    const a = i * GOLD;
    const away = 0.21 * Math.sqrt((i + 0.2) / 11);
    const tall = (1 - 0.62 * (i / pipes)) * (0.62 + 0.3 * roll()) * (i ? 1 : 0.92 / 0.77);
    const lean = 0.1 + 0.55 * away + 0.1 * roll();
    const bend = 0.05 * (roll() - 0.5);
    const pipe = (t: number): Triple => [
      cos(a) * (away + lean * tall * t * t) + bend * sin(t * 5),
      tall * 0.8 * t - 0.03,
      sin(a) * (away + lean * tall * t * t) + bend * cos(t * 4) - bend,
    ];
    const half = 0.017 + 0.015 * tall;
    g.stem(
      line(far ? 2 : 10, pipe),
      (t) => half * (0.72 + 0.36 * t) * (far ? 1 : 1 + 0.12 * cos(t * 10 * PI)),
      far ? 4 : 6,
      (t) => [
        blend(
          blend(0x3a2a24, 0xe4d2b4, smooth(t, 0, 0.55)),
          0x7a4a34,
          far ? 0 : 0.35 * cos(t * 10 * PI) ** 2,
        ),
        0.03 * t,
        0.12 * smooth(t, 0.8, 1),
      ],
    );
    const [x, y, z] = pipe(1);
    const plumes = far ? 4 : 9;
    const long = 0.13 + 0.12 * tall;
    for (let k = 0; k < plumes; k++) {
      const b = (k / plumes) * TURN + i;
      const [c, s] = [cos(b), sin(b)];
      g.strip(
        line(far ? 1 : 3, (t): Triple => {
          // Shut, they are packed down inside the pipe, whichever way it leans.
          const [dx, dy, dz] = pipe(1 - 0.3 * t);
          const out = long * 0.62 * sin(t * 1.6);
          return [
            mix(dx, x + c * out, open),
            mix(dy, y + long * (t - 0.3 * t * t), open),
            mix(dz, z + s * out, open),
          ];
        }),
        [-s, 0, c],
        (t) => max(0.003, (far ? 0.09 : 0.04) * mix(0.15, 1, open) * sin(PI * (0.16 + 0.74 * t))),
        (t) => [
          blend(blend(0x8c0f1c, 0xff3a2a, t), 0xffd0a0, 0.6 * smooth(t, 0.7, 1)),
          0.05 + 0.2 * t,
          0.16 + 0.55 * t * t,
        ],
      );
    }
  }
  return g;
});

/** Black scales over something that is still hot. They lift all together, and there it is. */
export const clinker: Form = folding((far, shut) => {
  const g = new Growth();
  const roll = dice(877);
  const open = 1 - shut;
  g.turned(
    [
      [0.62, 0.02],
      [0.5, 0.2],
      [0.24, 0.36],
      [-0.03, 0.42],
    ],
    far ? 5 : 20,
    (t) => [blend(0xffb060, 0xb02a10, t), 0, 1 - 0.55 * t],
  );
  const rings = far ? [3, 5] : [4, 7, 9, 11];
  rings.forEach((many, n) => {
    // From the top one down.
    const up = 1 - (n + 0.5) / rings.length;
    for (let i = 0; i < many; i++) {
      const a = (i / many) * TURN + n * 0.7 + 0.2 * roll();
      const [c, s] = [cos(a), sin(a)];
      const long = (0.42 + 0.12 * roll()) * (far ? 1.25 : 1) * (1 - 0.2 * up);
      const [r0, y0] = [0.43 * (1 - up * up) ** 0.5 + 0.02, 0.5 * up + 0.02];
      // How far each leans out: closed they lie on each other, open they stand off.
      const rise = mix(1.45 + 1.1 * up, 0.12 + 0.95 * up, open);
      g.leaf(
        line(far ? 1 : 6, (t) => [
          c * (r0 + long * t * cos(rise + 0.4 * t)),
          y0 + long * t * sin(rise + 0.4 * t) + 0.06 * open * t,
          s * (r0 + long * t * cos(rise + 0.4 * t)),
        ]),
        beside(a),
        (t) =>
          ((far ? 3.4 : 2.7) / many) *
          (0.32 + 0.34 * r0) *
          2 *
          // A scale with a round end, and not a tile with corners.
          (far ? (t < 0.3 ? 0.8 + t : 1.1 - t) : 0.95 * Math.sqrt(1 - t ** 3) * (0.8 + 0.35 * t)),
        (t, edge) => [
          blend(blend(0x3a1a10, 0x17120f, smooth(t, 0, 0.35)), 0xc8502a, 0.85 * abs(edge) * t),
          0,
          0.5 * (1 - smooth(t, 0, 0.3)) + 0.3 * abs(edge) * t * t,
        ],
        0.6,
      );
    }
  });
  return g;
});

/** Trumpets crusted with salt, along the edge of water that nothing else will touch. */
export const saltlip: Form = (far) => {
  const g = new Growth();
  const roll = dice(881);
  for (let i = 0; i < (far ? 4 : 9); i++) {
    const a = i * GOLD;
    const away = 0.52 * Math.sqrt(i / 9);
    const tall = i ? 0.35 + 0.5 * roll() : 1;
    const half = (0.13 + 0.09 * roll()) * (0.6 + 0.4 * tall);
    const rose = roll();
    const lip = rose > 0.7 ? 0xffb2a0 : rose > 0.35 ? 0xffe9a0 : 0xffffff;
    dish(
      g,
      [cos(a) * away, 0, sin(a) * away],
      far
        ? [
            [tall, half * 1.3],
            [-0.02, half * 0.4],
          ]
        : [
            [tall * 0.45, half * 0.16],
            [tall * 0.86, half * 0.62],
            [tall, half * 1.3],
            [tall * 0.94, half * 1.36],
            [tall * 0.7, half * 0.62],
            [-0.03, half * 0.46],
          ],
      far ? 5 : 25,
      (t) => [
        far
          ? blend(lip, 0xa08a70, t)
          : t < 0.3
            ? blend(0xc86a4a, lip, t * 3)
            : blend(lip, 0x9a8468, smooth(t, 0.55, 1)),
        0,
        far ? 0.4 * (1 - t) : t < 0.05 ? 0.9 : 0.4 * (1 - smooth(t, 0.4, 0.75)),
      ],
      {
        way: a,
        tip: 0.25 * roll(),
        edge: (around) => [0.1 * cos(around * TURN * 5 + i), 0.12 * sin(around * TURN * 5 + i)],
      },
    );
  }
  return g.build();
};

/** Copper hair on the side of a chimney. The ends of it glow, and go out, and are lit again. */
export const tinder: Form = (far) => {
  const g = new Growth();
  const roll = dice(883);
  const many = far ? 9 : 34;
  for (let i = 0; i < many; i++) {
    const s = ((i + 0.5) / many) * 2 - 1 + 0.1 * (roll() - 0.5);
    const long = (0.42 + 0.58 * roll()) * (1 - 0.35 * s * s);
    const out = 0.1 + 0.2 * roll();
    const wander = 0.08 * (roll() - 0.5);
    const from = 0.24 * (roll() - 0.7);
    const hot = roll() > 0.4;
    g.strip(
      line(far ? 2 : 5, (t) => [
        s * (0.3 + 0.12 * t) + wander * sin(t * 5),
        out * sin(PI * min(1, 0.1 + 0.8 * t)) - 0.02,
        from + long * t ** 1.5 * 0.85,
      ]),
      [0.97, 0, -0.2 * s],
      (t) => (far ? 0.09 : 0.02) * (1.05 - t),
      (t) => [
        blend(blend(0x34150f, 0xb4562a, t), 0xffc070, smooth(t, 0.7, 1)),
        0.22 * t * t,
        hot ? 0.95 * smooth(t, 0.6, 1) : 0.12 * t,
      ],
    );
  }
  return g.build();
};

/** Black parasols one under the other on a chain, open side down. They live on what goes up. */
export const sootbell: Form = (far) => {
  const g = new Growth();
  const roll = dice(887);
  const chain = (t: number): Triple => [
    0.012 * sin(t * 6),
    0.03 - t * 0.86,
    0.012 * cos(t * 5) - 0.012,
  ];
  const give = (t: number) => 0.3 * t * t;
  g.stem(
    line(far ? 3 : 9, chain),
    (t) => 0.008 * (1 - 0.5 * t) + 0.01 * (1 - t) ** 9,
    far ? 3 : 5,
    (t) => [blend(0x14100f, 0x5a2a1c, t), give(t), 0.05],
  );
  for (let i = 0; i < 4; i++) {
    const t = 0.4 + 0.2 * i;
    const [x, y, z] = chain(t);
    const half = (0.15 - 0.022 * i) * (0.85 + 0.3 * roll());
    const spokes = 7;
    const phase = roll();
    // Up the outside to the top, and down the inside to the rim.
    const profile = far
      ? ([
          [0.22, 0.04],
          [-0.3, 1],
        ] as const)
      : ([
          [-0.34, 1],
          [0.02, 0.74],
          [0.2, 0.34],
          [0.24, 0.04],
          [0.16, 0.34],
          [-0.03, 0.73],
          [-0.34, 0.99],
        ] as const);
    dish(
      g,
      [x, y, z],
      profile.map(([up, wide]) => [up * half, wide * half] as const),
      far ? 6 : spokes * 4,
      (step, around) => {
        const inside = step > 0.55;
        const spoke = 0.5 + 0.5 * cos(around * TURN * spokes);
        return [
          far
            ? blend(0x2a1612, 0xa85a2c, step)
            : inside
              ? blend(0x6a1a0c, 0xffa050, spoke)
              : blend(0x2a1c18, 0x0f0c0c, step),
          give(t),
          far ? 0.3 * step : inside ? 0.1 + 0.85 * spoke : 0,
        ];
      },
      {
        way: phase * TURN,
        tip: 0.12,
        edge: (around, step) => {
          const rim = far ? step : abs(step - 0.5) * 2;
          return [
            0.09 * rim * cos(around * TURN * spokes),
            -0.1 * rim * cos(around * TURN * spokes),
          ];
        },
      },
    );
    for (let k = 0; k < spokes; k++) {
      const a = phase * TURN + (k / spokes) * TURN;
      const long = half * (0.5 + 0.9 * roll());
      if (far) continue;
      const [px, py, pz] = [x + cos(a) * half * 1.05, y - 0.42 * half, z + sin(a) * half * 1.05];
      g.strip(
        line(2, (u) => [px + cos(a) * 0.1 * half * u, py - long * u, pz + sin(a) * 0.1 * half * u]),
        beside(a),
        (u) => 0.007 * (1.1 - u),
        (u) => [blend(0x3a1810, 0xffb060, u), give(t) + 0.1 * u, 0.9 * u * u],
      );
    }
  }
  return g.build();
};

// ------------------------------------------------------------------------------------ The Still
/** A thread of a stalk with an ear at the top of it. Local +X is what it listens to. */
export const listener: Form = (far) => {
  const g = new Growth();
  const roll = dice(907);
  for (let n = 0; n < (far ? 1 : 2); n++) {
    const tall = n ? 0.44 : 0.93;
    const [x0, z0] = n ? [-0.07, 0.09] : [0, 0];
    const stalk = (t: number): Triple => [
      x0 + tall * (0.13 * t ** 3 - 0.035 * sin(t * 4)),
      tall * t - 0.02,
      z0 + tall * 0.02 * sin(t * 3 + n),
    ];
    const give = (t: number) => 0.3 * t * t;
    g.stem(
      line(far ? 4 : 14, stalk),
      (t) => tall * (0.0062 * (1.2 - 0.6 * t) + 0.02 * (1 - t) ** 22),
      far ? 3 : 6,
      (t) => [blend(0x7d868a, 0xe9eceb, t), give(t), 0.05 * t],
    );
    const [x, y, z] = stalk(1);
    const half = tall * 0.075;
    dish(
      g,
      [x + 0.3 * half, y + 0.1 * half, z],
      (far
        ? [
            [0.5, 1.05],
            [-0.45, 0.1],
          ]
        : [
            [-0.3, 0.05],
            [-0.12, 0.5],
            [0.2, 0.84],
            [0.55, 1],
            [0.57, 1.07],
            [0.16, 0.93],
            [-0.24, 0.6],
            [-0.48, 0.1],
          ]
      ).map(([up = 0, wide = 0]) => [up * half, wide * half] as const),
      far ? 6 : 16,
      (s, around) => {
        const inside = !far && s < 0.45;
        const ray = 0.5 + 0.5 * cos(around * TURN * 8);
        return [
          inside ? blend(0xb9d4ff, 0xf6f8f8, s * 2) : blend(0xf4f6f4, 0x8a9396, s),
          give(1),
          far ? 0.3 * (1 - s) : inside ? 0.5 * (1 - 1.5 * s) + 0.12 * ray : 0.04,
        ];
      },
      {
        tip: 1.18,
        // One side of it is longer than the other, like any ear.
        edge: (around, s) => [0.2 * cos(around * TURN) * (far ? 1 - s : sin(PI * s)), 0],
      },
    );
    // The one light that there is down here.
    lamp(g, [x + 0.42 * half, y + 0.12 * half, z], half * 0.2, far, give(1), 0xa9c8ff);
    if (far) continue;
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * TURN;
      const rim = half * 1.06 * (1 + 0.2 * cos(a));
      const [u, v] = [cos(a) * rim, sin(a) * rim];
      const [bx, by] = [
        x + 0.3 * half + u * 0.38 + 0.53 * half,
        y + 0.1 * half - u * 0.925 + 0.2 * half,
      ];
      const long = half * (0.35 + 0.4 * roll());
      g.strip(
        [
          [bx, by, z + v],
          [bx + long, by + (by - y) * 0.3, z + v * 1.3],
        ],
        [0, sin(a), cos(a)],
        (s) => (s < 0.5 ? half * 0.05 : 0),
        (s) => [0xf2f5f8, give(1), 0.1 + 0.3 * s],
      );
    }
  }
  return g.build();
};

/** What is left of something small, and the red feathers that have grown on it since. */
export const boneflower: Form = folding((far, open) => {
  const g = new Growth();
  const roll = dice(911);
  const bone = (t: number): Paint => [blend(0x8d9190, 0xe4e4dc, t), 0];
  // A short run of a spine, sunk to one side.
  const joints = far ? 2 : 4;
  for (let i = 0; i < joints; i++) {
    const [x, z] = [(i / (joints - 1) - 0.5) * 0.95, 0.1 * sin(i * 1.7)];
    const half = 0.12 + 0.03 * sin(i + 1);
    dish(
      g,
      [x, 0.09 + 0.03 * sin(i * 2), z],
      [
        [0.095, 0.02],
        [0.1, half],
        [0.02, half * 0.7],
        [-0.02, half * 0.7],
        [-0.1, half],
        [-0.095, 0.02],
      ].map(([up = 0, wide = 0]) => [up, wide] as const),
      far ? 5 : 9,
      () => bone(0.6),
      { tip: PI / 2, way: 0.25 * sin(i * 3) },
    );
    for (const side of far ? [1] : [-1, 1]) {
      // Ribs, broken off at different lengths.
      const long = (0.36 + 0.42 * roll()) * (side > 0 ? 1 : 0.6);
      g.stem(
        line(far ? 2 : 5, (t) => [
          x + 0.1 * t,
          0.12 + long * sin(t * 2.1) * 0.95,
          z + side * (0.1 + 0.34 * long * 1.5 * (1 - cos(t * 2))),
        ]),
        (t) => 0.021 * (1.1 - 0.6 * t),
        far ? 3 : 5,
        (t) => bone(0.35 + 0.65 * t),
      );
    }
  }
  const flowers = far ? 5 : 15;
  for (let i = 0; i < flowers; i++) {
    const at = (i / (flowers - 1) - 0.5) * 1.02;
    const side = 0.13 * (roll() - 0.5);
    const tall = 0.2 + 0.24 * roll();
    const lean = 0.5 * (roll() - 0.5);
    const top: Triple = [at + lean * tall, 0.17 + tall * mix(0.55, 1, open), side + 0.6 * side];
    g.strip(
      [[at, 0.14, side], top],
      [0, 0, 1],
      () => 0.013,
      (t) => [blend(0xc89a90, 0xe06a60, t), 0.12 * t],
    );
    const plumes = far ? 3 : 6;
    for (let k = 0; k < plumes; k++) {
      const a = (k / plumes) * TURN + i;
      const long = 0.13 + 0.05 * roll();
      g.strip(
        line(far ? 1 : 2, (t) => [
          top[0] + cos(a) * long * mix(0.06, 0.85, open) * sin(t * 1.5),
          top[1] + long * mix(-0.4 * t, 0.9 * t - 0.45 * t * t, open),
          top[2] + sin(a) * long * mix(0.06, 0.85, open) * sin(t * 1.5),
        ]),
        beside(a),
        (t) => max(0.003, (far ? 0.09 : 0.04) * mix(0.2, 1, open) * sin(PI * (0.2 + 0.7 * t))),
        (t) => [blend(0x8f1a22, 0xff8a78, t * t), 0.14 + 0.12 * t, 0.16 * t],
      );
    }
  }
  return g;
});

/** A ball of folded paper that something has made out of nothing but ooze, and left standing. */
export const oozeball: Form = (far) => {
  const g = new Growth();
  const roll = dice(919);
  const balls = far ? 1 : 3;
  for (let n = 0; n < balls; n++) {
    const half = n ? 0.17 + 0.1 * roll() : 0.47;
    const a = n * 2.4;
    const at: Triple = n ? [0.62 * cos(a), half * 0.7, 0.62 * sin(a)] : [0, 0.44, 0];
    const fins = far ? 4 : n ? 6 : 11;
    for (let i = 0; i < fins; i++) {
      const b = (i / fins) * (far ? PI : TURN);
      const steps = far ? 6 : 22;
      const middle = g.point(at[0], at[1], at[2], [0x6d7674, 0, 0.02]);
      const ring = Array.from({ length: steps + 1 }, (_, n) => {
        const k = far ? n : (n * 9) / steps;
        // From the bottom to the top, with an edge that will not lie flat.
        const t = (n / steps) * (far ? TURN : PI) - PI / 2;
        const wave = far ? 0 : 0.34 * sin(k * 2.1 + i * 1.9);
        const r = half * (far ? 1 : 1 + 0.09 * cos(k * 3.3 + i));
        return g.point(
          at[0] + r * cos(t) * cos(b + wave),
          max(-0.02, at[1] + r * sin(t)),
          at[2] + r * cos(t) * sin(b + wave),
          [blend(0xbfc8c4, 0xffffff, 0.5 + 0.5 * sin(k * 2.7 + i)), 0.01, 0.16],
        );
      });
      for (let k = 0; k < steps; k++) g.face(middle, ring[k] ?? 0, ring[k + 1] ?? 0);
    }
  }
  return g.build();
};

/** White hair on the ooze, no thicker than breath on a window. */
export const oozefelt: Form = downy((far) => {
  const g = new Growth();
  const roll = dice(929);
  for (let i = 0; i < (far ? 6 : 18); i++) {
    const a = i * GOLD;
    const away = 0.85 * Math.sqrt((i + 0.5) / 18);
    const [x, z] = [cos(a) * away, sin(a) * away];
    const b = roll() * TURN;
    const [long, high] = [0.5 + 0.6 * roll(), 0.35 + 0.65 * roll()];
    // Out of the ground, over, and into it again.
    g.strip(
      line(far ? 2 : 6, (t) => [
        x + cos(b) * long * (t - 0.5),
        high * sin(PI * t) - 0.04,
        z + sin(b) * long * (t - 0.5) + 0.08 * sin(t * 6 + i),
      ]),
      beside(b),
      (t) => (far ? 0.08 : 0.03) * sin(PI * (0.1 + 0.8 * t)),
      (t) => [blend(0x9aa3a2, 0xffffff, sin(PI * t)), 0.12 * sin(PI * t), 0.05 * sin(PI * t)],
    );
  }
  return g.build();
});

/** One thread from the roof all the way down, and a weight at the end that never touches the floor. */
export const plumbline: Form = (far) => {
  const g = new Growth();
  const hang = (t: number): Triple => [0.0016 * sin(t * 9), 0.01 - 0.985 * t, 0.0016 * cos(t * 7)];
  for (const way of far ? [0.8] : [0, PI / 2])
    band(
      g,
      line(far ? 4 : 12, hang),
      () => [cos(way), 0, sin(way)],
      () => (far ? 0.0016 : 0.0011),
      (t) => [blend(0x6f7a80, 0xdfe6ea, t), 0.4 * t * t, 0.05 + 0.12 * t],
    );
  const [x, y, z] = hang(1);
  g.turned(
    [
      [0.012, 0.0004],
      [0.007, 0.0026],
      [0, 0.0043],
      [-0.006, 0.0036],
      [-0.015, 0],
    ],
    far ? 4 : 9,
    (t) => [blend(0xf6faff, 0x9fb4c8, t), 0.4, 0.35 + 0.65 * smooth(t, 0.4, 1)],
    { at: [x, y, z] },
  );
  return g.build();
};
