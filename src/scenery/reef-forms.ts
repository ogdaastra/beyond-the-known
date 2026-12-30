import { Growth, blend, dice, mix, smooth, type Triple } from './growth';
import { GOLD, TURN, beside, folding, type Form } from './land-forms';

/** What the open sea floor was missing. Each stands one unit tall. */

/** A ribbed vase as tall as a person, soft inside, that breathes the sea in and out. */
export const barrel: Form = (far) => {
  const g = new Growth();
  const roll = dice(311);
  for (let i = 0; i < (far ? 2 : 3); i++) {
    const tall = i ? 0.4 + 0.2 * roll() : 1;
    const at: Triple = i ? [i === 1 ? 0.42 : -0.3, 0, i === 1 ? 0.12 : 0.34] : [0, 0, 0];
    const r = 0.3 * tall ** 0.8;
    // The foot goes well into the ground, so that none of it shows on a slope.
    const wall: readonly (readonly [number, number])[] = far
      ? [
          [0.6, 0.02],
          [1, 0.86],
          [0.55, 1.12],
          [-0.32 / tall, 0.55],
        ]
      : [
          [0.42, 0.02],
          [0.56, 0.6],
          [0.86, 0.72],
          [0.985, 0.78],
          [1, 0.86],
          [0.96, 0.95],
          [0.74, 1.1],
          [0.46, 1.13],
          [0.16, 0.9],
          [-0.32 / tall, 0.55],
        ];
    const [lx, lz, wave] = [0.12 * (roll() - 0.5), 0.12 * (roll() - 0.5), roll() * TURN];
    g.turned(
      wall.map(([y, half]) => [y * tall, half * r] as const),
      far ? 8 : 22,
      (t, around) => {
        const inside = t < (far ? 0.3 : 0.38);
        const rib = 0.5 + 0.5 * Math.cos(around * TURN * 11);
        return [
          inside
            ? blend(0x2a1430, 0xff9a80, t * 2)
            : blend(blend(0xffc890, 0xb0506a, t * 0.9), 0x5a2848, 0.6 * (1 - rib)),
          0,
          inside ? 0.7 * (1 - t) : 0.15 * rib,
        ];
      },
      {
        at,
        lobes: 11,
        depth: far ? 0 : 0.07,
        turn: i,
        lean: [lx, lz],
        bend: (y) => [0.03 * Math.sin(y * 3.4 + wave), 0.03 * Math.cos(y * 2.9 + wave)],
      },
    );
  }
  return g.build();
};

/** Tubes with a double crown of feathers. All of it is gone in a blink when somebody comes close. */
export const feathers: Form = folding((far, open) => {
  const g = new Growth();
  const roll = dice(313);
  for (let i = 0; i < (far ? 4 : 7); i++) {
    const a = i * GOLD;
    const away = i ? 0.14 + 0.24 * roll() : 0;
    const high = (i ? 0.4 + 0.25 * roll() : 0.66) * 1;
    const at: Triple = [Math.cos(a) * away, 0, Math.sin(a) * away];
    const top: Triple = [at[0] * 1.3, high, at[2] * 1.3];
    g.stem(
      [[at[0], -0.03, at[2]], [at[0] * 1.1, high * 0.5, at[2] * 1.1], top],
      (t) => 0.026 + 0.012 * t,
      far ? 3 : 6,
      (t) => [blend(0x7a6a5a, 0xd8c4a4, 0.5 + 0.5 * Math.sin(t * 24)), 0.05 * t],
    );
    const plumes = far ? 5 : 13;
    const [warm, long] = [roll() > 0.5, 0.3 + 0.08 * roll()];
    for (let k = 0; k < plumes; k++) {
      const b = (k / plumes) * TURN + 0.2;
      const [c, s] = [Math.cos(b), Math.sin(b)];
      const spine = (far ? [0, 1] : [0, 0.25, 0.5, 0.72, 0.9, 1]).map((t): Triple => {
        // Folded, they are packed down inside the tube.
        const out = long * Math.sin(t * 1.5) * mix(0.03, 0.85, open);
        const up = mix(-0.12 * t, long * (0.95 * t - 0.42 * t * t), open);
        return [top[0] + c * out, top[1] + up, top[2] + s * out];
      });
      g.strip(
        spine,
        [-s, 0, c],
        (t) =>
          mix(
            0.004,
            (far ? 0.16 : 0.075) *
              Math.sin(Math.PI * (far ? 0.12 + 0.8 * t : 0.1 + 0.86 * t ** 1.4)),
            open,
          ),
        (t) => [
          blend(
            blend(0xfff0e0, warm ? 0xe0405a : 0x7a50d8, 0.25 + 0.75 * Math.abs(Math.sin(t * 7))),
            0xffffff,
            0.5 * smooth(t, 0.8, 1),
          ),
          0.1 + 0.2 * t,
          0.4 * t,
        ],
      );
    }
  }
  return g;
});

/**
 * A fleshy quill standing in bare sand. Two pleated vanes cup into the current, and all of it winds
 * a little as it rises. Local X is across it.
 */
export const quill: Form = (far) => {
  const g = new Growth();
  const roll = dice(313);
  // It leans back and comes round again on the way up.
  const line = (t: number): Triple => [
    0.05 * Math.sin(t * 3.6) * t,
    t,
    0.17 * t * t - 0.06 * Math.sin(t * 5.2),
  ];
  const steps = far ? 3 : 6;
  g.stem(
    Array.from({ length: steps + 1 }, (_, i) => {
      const [x, y, z] = line((0.94 * i) / steps);
      return [x, y - 0.06 * (1 - y), z] as const;
    }),
    (t) => 0.022 * (1 - 0.7 * t) + 0.022 * Math.exp(-(((t - 0.13) / 0.12) ** 2)),
    far ? 3 : 5,
    (t) => [blend(0xf6cfa4, 0xe8785c, t), 0.3 * t * t, 0.3],
    true,
  );
  const [rows, across] = far ? [5, 1] : [20, 2];
  for (const side of [-1, 1]) {
    // The two of them never start at the same height, nor end at it.
    const [low, high] = [0.17 + 0.06 * roll(), 0.95 + 0.05 * roll()];
    const [wave, bite] = [roll() * TURN, 0.35 + 0.3 * roll()];
    let before = -1;
    for (let row = 0; row <= rows; row++) {
      const up = row / rows;
      const t = low + (high - low) * up;
      const [x, y, z] = line(t);
      const pleat = far ? 0 : row % 2 ? 1 : -1;
      const nibbled = far ? 0 : 0.3 * Math.exp(-(((up - bite) / 0.05) ** 2));
      const wide =
        (0.02 + 0.2 * Math.sin(Math.PI * up ** 0.74) ** 0.75) *
        (1 + 0.1 * Math.sin(up * 9 + wave)) *
        (1 - nibbled);
      const turn = 0.5 - up;
      const [c, d] = [Math.cos(turn), Math.sin(turn)];
      const first = g.point(x, y, z, [
        blend(0xd9604e, 0xb8443e, pleat > 0 ? 0.5 : 0),
        0.3 * t * t,
        0.15,
      ]);
      for (let k = 1; k <= across; k++) {
        const share = k / across;
        // The edge lags behind the pleats, so it is a row of soft points.
        const out = wide * share * (k === across ? 1 + 0.07 * pleat : 1);
        const front = wide * (0.46 * share ** 1.6 + 0.09 * pleat * share);
        g.point(
          x + side * c * out - d * front,
          y + wide * 0.62 * share ** 1.5,
          z + side * d * out + c * front,
          [
            blend(blend(0xe07058, 0xffd2b4, share), 0xa8443c, pleat < 0 ? 0.34 : 0),
            0.3 * t * t + 0.08 * share,
            0.12 + 0.6 * share * share * (pleat < 0 ? 0.6 : 1),
          ],
        );
      }
      if (before >= 0)
        for (let k = 0; k < across; k++) {
          g.face(before + k, before + k + 1, first + k);
          g.face(first + k, before + k + 1, first + k + 1);
        }
      before = first;
    }
  }
  return g.build();
};

/** A thicket of horns that fork and curve up to the light, pale and worn round at the tips. */
export const antlers: Form = (far) => {
  const g = new Growth();
  const roll = dice(317);
  const horn = (from: Triple, way: Triple, long: number, depth: number): void => {
    const last = depth >= (far ? 1 : 3);
    const half = 0.042 * 0.78 ** depth * (far ? 1.4 : 1);
    // Every one of them bends upwards on its way out.
    const rise = 0.16 * long * (1 - way[1]);
    const at = (t: number): Triple => [
      from[0] + way[0] * long * t,
      from[1] + way[1] * long * t + rise * t * t,
      from[2] + way[2] * long * t,
    ];
    const to = at(1);
    g.stem(
      last && !far ? [from, at(0.72), to] : [from, to],
      (t) => half * (last ? 1 - 0.5 * t : 1 - 0.2 * t),
      far ? 3 : last ? 4 : 5,
      (t) => {
        const age = (depth + t) / 4;
        return [
          blend(blend(0x6a4a5a, 0xe8a070, age * 1.3), 0xfff4d0, last ? smooth(t, 0.4, 1) : 0),
          0,
          last ? 0.7 * smooth(t, 0.3, 1) : 0,
        ];
      },
      last,
    );
    if (last) return;
    const forks = depth === 0 ? 3 : 2;
    const spin = roll() * TURN;
    for (let i = 0; i < forks; i++) {
      const a = spin + (i / forks) * TURN + 0.9 * (roll() - 0.5);
      const next: Triple = [
        way[0] * 0.8 + Math.cos(a) * 0.62,
        Math.max(0.24, way[1] * 0.72 + 0.12),
        way[2] * 0.8 + Math.sin(a) * 0.62,
      ];
      const size = Math.hypot(...next);
      // Out of the last one, not from the end of it, so that no joint shows.
      const root: Triple = [
        to[0] - way[0] * half * 0.6,
        to[1] - way[1] * half * 0.6,
        to[2] - way[2] * half * 0.6,
      ];
      horn(
        root,
        [next[0] / size, next[1] / size, next[2] / size],
        long * (0.74 + 0.24 * roll()),
        depth + 1,
      );
    }
  };
  for (let i = 0; i < 5; i++) {
    const a = i * 1.257 + 0.8 * roll();
    const out = 0.6 + 0.6 * roll();
    const size = Math.hypot(out, 1);
    horn(
      [Math.cos(a) * 0.06, -0.05, Math.sin(a) * 0.06],
      [(Math.cos(a) * out) / size, 1 / size, (Math.sin(a) * out) / size],
      0.35,
      0,
    );
  }
  return g.build();
};

/** Long red ribbons with crimped edges. They never hang still. */
export const streamers: Form = (far) => {
  const g = new Growth();
  const roll = dice(331);
  for (let i = 0; i < (far ? 5 : 11); i++) {
    const a = i * GOLD;
    const high = 0.5 + 0.5 * roll();
    const out = 0.1 + 0.26 * roll();
    const steps = far ? 3 : 9;
    const wind = roll() * TURN;
    const path = Array.from({ length: steps + 1 }, (_, k): Triple => {
      const t = k / steps;
      return [
        Math.cos(a) * out * t + 0.05 * Math.sin(t * 8 + wind) * t,
        high * t - 0.03 * (1 - t),
        Math.sin(a) * out * t + 0.05 * Math.cos(t * 7 + wind) * t,
      ];
    });
    const skin = (t: number, edge = 0) =>
      [
        blend(
          blend(0x4a1426, 0xd8405a, t),
          0xffb8a0,
          0.7 * Math.abs(edge) + 0.3 * smooth(t, 0.7, 1),
        ),
        0.05 + 0.95 * t * t,
        0.12 * t,
      ] as const;
    const width = (t: number) =>
      (far ? 0.12 : 0.075) *
      (0.4 + 0.6 * Math.sin(Math.PI * Math.min(1, 0.1 + t * 0.82))) *
      (1 + (far ? 0 : 0.3 * Math.sin(t * 40 + i)));
    if (far) g.strip(path, beside(a), width, skin);
    else g.leaf(path, beside(a), width, skin, 0.2);
  }
  return g.build();
};

/**
 * Thin necks that stand in the sand and sway, all looking one way, each with a blunt little head.
 * Come near, and it is bare sand.
 */
export const necks: Form = folding((far, open) => {
  const g = new Growth();
  const roll = dice(337);
  // Most of the rings are in the head and in the bend under it.
  const rings = far ? [0, 0.6, 0.86, 1] : [0, 0.34, 0.58, 0.72, 0.82, 0.9, 0.96, 1];
  const thick = far
    ? [0.017, 0.017, 0.024, 0]
    : [0.016, 0.017, 0.017, 0.017, 0.018, 0.023, 0.021, 0];
  const last = rings.length - 1;
  for (let i = 0; i < (far ? 6 : 10); i++) {
    // They keep out of each other's reach, and that is all the order there is.
    const a = i * GOLD + 1.1 * roll();
    const away = 0.95 * Math.sqrt((i + 0.9 * roll()) / 10) * (far ? 1.25 : 1);
    const [x, z] = [Math.cos(a) * away, Math.sin(a) * away];
    const high = (0.5 + 0.56 * roll()) * open;
    const [lean, nod] = [0.08 + 0.22 * roll(), 1.1 + 0.4 * roll()];
    const aside = 0.1 * (roll() - 0.5);
    let [px, py] = [x, -0.05 - 0.1 * (1 - open)];
    g.stem(
      rings.map((t, k): Triple => {
        // Upright, and then over into the current in one curve.
        const from = rings[k - 1] ?? 0;
        const way = lean + nod * smooth((t + from) / 2, 0.5, 0.92);
        px += Math.sin(way) * (t - from) * high;
        py += Math.cos(way) * (t - from) * high;
        return [px, py, z + aside * Math.sin(t * 4) * open];
      }),
      (t) => thick[Math.round(t * last)] ?? 0,
      far ? 3 : 4,
      (k) => {
        const t = rings[Math.round(k * last)] ?? 1;
        return [
          blend(
            blend(0xf0dfbc, 0x7a6660, 0.5 + 0.5 * Math.sin(t * 31 + i)),
            0x2a2028,
            // The eyes, and dark lips.
            far ? 0 : t > 0.95 ? 0.75 : 0,
          ),
          0.5 * t * t,
          0.1,
        ];
      },
      true,
    );
  }
  return g;
});

/** Fat little cups side by side on one skin, each with its mouth open. It lies along the ground. */
export const polyps: Form = (far) => {
  const g = new Growth();
  const roll = dice(233);
  const lying: [x: number, z: number, r: number][] = [];
  const count = far ? 10 : 28;
  for (let n = 0; n < 400 && lying.length < count; n++) {
    // The old ones in the middle are the largest, and nobody grows on top of a neighbour.
    const away = Math.sqrt(roll());
    const a = roll() * TURN;
    const r = (far ? 0.19 : 0.125) * (1.1 - 0.5 * away) * (0.75 + 0.5 * roll());
    const [x, z] = [Math.cos(a) * away * 0.92, Math.sin(a) * away * (0.7 + 0.2 * Math.sin(a * 2))];
    if (lying.some(([px, pz, pr]) => Math.hypot(px - x, pz - z) < (pr + r) * 0.8)) continue;
    lying.push([x, z, r]);
    const high = r * (0.75 + 0.7 * roll());
    const tone = roll();
    const [lx, lz] = [0.5 * (roll() - 0.5) + 0.3 * x, 0.5 * (roll() - 0.5) + 0.3 * z];
    const skin = (t: number) =>
      [
        blend(
          blend(0xfff2cf, tone > 0.6 ? 0xf0a070 : 0xe07a6e, smooth(t, 0.1, 0.55)),
          0x6a3a48,
          smooth(t, 0.6, 1),
        ),
        0,
        t < 0.4 ? 0.3 * (1 - t) : 0.05,
      ] as const;
    if (far) {
      // From this far, a cup is a low mound in the colour of its side.
      g.bead([x, 0, z], r, high * 0.85, 5, (t) => skin(0.3 + 0.7 * t), false);
      continue;
    }
    const at: Triple = [x, 0, z];
    const mouth = g.point(
      x + lx * high * 0.7,
      high * 0.72,
      z + lz * high * 0.7,
      [0x7a3048, 0, 0.5],
    );
    const sides = 8;
    g.turned(
      [
        [high, r * 0.56],
        [high * 0.72, r * 0.95],
        [-0.12 * r, r * 0.86],
      ],
      sides,
      (t) => skin(0.1 + 0.9 * t),
      { at, turn: a, lean: [lx, lz] },
    );
    for (let i = 0; i < sides; i++) g.face(mouth, mouth + 1 + ((i + 1) % sides), mouth + 1 + i);
  }
  return g.build();
};
