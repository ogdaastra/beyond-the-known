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
    const wall: readonly (readonly [number, number])[] = far
      ? [
          [0.6, 0.02],
          [1, 0.9],
          [0.55, 1.12],
          [-0.04, 0.6],
        ]
      : [
          [0.42, 0.02],
          [0.5, 0.6],
          [0.8, 0.74],
          [0.97, 0.8],
          [1, 0.92],
          [0.96, 1.0],
          [0.76, 1.12],
          [0.5, 1.14],
          [0.22, 0.94],
          [-0.04, 0.66],
        ];
    g.turned(
      wall.map(([y, half]) => [y * tall, half * r] as const),
      far ? 7 : 22,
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
      { at, lobes: 11, depth: far ? 0 : 0.07, turn: i },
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
      const spine = (far ? [0, 1] : [0, 0.4, 0.75, 1]).map((t): Triple => {
        // Folded, they are packed down inside the tube.
        const out = long * Math.sin(t * 1.5) * mix(0.03, 0.85, open);
        const up = mix(-0.12 * t, long * (0.95 * t - 0.42 * t * t), open);
        return [top[0] + c * out, top[1] + up, top[2] + s * out];
      });
      g.strip(
        spine,
        [-s, 0, c],
        (t) => mix(0.004, (far ? 0.16 : 0.075) * Math.sin(Math.PI * (0.12 + 0.8 * t)), open),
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

/** A quill standing in bare sand, with its barbs to the current. Local X is across it. */
export const quill: Form = (far) => {
  const g = new Growth();
  const bend = (t: number): Triple => [0, t, 0.12 * Math.sin(t * 2.4)];
  g.stem(
    Array.from({ length: far ? 4 : 9 }, (_, i) => {
      const [x, y, z] = bend(i / (far ? 3 : 8));
      return [x, y - 0.05, z] as const;
    }),
    (t) => 0.026 * (1 - 0.7 * t) + 0.016 * Math.exp(-(((t - 0.12) / 0.1) ** 2)),
    far ? 3 : 6,
    (t) => [blend(0xffe0b8, 0xff8a6a, t), 0.3 * t * t, 0.4],
  );
  const barbs = far ? 7 : 17;
  for (let i = 0; i < barbs; i++) {
    const t = 0.24 + 0.74 * (i / (barbs - 1));
    const [, y, z] = bend(t);
    const long = 0.24 * Math.sin(Math.PI * (0.12 + 0.86 * ((t - 0.24) / 0.76))) ** 0.7 + 0.02;
    for (const side of [-1, 1])
      g.strip(
        [
          [0, y - 0.05, z],
          [side * long * 0.6, y + 0.02 + long * 0.25, z - 0.03],
          [side * long, y + long * 0.62, z - 0.02],
        ],
        [0, 0.9, 0.42],
        (s) => (far ? 0.1 : 0.05) * (1 - 0.45 * s),
        (s) => [
          blend(blend(0xff8a6a, 0xffd8c0, s), 0xffffff, smooth(s, 0.8, 1)),
          0.3 * t * t + 0.05 * s,
          0.35 + 0.65 * s,
        ],
      );
  }
  return g.build();
};

/** A thicket of blunt horns, wide and flat-topped. Fish hide in it. */
export const antlers: Form = (far) => {
  const g = new Growth();
  const roll = dice(317);
  const horn = (from: Triple, way: Triple, long: number, depth: number): void => {
    const to: Triple = [from[0] + way[0] * long, from[1] + way[1] * long, from[2] + way[2] * long];
    const last = depth >= (far ? 1 : 3);
    const half = 0.042 * 0.78 ** depth * (far ? 1.4 : 1);
    g.stem(
      [from, to],
      (t) => half * (last ? 1 - 0.72 * t * t : 1 - 0.16 * t),
      far ? 3 : 5,
      (t) => {
        const age = (depth + t) / 4;
        return [
          blend(blend(0x6a4a5a, 0xe8a070, age * 1.3), 0xfff4d0, last ? smooth(t, 0.4, 1) : 0),
          0,
          last ? 0.7 * smooth(t, 0.3, 1) : 0,
        ];
      },
    );
    if (last) return;
    const forks = depth === 0 ? 3 : 2;
    for (let i = 0; i < forks; i++) {
      const a = (i / forks) * TURN + roll() * 2.4;
      const next: Triple = [
        way[0] * 0.8 + Math.cos(a) * 0.62,
        Math.max(0.24, way[1] * 0.72 + 0.12),
        way[2] * 0.8 + Math.sin(a) * 0.62,
      ];
      const size = Math.hypot(...next);
      horn(to, [next[0] / size, next[1] / size, next[2] / size], long * 0.86, depth + 1);
    }
  };
  for (let i = 0; i < (far ? 5 : 6); i++) {
    const a = i * GOLD;
    const out = 0.7 + 0.5 * roll();
    const size = Math.hypot(out, 1);
    horn(
      [Math.cos(a) * 0.06, -0.05, Math.sin(a) * 0.06],
      [(Math.cos(a) * out) / size, 1 / size, (Math.sin(a) * out) / size],
      0.34,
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

/** Thin necks that stand in the sand and sway, all looking one way. Come near, and it is bare sand. */
export const necks: Form = folding((far, open) => {
  const g = new Growth();
  const roll = dice(337);
  for (let i = 0; i < (far ? 6 : 13); i++) {
    const a = i * GOLD;
    const away = 0.95 * Math.sqrt((i + 0.3) / 13) * (far ? 1.3 : 1);
    const [x, z] = [Math.cos(a) * away, Math.sin(a) * away];
    const high = (0.55 + 0.45 * roll()) * open;
    const lean = 0.1 + 0.08 * roll();
    const steps = far ? 3 : 6;
    g.stem(
      Array.from({ length: steps + 1 }, (_, k): Triple => {
        const t = k / steps;
        const hook = smooth(t, 0.76, 1);
        return [
          x + (lean * t * t + 0.1 * hook) * open,
          high * (t - 0.06 * hook) - 0.05 - 0.1 * (1 - open),
          z,
        ];
      }),
      (t) => 0.017 + 0.007 * smooth(t, 0.82, 0.95) - 0.01 * smooth(t, 0.95, 1),
      far ? 3 : 4,
      (t, around) => [
        blend(
          blend(0xe8d8b8, 0x5a4a5a, 0.5 + 0.5 * Math.sin(t * 46)),
          0x2a2030,
          t > 0.9 && Math.abs(around - 0.5) < 0.3 ? 0.8 : 0,
        ),
        0.5 * t * t,
        0.1,
      ],
    );
  }
  return g;
});
