import { Float32BufferAttribute, Vector3, type BufferGeometry } from 'three';
import { Growth, blend, clamp, dice, mix, smooth, type Triple } from './growth';

/** Every form stands one unit tall with its foot at the origin. `far` is the same shape, cheaper. */
export type Form = (far: boolean) => BufferGeometry;

/**
 * A form that can fold. It is built twice, open and shut, and every point carries the way from the one
 * to the other. The two must be made of the same points in the same order.
 */
export function folding(make: (far: boolean, open: number) => Growth): Form {
  return (far) => {
    const open = make(far, 1).build();
    const shut = make(far, 0).build();
    const [from, to] = [open.getAttribute('position'), shut.getAttribute('position')];
    if (from.count !== to.count) throw new Error('Cannot fold this');
    const way = new Float32Array(from.count * 3);
    for (let i = 0; i < way.length; i++) way[i] = (to.array[i] ?? 0) - (from.array[i] ?? 0);
    open.setAttribute('shut', new Float32BufferAttribute(way, 3));
    shut.dispose();
    return open;
  };
}

/** Faces all of a form mostly upward, so that the light falls on it as on the ground below. */
export const downy =
  (make: Form): Form =>
  (far) => {
    const form = make(far);
    const normal = form.getAttribute('normal');
    const way = new Vector3();
    for (let i = 0; i < normal.count; i++) {
      way.fromBufferAttribute(normal, i);
      if (way.y < 0) way.negate();
      way
        .multiplyScalar(0.55)
        .setY(way.y + 0.8)
        .normalize();
      normal.setXYZ(i, way.x, way.y, way.z);
    }
    return form;
  };

export const TURN = Math.PI * 2;
/** Turns that never line up with each other. */
export const GOLD = 2.39996;

/** A stem that rises and leans out, falling over at the end by `fall`. */
export function arc(
  angle: number,
  from: number,
  reach: number,
  height: number,
  fall: number,
  steps: number,
): Triple[] {
  const [x, z] = [Math.cos(angle), Math.sin(angle)];
  return Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps;
    const out = from + reach * t ** 1.7;
    return [x * out, height * (t * (1 + fall) - fall * t ** 3) - 0.03 * (1 - t), z * out];
  });
}
export const beside = (angle: number): Triple => [-Math.sin(angle), 0, Math.cos(angle)];

/** Straps of stiff grass that part from one foot. */
export const tussock: Form = (far) => {
  const g = new Growth();
  const roll = dice(11);
  for (let i = 0; i < (far ? 7 : 19); i++) {
    const angle = i * GOLD;
    const height = 1 - 0.028 * i * (far ? 2.4 : 1);
    const spine = arc(
      angle,
      0.02 + 0.004 * i,
      0.2 + 0.03 * i * (far ? 2.4 : 1),
      height,
      0.35,
      far ? 2 : 4,
    );
    const warm = roll();
    const skin = (t: number, edge = 0) =>
      [
        blend(
          blend(0x3a2a24, warm > 0.7 ? 0x9a5a3c : 0x8b7a45, smooth(t, 0, 0.45)),
          warm > 0.7 ? 0xe0a272 : 0xe6d79b,
          smooth(t, 0.4, 1) * (edge === 0 ? 1 : 0.72),
        ),
        t * t,
      ] as const;
    const width = (t: number) => (far ? 0.1 : 0.058) * (1 - t ** 2.2);
    if (far) g.strip(spine, beside(angle), width, skin);
    else g.leaf(spine, beside(angle), width, skin, 0.5);
  }
  return g.build();
};

/** Low domes packed together, with fine stalks that carry a bead each. */
export const cushion: Form = (far) => {
  const g = new Growth();
  const roll = dice(5);
  const domes = far ? 4 : 9;
  for (let i = 0; i < domes; i++) {
    const r = i === 0 ? 0.56 : 0.24 + 0.24 * roll();
    const away = i === 0 ? 0 : 0.34 + 0.44 * roll();
    const at: Triple = [Math.cos(i * GOLD) * away, 0, Math.sin(i * GOLD) * away];
    const high = r * (1.05 + 0.3 * roll());
    const tone = roll();
    g.turned(
      [
        [high, 0],
        [high * 0.93, r * 0.42],
        [high * 0.7, r * 0.78],
        [high * 0.35, r],
        [-0.06, r * 0.94],
      ],
      far ? 6 : 12,
      (t, around) => [
        blend(
          blend(tone > 0.55 ? 0xc9b98c : 0xa9b08c, tone > 0.55 ? 0x94704f : 0x6d7a5a, t * 1.5),
          0x40302b,
          smooth(t + 0.06 * Math.sin(around * TURN * 5), 0.45, 1),
        ),
        0,
      ],
      { at, lobes: 6, depth: 0.05, turn: i },
    );
    if (far) continue;
    for (let k = 0; k < 4; k++) {
      const a = roll() * TURN;
      const d = roll() * r * 0.75;
      const top = high + 0.16 + 0.2 * roll();
      const [x, z] = [at[0] + Math.cos(a) * d, at[2] + Math.sin(a) * d];
      g.stem(
        [
          [x, high * 0.6, z],
          [x + 0.02, top - 0.05, z],
        ],
        () => 0.007,
        3,
        (t) => [0x8d5a48, t * 0.5],
      );
      g.turned(
        [
          [0.035, 0],
          [0, 0.03],
          [-0.035, 0],
        ],
        4,
        () => [0xffc9a0, 0.5, 0.5],
        { at: [x + 0.02, top, z] },
      );
    }
  }
  return g.build();
};

/** Bare canes with a ringed head. The heads hold a little light. */
export const reed: Form = (far) => {
  const g = new Growth();
  const roll = dice(23);
  for (let i = 0; i < (far ? 5 : 11); i++) {
    const angle = i * GOLD;
    const height = 1 - 0.42 * roll();
    const lean = 0.05 + 0.15 * roll();
    const foot = 0.03 + 0.09 * roll();
    const spine = arc(angle, foot, lean, height * 0.88, 0.05, far ? 2 : 5);
    g.stem(
      spine,
      (t) => (far ? 0.014 : 0.0095) * (1 - 0.45 * t),
      3,
      (t) => [blend(0x3b4a3f, 0xb9b487, t), t * t],
    );
    const top = spine[spine.length - 1] ?? [0, 1, 0];
    g.turned(
      far
        ? [
            [0.12, 0.004],
            [0.05, 0.028],
            [-0.03, 0.006],
          ]
        : [
            [0.15, 0.002],
            [0.11, 0.014],
            [0.085, 0.024],
            [0.07, 0.016],
            [0.045, 0.029],
            [0.028, 0.018],
            [0, 0.027],
            [-0.03, 0.007],
          ],
      far ? 4 : 7,
      (t) => [blend(0xffe9c2, 0x9c4a3d, t * 1.1), 1, 0.9 * (1 - t)],
      { at: [top[0], top[1], top[2]] },
    );
    if (!far && i % 3 === 0)
      g.leaf(
        arc(angle + 0.9, foot, 0.2, height * 0.5, 0.6, 4),
        beside(angle + 0.9),
        (t) => 0.035 * (1 - t * t),
        (t) => [blend(0x41523f, 0x9fae78, t), t * t],
      );
  }
  return g.build();
};

/** Tall feathers: one bowed rib each, with barbs down both sides of it. */
export const plume: Form = (far) => {
  const g = new Growth();
  const feathers = far ? 3 : 5;
  for (let i = 0; i < feathers; i++) {
    const angle = i * GOLD + 0.4;
    const height = 1 - 0.13 * i;
    const spine = arc(angle, 0.02, 0.18 + 0.07 * i, height, 0.16, far ? 4 : 9);
    const [ox, oz] = [Math.cos(angle), Math.sin(angle)];
    const across = beside(angle);
    if (far) {
      g.strip(
        spine,
        across,
        (t) => 0.27 * smooth(t, 0.14, 0.5) * (1 - 0.8 * t ** 3) + 0.012,
        (t) => [blend(0x613744, 0xf3cdb7, smooth(t, 0.1, 0.9)), t * t],
      );
      continue;
    }
    g.stem(
      spine,
      (t) => 0.011 * (1 - 0.75 * t),
      4,
      (t) => [blend(0x47262f, 0xd9a48e, t), t * t],
    );
    const pairs = 17;
    for (let k = 0; k < pairs; k++) {
      const t = 0.2 + (0.79 * k) / pairs;
      const n = t * (spine.length - 1);
      const [a, b] = [spine[Math.floor(n)], spine[Math.min(spine.length - 1, Math.ceil(n))]];
      if (!a || !b) continue;
      const f = n % 1;
      const at: Triple = [mix(a[0], b[0], f), mix(a[1], b[1], f), mix(a[2], b[2], f)];
      const long = 0.16 * Math.sin(Math.PI * Math.min(1, 0.14 + t * 0.86)) ** 0.7 + 0.02;
      for (const hand of [-1, 1]) {
        const out: Triple = [across[0] * hand, 0, across[2] * hand];
        const tip: Triple = [
          at[0] + out[0] * long + ox * long * 0.35,
          at[1] + long * 0.62 - long * long * 1.6,
          at[2] + out[2] * long + oz * long * 0.35,
        ];
        const half: Triple = [
          mix(at[0], tip[0], 0.5),
          mix(at[1], tip[1], 0.5) + long * 0.14,
          mix(at[2], tip[2], 0.5),
        ];
        g.leaf(
          [at, half, tip],
          [ox * 0.5, 0.86, oz * 0.5],
          (s) => 0.03 * (1 - s * s),
          (s) => [
            blend(blend(0x7c3e4d, 0xc77f79, t), 0xffe6cd, smooth(s, 0.2, 1) * (0.35 + 0.65 * t)),
            t * t + 0.12 * s,
            0.25 * s * t,
          ],
          0.2,
        );
      }
    }
  }
  return g.build();
};

/** Young fronds, still wound up tight. */
export const coil: Form = (far) => {
  const g = new Growth();
  const roll = dice(31);
  for (let i = 0; i < (far ? 3 : 6); i++) {
    const angle = i * GOLD;
    const height = (1 - 0.1 * i) * (0.72 + 0.1 * roll());
    const [ox, oz] = [Math.cos(angle), Math.sin(angle)];
    const reach = 0.12 + 0.12 * roll();
    const steps = far ? 11 : 42;
    const spine: Triple[] = [];
    const radius = 0.17 - 0.012 * i;
    for (let k = 0; k <= steps; k++) {
      const t = k / steps;
      if (t < 0.45) {
        const s = t / 0.45;
        spine.push([ox * reach * s * s, height * s - 0.02, oz * reach * s * s]);
      } else {
        const s = (t - 0.45) / 0.55;
        const turn = s * TURN * 1.65;
        const r = radius * (1 - 0.82 * s);
        const out = reach + radius - r * Math.cos(turn);
        spine.push([ox * out, height + r * Math.sin(turn), oz * out]);
      }
    }
    g.stem(
      spine,
      (t) => 0.026 * (1 - 0.62 * t),
      far ? 3 : 6,
      (t, around) => [
        blend(
          blend(0x2c2f3d, 0x4f8a86, smooth(t, 0, 0.5)),
          around < 0.5 ? 0xc6e7bd : 0x8a6aa0,
          smooth(t, 0.4, 1),
        ),
        t * t * 0.7,
        smooth(t, 0.75, 1) * 0.8,
      ],
    );
    if (far) continue;
    // Short leaflets up the straight part only.
    for (let k = 1; k < 9; k++) {
      const at = spine[Math.round((k + 2) * 1.6)];
      if (!at) continue;
      for (const hand of [-1, 1]) {
        const [sx, , sz] = beside(angle);
        const long = 0.055 + 0.006 * k;
        g.leaf(
          [
            at,
            [at[0] + sx * hand * long * 0.6, at[1] + 0.02, at[2] + sz * hand * long * 0.6],
            [at[0] + sx * hand * long, at[1] - 0.012, at[2] + sz * hand * long],
          ],
          [ox * 0.4, 0.9, oz * 0.4],
          (s) => 0.032 * (1 - s * s),
          (s) => [blend(0x33505a, 0x93c9a5, s), (k / 26) ** 2],
        );
      }
    }
  }
  return g.build();
};

/** Bulbs on bowed stalks. Clear by day. By night they are what you find the path by. */
export const lantern: Form = (far) => {
  const g = new Growth();
  const roll = dice(41);
  for (let i = 0; i < (far ? 4 : 7); i++) {
    const angle = i * GOLD;
    const height = 0.95 - 0.1 * i * (far ? 1.5 : 1);
    const spine = arc(angle, 0.02, 0.16 + 0.05 * i, Math.max(0.2, height), 0.42, far ? 3 : 9);
    g.stem(
      spine,
      (t) => 0.016 * (1 - 0.5 * t),
      far ? 3 : 4,
      (t) => [blend(0x33232c, 0x9b6b62, t), t * t * 0.8],
    );
    const top = spine[spine.length - 1] ?? [0, 1, 0];
    const r = 0.075 + 0.035 * roll();
    g.turned(
      far
        ? [
            [r * 0.9, 0],
            [0, r],
            [-r * 1.5, r * 0.2],
          ]
        : [
            [r * 1.1, 0.004],
            [r * 0.95, r * 0.34],
            [r * 0.4, r * 0.86],
            [-r * 0.2, r],
            [-r * 0.9, r * 0.66],
            [-r * 1.3, r * 0.3],
            [-r * 1.75, r * 0.05],
          ],
      far ? 5 : 15,
      (t, around) => [
        blend(0x8a4d58, blend(0xffe3a8, 0xf2a37b, 0.5 + 0.5 * Math.sin(around * TURN * 4)), t * 2),
        0.8,
        0.35 + 0.65 * smooth(t, 0.1, 0.55),
      ],
      { at: [top[0], top[1] - r * 0.6, top[2]], lobes: 4, depth: 0.05 },
    );
  }
  // Broad leaves that lie on the ground around the foot.
  for (let i = 0; i < (far ? 3 : 6); i++) {
    const angle = i * GOLD + 1;
    const [x, z] = [Math.cos(angle), Math.sin(angle)];
    const long = 0.34 + 0.1 * roll();
    g.leaf(
      [
        [0, 0.02, 0],
        [x * long * 0.5, 0.11, z * long * 0.5],
        [x * long * 0.85, 0.07, z * long * 0.85],
        [x * long, 0.015, z * long],
      ],
      beside(angle),
      (t) => 0.2 * Math.sin(Math.PI * Math.min(1, 0.12 + t * 0.88)),
      (t, edge) => [blend(0x3d3444, edge === 0 ? 0xc99f7c : 0x7d6170, 0.25 + t * 0.7), 0.05 * t],
      0.35,
    );
  }
  return g.build();
};

/** A ball of spikes that keeps close to dry ground. */
export const thorn: Form = (far) => {
  const g = new Growth();
  const roll = dice(53);
  const count = far ? 18 : 44;
  for (let i = 0; i < count; i++) {
    const up = 1 - ((i + 0.5) / count) * 0.94;
    const flat = Math.sqrt(1 - up * up);
    const angle = i * GOLD;
    const long = (0.62 + 0.34 * roll()) * (0.72 + 0.28 * up);
    const way: Triple = [Math.cos(angle) * flat, up, Math.sin(angle) * flat];
    g.stem(
      [
        [way[0] * 0.08, way[1] * 0.08, way[2] * 0.08],
        [way[0] * long * 0.55, way[1] * long * 0.55, way[2] * long * 0.55],
        [way[0] * long, way[1] * long, way[2] * long],
      ],
      (t) => 0.034 * (1 - t) + 0.001,
      3,
      (t) => [blend(blend(0x4a2f33, 0x7f8f62, smooth(t, 0, 0.5)), 0xffd9b0, smooth(t, 0.65, 1)), 0],
    );
  }
  return g.build();
};

/** Flat scales that have grown over each other on bare rock. It lies in the plane of the ground. */
export const crust: Form = (far) => {
  const g = new Growth();
  const roll = dice(61);
  for (let i = 0; i < (far ? 5 : 13); i++) {
    const r = 0.18 + 0.4 * roll() ** 1.5;
    const away = i ? 0.3 + 0.7 * roll() : 0;
    const at: Triple = [Math.cos(i * GOLD) * away, 0.02 + 0.014 * i, Math.sin(i * GOLD) * away];
    const tone = roll();
    g.turned(
      [
        [0.03, 0],
        [0.045, r * 0.55],
        [0.085, r * 0.9],
        [0.05, r],
        [-0.05, r * 0.86],
      ],
      far ? 7 : 21,
      (t) => [
        t < 0.6
          ? blend(tone > 0.7 ? 0x67564a : 0x5d5a55, tone > 0.7 ? 0xa3856c : 0xa5a48c, t * 1.6)
          : blend(0xd8caa6, 0x3c3032, (t - 0.6) * 2.5),
        0,
      ],
      { at, lobes: 6 + (i % 4), depth: 0.16, turn: i * 1.7 },
    );
  }
  return g.build();
};

/** Runners that hang down a slope. Local +Z is downhill and local +Y is away from the rock. */
export const creeper: Form = (far) => {
  const g = new Growth();
  const roll = dice(71);
  const count = far ? 6 : 11;
  for (let i = 0; i < count; i++) {
    // They start close together and part on their way down.
    const lane = (i + 0.5) / count - 0.5;
    const start = lane * 0.34 + 0.05 * (roll() - 0.5);
    const long = (0.5 + 0.5 * roll()) * (1 - 0.7 * lane * lane);
    const [sway, bend] = [roll() * TURN, 0.03 + 0.04 * roll()];
    const steps = far ? 4 : 10;
    const spine = Array.from({ length: steps + 1 }, (_, k): Triple => {
      const t = k / steps;
      // Both ends lie on the rock, and it hardly lifts between them.
      return [
        start + lane * 0.5 * t + bend * Math.sin(t * 6 + sway),
        0.008 + 0.045 * Math.sin(Math.PI * t) * (0.6 + 0.4 * Math.sin(t * 9 + sway)),
        t * long,
      ];
    });
    g.strip(
      spine,
      [-1, 0, 0],
      (t) => (far ? 0.12 : 0.013) * (1 - 0.7 * t),
      (t) => [blend(0x3b3a33, far ? 0x8f8650 : 0x7c6a45, t), t * 0.35],
    );
    if (far) continue;
    // A whole runner turns at once, and its youngest leaves are the last to.
    const turned = roll();
    for (let k = 0; k <= steps; k++) {
      const [at, t] = [spine[k], k / steps];
      if (!at) continue;
      const own = k % 2 ? 1 : -1;
      for (const hand of k % 3 ? [own] : [own, -own]) {
        const size = 0.1 * (1 - 0.5 * t) * (0.65 + 0.6 * roll());
        const way = 0.45 + 0.75 * roll();
        const [out, on] = [hand * Math.cos(way), Math.sin(way)];
        const lift = 0.02 + 0.035 * roll();
        const warm = clamp(turned * 1.7 - 0.75 - 0.5 * t + 0.35 * roll());
        const [foot, tip] = [blend(0x4a5c36, 0x7c3a38, warm), blend(0xb4bd74, 0xe39a70, warm)];
        g.leaf(
          LEAF.map(([along, up]): Triple => [
            at[0] + out * size * along,
            at[1] + lift * up,
            at[2] + on * size * along,
          ]),
          [-on, 0.1 * hand, out],
          (s) => size * (LEAF_WIDE[Math.round(s * 5)] ?? 0),
          // Its rib and its foot are darker than its rim.
          (s, edge) => [blend(foot, tip, 0.3 + 0.45 * s + 0.3 * Math.abs(edge)), 0.3 * t],
          -0.2,
        );
      }
    }
  }
  return g.build();
};
/** How wide a creeper's leaf is at each of the places in `LEAF`. */
const LEAF_WIDE = [0.22, 0.8, 0.98, 0.78, 0.4, 0];
/** How far along a creeper's leaf goes, and how high it stands there. */
const LEAF = [
  [0.1, 0.2],
  [0.22, 0.65],
  [0.48, 1],
  [0.78, 0.95],
  [1.02, 0.6],
  [1.22, 0.1],
] as const;

/**
 * Half plates that stand out from a steep face, one above another. Local +Y is out of the rock and
 * local +Z is down it.
 */
export const brackets: Form = (far) => {
  const g = new Growth();
  const roll = dice(77);
  for (let i = 0; i < (far ? 4 : 8); i++) {
    const r = i === 0 ? 0.5 : 0.18 + 0.26 * roll();
    const [cx, cz] = [i ? (roll() - 0.5) * 1.3 : 0, i ? (roll() - 0.5) * 1.5 : 0];
    const tone = roll();
    const steps = far ? 5 : 22;
    const thick = 0.07 + 0.05 * roll();
    const droop = 0.12 + 0.12 * roll();
    // Rings run from the foot out to the rim over the top, then back underneath.
    const rings = far ? [0.1, 1, 0.1] : [0.08, 0.45, 0.78, 0.97, 1, 0.9, 0.45, 0.08];
    const turnAt = rings.indexOf(1);
    let before = -1;
    rings.forEach((share, n) => {
      const over = n <= turnAt;
      const first = [...Array(steps + 1).keys()].map((k) => {
        const a = (k / steps) * Math.PI;
        const wave = 1 + 0.07 * Math.sin(a * 5 + i) + 0.04 * Math.sin(a * 11 + i * 2);
        const out = r * share * wave;
        const ridge = over ? 0.014 * Math.sin(share * 24) : 0;
        return g.point(
          cx + Math.cos(a) * out,
          Math.sin(a) * out * 0.92 - 0.03,
          cz + droop * r * share * share - (over ? thick * (1 - share * 0.75) + ridge : 0),
          [
            over
              ? blend(
                  blend(
                    tone > 0.5 ? 0x5a3f38 : 0x4c4a4a,
                    tone > 0.5 ? 0xb5795a : 0x9f9a84,
                    share * 1.1,
                  ),
                  0xf3dfba,
                  smooth(share, 0.8, 1) * 0.9,
                )
              : blend(0x4a3a3c, 0xe9cfae, share),
            0,
            over ? 0.3 * smooth(share, 0.85, 1) : 0.8 * share,
          ],
        );
      })[0];
      if (first === undefined) return;
      if (before >= 0)
        for (let k = 0; k < steps; k++) {
          g.face(before + k, first + k, first + k + 1);
          g.face(before + k, first + k + 1, before + k + 1);
        }
      before = first;
    });
  }
  return g.build();
};

/**
 * The tall ones. Shelves of ribbed caps around one leaning trunk, widest near the top, with threads
 * hanging from every rim.
 */
function parasolForm(seed: number, caps: number, lean: number): Form {
  return (far) => {
    const g = new Growth();
    const roll = dice(seed);
    const steps = far ? 4 : 12;
    const bend = roll() * TURN;
    const trunk = (t: number): Triple => [
      Math.cos(bend) * lean * t * t + 0.02 * Math.sin(t * 7),
      t * 0.94 - 0.03,
      Math.sin(bend) * lean * t * t + 0.02 * Math.cos(t * 6),
    ];
    g.stem(
      // The last of it is inside the topmost cap, so that nobody sees where it ends.
      Array.from({ length: steps + 1 }, (_, i) => trunk((1.05 * i) / steps)),
      (t) => 0.034 * (1 - 0.6 * t) + 0.034 * (1 - t) ** 6,
      far ? 5 : 9,
      (t, around) => [
        blend(
          blend(0x3a2c34, 0x8c6f69, smooth(t, 0, 0.7)),
          0xcdb39c,
          0.42 * (0.5 + 0.5 * Math.sin(around * TURN * 3 + t * 22)),
        ),
        0.05 * t * t,
      ],
    );
    // Roots that brace it.
    if (!far)
      for (let i = 0; i < 5; i++) {
        const angle = (i / 5) * TURN + roll();
        const long = 0.1 + 0.05 * roll();
        g.stem(
          [
            [Math.cos(angle) * 0.02, 0.09, Math.sin(angle) * 0.02],
            [Math.cos(angle) * long * 0.55, 0.03, Math.sin(angle) * long * 0.55],
            [Math.cos(angle) * long, -0.03, Math.sin(angle) * long],
          ],
          (t) => 0.02 * (1 - 0.7 * t),
          5,
          (t) => [blend(0x6b5654, 0x3a2c34, t), 0],
        );
      }
    for (let i = 0; i < caps; i++) {
      const t = 1 - (i * 0.52) / Math.max(1, caps - 0.4);
      const [tx, ty, tz] = trunk(t);
      const r = (0.29 - 0.034 * i) * (0.86 + 0.26 * roll());
      const angle = bend + 2.2 + i * GOLD;
      const off = i === 0 ? 0 : r * 0.5;
      const at: Triple = [tx + Math.cos(angle) * off, ty, tz + Math.sin(angle) * off];
      const count = far ? 9 : 40;
      const rib = (around: number) => 0.5 + 0.5 * Math.cos(around * TURN * 10);
      const give = 0.05 * t;
      const tilt: readonly [number, number] = [Math.cos(angle) * 0.25, Math.sin(angle) * 0.25];
      const tone = roll();
      g.turned(
        far
          ? [
              [0.072, 0],
              [0.035, r * 0.7],
              [-0.03, r],
            ]
          : [
              [0.078, 0.004],
              [0.07, r * 0.3],
              [0.046, r * 0.62],
              [0.012, r * 0.88],
              [-0.034, r],
            ],
        count,
        (s, around) => [
          blend(
            blend(tone > 0.5 ? 0x9b4a4c : 0x7d5163, tone > 0.5 ? 0xe5946f : 0xd38f86, s * 1.2),
            0xffe7c4,
            smooth(s, 0.72, 1) * 0.9 + 0.16 * rib(around),
          ),
          give,
        ],
        { at, lobes: 5, depth: 0.05, lean: tilt },
      );
      // The gills under it. They run from the rim back to the trunk, and hold light.
      g.turned(
        far
          ? [
              [-0.03, r],
              [i ? 0.012 : -0.01, 0.01],
            ]
          : [
              [-0.034, r],
              [-0.016, r * 0.86],
              [0.008, r * 0.5],
              // The gills of the topmost run down on to the trunk. The others hang beside it.
              ...(i ? [[0.004, 0.02] as const] : [[0.002, 0.04] as const, [-0.03, 0.014] as const]),
            ],
        count,
        (s, around) => [
          blend(0xffdcae, 0x9d5a5c, s * 0.8 + 0.25 * rib(around)),
          give,
          (0.35 + 0.65 * (1 - rib(around))) * (1 - 0.5 * s),
        ],
        { at, lobes: 5, depth: 0.05, lean: tilt },
      );
      if (far) continue;
      // The trunk swells to carry each of the others where it goes through.
      if (i) {
        const bare = 0.034 * (1 - 0.6 * t);
        g.turned(
          [
            [0.02, bare * 2.6],
            [0.004, bare * 1.9],
            [-0.014, bare * 1.3],
            [-0.034, bare * 0.98],
          ],
          12,
          (s) => [blend(0x9d5a5c, 0x7d625e, s), give * 0.5],
          { at: [tx, ty, tz], lean: tilt },
        );
      }
      const threads = 13;
      for (let k = 0; k < threads; k++) {
        const a = (k / threads) * TURN + roll() * 0.3;
        const long = 0.05 + 0.13 * roll() * (1 - 0.1 * i);
        const [x, z] = [at[0] + Math.cos(a) * r * 0.97, at[2] + Math.sin(a) * r * 0.97];
        const y = at[1] - 0.034;
        g.strip(
          [
            [x, y, z],
            [x, y - long * 0.5, z],
            [x, y - long, z],
          ],
          beside(a),
          (s) => 0.0042 * (1 - 0.75 * s),
          (s) => [blend(0xd98d76, 0xffecc8, s), give + 0.16 * s, 0.15 + 0.85 * s],
        );
      }
    }
    return g.build();
  };
}
export const parasol = parasolForm(7, 5, 0.16);
export const parasolYoung = parasolForm(19, 3, 0.26);

/** One bare trunk that divides, and long fronds that hang from the ends of it. */
export const weeper: Form = (far) => {
  const g = new Growth();
  const roll = dice(83);
  const bark = (t: number, around: number) =>
    [
      blend(0x2f2a35, blend(0x7a6b72, 0xb9a693, 0.5 + 0.5 * Math.sin(around * TURN * 2)), t),
      0.03 * t,
    ] as const;
  g.stem(
    [
      [0, -0.03, 0],
      [0.03, 0.14, 0.01],
      [0.01, 0.3, 0.03],
      [0, 0.42, 0.02],
    ],
    (t) => 0.036 * (1 - 0.35 * t) + 0.03 * (1 - t) ** 5,
    far ? 5 : 8,
    bark,
  );
  const arms = far ? 4 : 6;
  for (let i = 0; i < arms; i++) {
    const angle = i * GOLD;
    const reach = 0.13 + 0.12 * roll();
    const top = 0.8 + 0.2 * roll() - 0.03 * i;
    const [x, z] = [Math.cos(angle), Math.sin(angle)];
    const spine: Triple[] = [
      [0, 0.4, 0.02],
      [x * reach * 0.35, mix(0.4, top, 0.4), z * reach * 0.35 + 0.01],
      [x * reach * 0.75, mix(0.4, top, 0.78), z * reach * 0.75],
      [x * reach, top, z * reach],
    ];
    g.stem(
      spine,
      (t) => 0.021 * (1 - 0.7 * t),
      far ? 3 : 6,
      (t, a) => {
        const [tint] = bark(0.5 + t * 0.5, a);
        return [tint, 0.05 * t];
      },
    );
    const fronds = far ? 4 : 9;
    for (let k = 0; k < fronds; k++) {
      const a = (k / fronds) * TURN + i;
      const out = 0.09 + 0.07 * roll();
      const drop = 0.26 + 0.3 * roll();
      const [fx, fz] = [Math.cos(a), Math.sin(a)];
      const [px, py, pz] = [x * reach, top, z * reach];
      const path = Array.from({ length: far ? 4 : 9 }, (_, n): Triple => {
        const t = n / (far ? 3 : 8);
        const away = out * Math.sin((Math.min(1, t * 1.5) * Math.PI) / 2);
        return [
          px + fx * away,
          py + 0.05 * Math.sin(Math.PI * Math.min(1, t * 2)) - drop * t ** 1.6,
          pz + fz * away,
        ];
      });
      g.strip(
        path,
        beside(a),
        (t) =>
          (far ? 0.05 : 0.026) *
          (0.5 + 0.9 * Math.sin(Math.PI * Math.min(1, 0.1 + t * 0.9))) *
          (far ? 1 : Math.sqrt(1 - t ** 4)),
        (t) => [
          blend(blend(0x3f5a55, 0x8fae7f, smooth(t, 0, 0.5)), 0xf0e5b0, smooth(t, 0.55, 1)),
          0.06 + 0.4 * t * t,
          smooth(t, 0.8, 1) * 0.9,
        ],
      );
    }
  }
  return g.build();
};

/** A crown of arched fronds, cut into leaflets down both sides. It grows where the sun does not. */
export const fern: Form = (far) => {
  const g = new Growth();
  const roll = dice(97);
  const fronds = far ? 6 : 11;
  for (let i = 0; i < fronds; i++) {
    const angle = i * GOLD + 0.3 * roll();
    const long = 0.75 + 0.35 * roll();
    const spine = arc(angle, 0.02, long, 0.92 - 0.035 * i, 0.95, far ? 3 : 8);
    const [ox, , oz] = beside(angle);
    const wide = 0.3 * long;
    const skin = (t: number, edge = 0) =>
      [
        blend(
          blend(0x2c3a26, 0x5f7f45, smooth(t, 0, 0.5)),
          0xb9cf7e,
          0.75 * smooth(t, 0.45, 1) + (edge === 0 ? 0.14 : 0),
        ),
        0.8 * t * t,
      ] as const;
    if (far) {
      g.strip(spine, [ox, 0, oz], (t) => wide * Math.sin(Math.PI * (0.12 + 0.86 * t)), skin);
      continue;
    }
    g.strip(
      spine,
      [ox, 0, oz],
      (t) => 0.026 * (1 - 0.7 * t),
      (t) => skin(t, 0),
    );
    const pairs = 9;
    for (let k = 1; k <= pairs; k++) {
      const t = 0.1 + (0.86 * k) / pairs;
      const at = t * (spine.length - 1);
      const n = Math.min(spine.length - 2, Math.floor(at));
      const [a, b] = [spine[n], spine[n + 1]];
      if (!a || !b) continue;
      const foot: Triple = [
        mix(a[0], b[0], at - n),
        mix(a[1], b[1], at - n),
        mix(a[2], b[2], at - n),
      ];
      const reach = wide * Math.sin(Math.PI * (0.16 + 0.8 * t)) * 0.95;
      const run: Triple = [Math.cos(angle), 0, Math.sin(angle)];
      for (const hand of [-1, 1])
        g.leaf(
          [
            foot,
            [
              foot[0] + ox * hand * reach * 0.55 + run[0] * reach * 0.18,
              foot[1] + 0.02,
              foot[2] + oz * hand * reach * 0.55 + run[2] * reach * 0.18,
            ],
            [
              foot[0] + ox * hand * reach + run[0] * reach * 0.42,
              foot[1] - 0.05,
              foot[2] + oz * hand * reach + run[2] * reach * 0.42,
            ],
          ],
          [run[0], 0, run[2]],
          (u) => 0.075 * long * (1 - u * u),
          (u, edge) => skin(t, edge * (0.4 + u)),
          0.35,
        );
    }
  }
  return g.build();
};
