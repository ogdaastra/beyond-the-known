import { Growth, blend, clamp, dice, mix, smooth, type Triple } from './growth';
import { GOLD, TURN, beside, folding, type Form } from './land-forms';

/** What only grows in one of the places near the shore. Each stands one unit tall. */

/** A stalk that holds one wide cap up to the light, with a younger one leaning out from under it. */
export const cap: Form = (far) => {
  const g = new Growth();
  const roll = dice(401);
  for (let i = 0; i < (far ? 2 : 3); i++) {
    const high = i ? 0.42 + 0.2 * roll() : 0.9;
    const turn = i * GOLD + 0.6;
    const lean = i ? 0.2 + 0.08 * roll() : 0.05;
    const wide = 0.37 * (i ? 0.52 : 1);
    const top: Triple = [Math.cos(turn) * lean, high, Math.sin(turn) * lean];
    const steps = far ? 4 : 10;
    g.stem(
      Array.from({ length: steps + 1 }, (_, k): Triple => {
        const t = k / steps;
        // It leaves the ground sideways and then stands up straight.
        const out = t ** 0.55;
        return [top[0] * out, mix(-0.03, high, t), top[2] * out];
      }),
      (t) => wide * (0.085 + 0.12 * (1 - t) ** 5 + 0.1 * smooth(t, 0.82, 1)),
      far ? 5 : 11,
      (t) => [blend(blend(0x4c3428, 0x9a7350, t * 1.3), 0xe0bf8c, smooth(t, 0.7, 1)), 0.25 * t],
    );
    const crown = wide * 0.34;
    const profile: readonly (readonly [number, number])[] = far
      ? [
          [crown, 0.02],
          [crown * 0.55, 0.72],
          [-0.02, 1],
          [crown * 0.18, 0.2],
        ]
      : [
          [crown * 1.02, 0.02],
          [crown, 0.2],
          [crown * 0.86, 0.45],
          [crown * 0.58, 0.72],
          [crown * 0.2, 0.92],
          [-0.018, 1],
          [-0.026, 0.985],
          [0.0, 0.9],
          [crown * 0.2, 0.55],
          [crown * 0.22, 0.16],
        ];
    g.turned(
      profile.map(([y, half]) => [y, half * wide] as const),
      far ? 9 : 33,
      (t, around) => {
        const under = t > (far ? 0.7 : 0.6);
        const gill = 0.5 + 0.5 * Math.cos(around * TURN * 11);
        if (under) return [blend(0xf0c890, 0x9a5a48, 0.55 * gill), 0.35, 0.5 - 0.3 * gill];
        const spot = 0.5 + 0.5 * Math.cos(around * TURN * 5 + t * 14);
        return [
          blend(blend(0xa85a3a, 0x5c2c34, t * 1.5), 0xe8a868, 0.3 * spot * smooth(t, 0.1, 0.5)),
          0.35,
          0.2 * smooth(t, 0.42, 0.56),
        ];
      },
      { at: top, lobes: 5, depth: far ? 0 : 0.05, turn, lean: [0.14 * Math.cos(turn), 0] },
    );
  }
  return g.build();
};

/** Pale tubes that grew one against the other, each with a red plume that it pulls in. */
export const tubes: Form = folding((far, open) => {
  const g = new Growth();
  const roll = dice(409);
  for (let i = 0; i < (far ? 5 : 11); i++) {
    const a = i * GOLD;
    const away = 0.05 * Math.sqrt(i) * (1 + 0.5 * roll());
    const high = (i ? 0.38 + 0.36 * roll() : 0.74) * 1;
    const lean = 0.35 * away + 0.05;
    const bow = 0.05 * (roll() - 0.5);
    const at = (t: number): Triple => [
      Math.cos(a) * (away + lean * t * t) + bow * Math.sin(t * 5),
      mix(-0.04, high, t),
      Math.sin(a) * (away + lean * t * t) + bow * Math.cos(t * 4),
    ];
    const steps = far ? 2 : 7;
    g.stem(
      Array.from({ length: steps + 1 }, (_, k) => at(k / steps)),
      (t) => 0.02 + 0.007 * t + (far ? 0 : 0.0022 * Math.sin(t * 46)),
      far ? 4 : 7,
      (t) => [blend(0x8e8a78, 0xefe6cf, smooth(t, 0, 0.7)), 0.3 * t],
    );
    const [x, y, z] = at(1);
    const petals = far ? 3 : 8;
    const long = mix(0.05, 0.23, open);
    for (let k = 0; k < petals; k++) {
      const b = (k / petals) * TURN + i;
      const out = mix(0.012, 0.085, open);
      const path = Array.from({ length: far ? 3 : 5 }, (_, n): Triple => {
        const s = n / (far ? 2 : 4);
        return [
          x + Math.cos(b) * out * Math.sin(s * 1.9),
          y + long * s - 0.02,
          z + Math.sin(b) * out * Math.sin(s * 1.9),
        ];
      });
      g.strip(
        path,
        beside(b),
        (s) => (far ? 0.05 : 0.036) * Math.sin(Math.PI * clamp(0.12 + 0.88 * s)) + 0.0004,
        (s) => [blend(0x7c1220, 0xff5a48, s), 0.3 + 0.7 * s, 0.25 * s],
      );
    }
  }
  return g;
});

/** Single cells as large as a fist, tight with water, heaped where a pool keeps still. */
export const pearls: Form = (far) => {
  const g = new Growth();
  const roll = dice(419);
  for (let i = 0; i < (far ? 5 : 13); i++) {
    const a = i * GOLD;
    const r = (i ? 0.13 + 0.15 * roll() : 0.42) * (i > 8 ? 0.6 : 1);
    const away = i ? 0.3 + 0.05 * i * (0.6 + 0.7 * roll()) : 0;
    const up = i ? r * (0.55 + 0.4 * roll()) : r * 0.94;
    const rows = far ? 4 : i ? 7 : 10;
    g.turned(
      Array.from({ length: rows + 1 }, (_, k) => {
        const angle = (k / rows) * Math.PI;
        return [r * Math.cos(angle), r * Math.sin(angle) * (1 + 0.06 * Math.cos(angle))] as const;
      }),
      far ? 6 : i ? 10 : 16,
      (t, around) => {
        // The light comes in at the top and gathers at the bottom, as it does in a drop.
        const spark = smooth(1 - Math.hypot(t - 0.24, (around - 0.3) * 1.4), 0.86, 0.97);
        return [
          blend(blend(0x3f8f74, 0x1f4f4c, t * 1.5), 0xc8f4c8, 0.75 * smooth(t, 0.62, 0.95) + spark),
          0.05,
          0.35 * smooth(t, 0.55, 0.95) + 0.3 * spark,
        ];
      },
      { at: [Math.cos(a) * away, up, Math.sin(a) * away], turn: i },
    );
  }
  return g.build();
};

/** Broad red ribbons that all lie over the same way, as long as an arm. */
export const redblade: Form = (far) => {
  const g = new Growth();
  const roll = dice(421);
  for (let i = 0; i < (far ? 6 : 13); i++) {
    const angle = i * GOLD;
    const foot = 0.075 * Math.sqrt(i);
    const [x, z] = [Math.cos(angle) * foot, Math.sin(angle) * foot];
    const height = 0.55 + 0.45 * roll();
    const over = 0.34 + 0.3 * roll();
    const a = 0.7 * (roll() - 0.5);
    const steps = far ? 3 : 7;
    const path = Array.from({ length: steps + 1 }, (_, k): Triple => {
      const t = k / steps;
      return [
        x + Math.cos(a) * over * t ** 1.7,
        height * (t - 0.24 * t ** 3) - 0.03 * (1 - t),
        z + Math.sin(a) * over * t ** 1.7 + 0.02 * Math.sin(t * 7 + i),
      ];
    });
    const width = (t: number) => (far ? 0.11 : 0.082) * Math.sin(Math.PI * clamp(0.22 + 0.78 * t));
    const skin = (t: number, edge = 0): [number, number, number] => [
      blend(blend(0x4e1c26, 0xb8433c, t * 1.4), 0xffa878, smooth(t, 0.6, 1) * (edge ? 0.9 : 0.5)),
      t * t,
      0.08 * t,
    ];
    if (far) g.strip(path, beside(a), width, skin);
    else g.leaf(path, beside(a), width, skin, 0.3);
  }
  return g.build();
};

/** A bent arm across the current, with a row of strings standing on it and a bead at the end of each. */
export const harp: Form = (far) => {
  const g = new Growth();
  const roll = dice(431);
  for (let arm = 0; arm < (far ? 2 : 3); arm++) {
    const way = arm === 1 ? -1 : 1;
    const wide = arm === 2 ? 0.26 : 0.46;
    const base = arm === 2 ? 0.3 : 0.1;
    const turn = arm === 2 ? 0.7 : 0.08 * way;
    const at = (t: number): Triple => {
      const out = way * wide * t;
      return [
        Math.sin(turn) * out,
        base * smooth(t, 0, 0.3) - 0.04 * (1 - smooth(t, 0, 0.2)) + 0.08 * t * t,
        Math.cos(turn) * out,
      ];
    };
    const steps = far ? 4 : 11;
    g.stem(
      Array.from({ length: steps + 1 }, (_, k) => at(k / steps)),
      (t) => 0.026 * (1 - 0.66 * t),
      far ? 4 : 7,
      (t) => [blend(0x6a3a5a, 0xc890b0, t), 0.1 * t],
    );
    const strings = far ? 5 : 12;
    for (let k = 0; k < strings; k++) {
      const t = 0.12 + (0.88 * (k + 0.5)) / strings;
      const [x, y, z] = at(t);
      const long =
        (0.88 - base) * (1 - 0.5 * t * t) * (0.88 + 0.12 * roll()) * (arm === 2 ? 0.8 : 1);
      const rows = far ? 2 : 6;
      g.stem(
        Array.from({ length: rows + 1 }, (_, n): Triple => {
          const s = n / rows;
          return [x + 0.03 * s * s, y + long * s, z + way * 0.05 * s * s];
        }),
        (s) => 0.0085 * (1 - 0.55 * s),
        far ? 3 : 5,
        (s) => [blend(0xa86a90, 0xffe0e8, s), s * s],
      );
      if (!far)
        g.turned(
          [
            [0.018, 0.001],
            [0.01, 0.014],
            [-0.004, 0.016],
            [-0.016, 0.004],
          ],
          6,
          () => [0xfff0d8, 1, 0.9],
          { at: [x + 0.03, y + long, z + way * 0.05] },
        );
    }
  }
  return g.build();
};

/** Threads that hang from the roof of a cave, each with drops of light on it for whatever comes near. */
export const wicks: Form = (far) => {
  const g = new Growth();
  const roll = dice(439);
  const many = far ? 5 : 13;
  for (let i = 0; i < many; i++) {
    const a = i * GOLD;
    const away = 0.24 * Math.sqrt(i / many);
    const [x, z] = [Math.cos(a) * away, Math.sin(a) * away];
    const long = i ? 0.3 + 0.62 * roll() ** 1.4 : 1;
    const swing = roll() * TURN;
    const steps = far ? 2 : 6;
    const at = (t: number): Triple => [
      x + 0.02 * Math.sin(t * 5 + swing),
      0.03 - long * t,
      z + 0.02 * Math.cos(t * 4 + swing),
    ];
    g.strip(
      Array.from({ length: steps + 1 }, (_, k) => at(k / steps)),
      beside(a),
      (t) => (far ? 0.022 : 0.008) * (1 - 0.5 * t),
      (t) => [blend(0x4a5a58, 0x9ad8d0, t), 0.6 * t * t, far ? 0.8 * t : 0.25 * t],
    );
    if (far) continue;
    const drops = 2 + Math.floor(4 * long);
    for (let k = 1; k <= drops; k++) {
      const t = k / drops;
      const r = 0.009 + 0.011 * t;
      g.turned(
        [
          [r * 1.5, 0.0005],
          [r * 0.5, r * 0.75],
          [-r * 0.5, r * 0.8],
          [-r * 1.2, 0.0005],
        ],
        5,
        (step) => [blend(0xd8fff0, 0x6ce8d8, step), 0.6 * t * t, 1],
        { at: at(t) },
      );
    }
  }
  return g.build();
};
