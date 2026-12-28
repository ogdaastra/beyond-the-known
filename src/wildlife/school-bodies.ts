import type { BufferGeometry } from 'three';
import { bump, dye, Flesh, flowing, soft, type Ring } from './flesh';

type Triple = readonly [number, number, number];
type Skin = readonly [tint: number, glow?: number];
const { abs, cos, max, PI, sin } = Math;

const ring = (z: number, half: number, low: number, high: number, square = 2): Ring => ({
  ...{ z, half, low, high, square },
});
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const between = (a: Triple, b: Triple, t: number): Triple => [
  mix(a[0], b[0], t),
  mix(a[1], b[1], t),
  mix(a[2], b[2], t),
];

/**
 * The small ones that school. There are hundreds of each, so each is made twice: `fine` for the few
 * within a few metres of somebody, and once more for all the rest, from the same lines and with the
 * same colours, out of as few triangles as its outline needs.
 */
type Made = (fine?: boolean) => BufferGeometry;

/** A fin of one layer. `long` is how much of its full length it has at `v`, from its front to its back. */
interface Web {
  readonly root: readonly [lead: Triple, trail: Triple];
  readonly tip: readonly [lead: Triple, trail: Triple];
  readonly long: (v: number) => number;
  readonly skin: (u: number, v: number) => Skin;
  readonly rows: number;
  readonly across: number;
  /** Metres that it is bowed out sideways or up, half way along. */
  readonly bow?: Triple;
  /** For one that beats: how far behind the first it is. */
  readonly beat?: number;
  /** More than 1 and its points stand closer together at the front of it, where it is pointed. */
  readonly close?: number;
}
const web = (
  flesh: Flesh,
  { root, tip, long, skin, rows, across, bow = [0, 0, 0], beat, close = 1 }: Web,
): Flesh =>
  flesh.patch(
    rows,
    across,
    (u, w) => {
      const v = w ** close;
      const far = u * long(v);
      const at = between(between(...root, v), between(...tip, v), far);
      const out = sin(far * PI * 0.5);
      return [at[0] + bow[0] * out, at[1] + bow[1] * out, at[2] + bow[2] * out];
    },
    (u, w) => skin(u, w ** close),
    { limb: (u, w) => (beat === undefined ? [0, 0] : [u * long(w ** close), beat]) },
  );
/** The rays that hold a fin out, from 0 between them to 1 on one. */
const rays = (v: number, count: number) => (0.5 + 0.5 * cos(v * count * PI * 2)) ** 2;
/** What is left of them from further off. */
const BLUR = 0.375;
/** Full at the front of a fin, and rounded off towards its back. */
const swept = (v: number) =>
  (0.34 + 0.66 * (1 - soft(v, 0.12, 1.05))) * (1 - 0.3 * (1 - soft(v, -0.1, 0.24)) ** 2);

/** A tail in two lobes, or with a `notch` of nothing, one round one. */
const tail = (
  flesh: Flesh,
  {
    z,
    root,
    wide,
    long,
    notch,
    skin,
    rows,
    across,
  }: Pick<Web, 'skin' | 'rows' | 'across'> & {
    /** Where it begins, and half its height there. */
    readonly z: number;
    readonly root: number;
    /** Half its height at its end, and how far back that is. */
    readonly wide: number;
    readonly long: number;
    readonly notch: number;
  },
): Flesh =>
  flesh.patch(
    rows,
    across,
    (u, v) => {
      const s = sin((v - 0.5) * PI);
      // The lobes are longest just inside of their outer edge, so that they end in a curve.
      const out = 1 - notch * (1 - abs(s) ** 1.35) - 0.2 * soft(abs(s), 0.8, 1.02) ** 2;
      return [0, s * mix(root, wide, (u * out) ** 0.85), z - long * u * out];
    },
    skin,
  );

/**
 * An eye on each side: how far out from its middle each ring of it is and how far it stands up, in
 * its own size, and its colour. Its lids go on down into the head. Further off it is a spot.
 */
const eyes = (
  flesh: Flesh,
  fine: boolean,
  [x, y, z]: Triple,
  size: number,
  {
    lid,
    iris,
    glow = 0,
    up = 0.12,
  }: Record<'lid' | 'iris', number> & Partial<Record<'glow' | 'up', number>>,
): Flesh => {
  const rings: readonly (readonly [out: number, high: number, tint: number, glow?: number])[] = fine
    ? [
        [0, 1, 0x050608],
        [0.42, 0.95, 0x050608],
        [0.52, 0.9, iris, glow],
        [0.86, 0.64, dye(iris, 0x15161a, 0.3), glow],
        [0.98, 0.5, 0x15161a],
        [1.4, 0.2, lid],
        [1.8, -0.4, lid],
      ]
    : [
        [0, 0.8, 0x07080b],
        [1.2, 0.4, dye(iris, lid, 0.35), glow],
      ];
  const flat = Math.hypot(1, 0.3);
  const long = Math.hypot(flat, up);
  // The lids take the colour of the head that they go down into.
  flesh.grows(fine ? size * 0.45 : 0);
  for (const side of [-1, 1]) {
    // The way that it looks, back along the head from that, and up.
    const [ox, oy, oz] = [side / long, up / long, 0.3 / long];
    const [fx, fz] = [-0.3 / flat, side / flat];
    const [ux, uy, uz] = [-fz * oy, fz * ox - fx * oz, fx * oy];
    const at = (u: number) => rings[Math.round(u * (rings.length - 1))] ?? ([0, 0, lid] as const);
    flesh.patch(
      rings.length - 1,
      fine ? 10 : 5,
      (u, v) => {
        const [out, high] = at(u);
        const [c, d] = [cos(v * PI * 2) * out * size, -sin(v * PI * 2) * out * size];
        const e = high * size;
        return [
          side * x + ox * e + ux * d + fx * c,
          y + oy * e + uy * d,
          z + oz * e + uz * d + fz * c,
        ];
      },
      (u) => [at(u)[2], at(u)[3] ?? 0],
      { closed: true },
    );
  }
  return flesh.grows(0);
};

/** One of a shoal: 43 cm of silver, dark along the back, with three gilded fins set evenly round it. */
export const glint: Made = (fine = true) => {
  const flesh = new Flesh().loft(
    flowing(
      [
        ring(0.19, 0.004, -0.006, 0.004),
        ring(0.178, 0.013, -0.016, 0.014),
        ring(0.13, 0.027, -0.038, 0.033),
        ring(0.06, 0.032, -0.053, 0.042),
        ring(-0.02, 0.026, -0.046, 0.038),
        ring(-0.1, 0.013, -0.023, 0.022),
        ring(-0.15, 0.006, -0.011, 0.012),
        ring(-0.17, 0.004, -0.013, 0.014),
      ],
      fine ? 0.026 : 0.085,
    ),
    fine ? 12 : 6,
    (_x, y, z, around) => {
      // The foil of its sides takes the light when all of them roll over.
      const foil = soft(around, 0.62, 0.3) * soft(around, -1, -0.6);
      const side = dye(0xa9b7a4, 0xe6ecdc, foil);
      const back = dye(side, 0x0f3440, soft(around, 0.12, 0.62));
      const gill = fine ? bump(z - 0.35 * y * y * 40, 0.098, 0.011) * soft(-around, -0.6, 0) : 0;
      const jaw = fine ? bump(y, -0.004, 0.0025) * soft(z, 0.158, 0.17) : 0;
      const row = fine ? soft(sin(z * 118), 0.1, 0.8) * bump(around, 0.3, 0.2) : 0;
      const root = dye(back, 0x2b5d5f, soft(z, -0.125, -0.168));
      return [
        dye(root, 0x16292c, max(0.55 * gill, jaw, 0.7 * row * soft(z, 0.1, 0.07))),
        0.04 + 0.32 * foil * soft(z, -0.17, -0.1),
      ];
    },
  );
  eyes(flesh, fine, [0.0205, 0.006, 0.142], 0.0105, { lid: 0xa9b7a4, iris: 0xe8c463, glow: 0.1 });
  const gilt = (u: number, v: number): Skin => [
    dye(
      dye(0x2f6a6a, 0xf2b565, soft(u, 0.35, 1)),
      0x173c40,
      0.45 * (fine ? rays(v, 7) : BLUR) * (1 - u),
    ),
    0.55 * soft(u, 0.55, 1),
  ];
  for (const turn of [90, 210, 330]) {
    const a = (turn * PI) / 180;
    const at = (r: number, z: number): Triple => [cos(a) * r, sin(a) * r * 1.12, z];
    const high = turn === 90;
    web(flesh, {
      root: [at(high ? 0.036 : 0.03, 0.07), at(high ? 0.022 : 0.018, -0.07)],
      tip: [at(high ? 0.096 : 0.108, -0.062), at(high ? 0.042 : 0.05, -0.118)],
      ...{ long: swept, skin: gilt, rows: fine ? 3 : 2, across: fine ? 11 : 4 },
    });
  }
  return tail(flesh, {
    ...{ z: -0.16, root: 0.013, wide: 0.075, long: 0.085, notch: 0.58, skin: gilt },
    ...{ rows: fine ? 4 : 2, across: fine ? 14 : 6 },
  }).build();
};

/** As flat as a leaf: 30 cm long, 24 cm high without its fins, and nothing at all from in front. */
export const foldfin: Made = (fine = true) => {
  const bars = (z: number, y: number) => {
    // Three of them, that bend with its outline.
    const at = z - 0.5 * y * y;
    return max(bump(at, 0.088, 0.014), bump(at, 0.012, 0.021), bump(at, -0.062, 0.015));
  };
  const flesh = new Flesh().loft(
    flowing(
      [
        ring(0.158, 0.002, -0.006, 0.003),
        ring(0.146, 0.0055, -0.013, 0.01),
        ring(0.12, 0.0095, -0.034, 0.036),
        ring(0.075, 0.0135, -0.081, 0.088),
        ring(0.02, 0.0135, -0.104, 0.108),
        ring(-0.035, 0.01, -0.086, 0.088),
        ring(-0.075, 0.006, -0.046, 0.047),
        ring(-0.097, 0.0035, -0.021, 0.022),
        ring(-0.112, 0.0025, -0.019, 0.02),
      ],
      fine ? 0.0155 : 0.03,
    ),
    fine ? 12 : 4,
    (_x, y, z, around) => {
      const bar = bars(z, y);
      const cream = dye(0xf4eddc, 0xe7b98a, (fine ? 0.7 : 0.35) * soft(abs(around), 0.55, 1));
      const gill = fine ? bump(z - 3.2 * y * y, 0.066, 0.003) * soft(abs(y), 0.045, 0.03) : 0;
      return [
        dye(
          dye(cream, 0xb5442c, soft(bar, 0.3, 0.72)),
          0x5c2018,
          max(0.4 * gill, 0.5 * soft(bar, 0.9, 1) * abs(around)),
        ),
        0.08 + 0.2 * (1 - bar) * (1 - abs(around)),
      ];
    },
  );
  eyes(flesh, fine, [0.0085, 0.014, 0.112], 0.0085, {
    lid: 0xd9a07c,
    iris: 0xf0cf73,
    glow: 0.1,
    up: 0,
  });
  const skin = (u: number, v: number): Skin => [
    dye(
      dye(0xb5442c, 0xffdcae, soft(u + 0.35 * v, 0.45, 1.05)),
      0x7c2c1e,
      0.4 * (fine ? rays(v, 9) : BLUR) * (1 - 0.7 * u),
    ),
    0.5 * soft(u, 0.72, 1),
  ];
  for (const up of [-1, 1])
    web(flesh, {
      // The front of each runs out into a streamer, and the rest is a low sail behind that.
      root: [
        [0, 0.1 * up, 0.048],
        [0, 0.034 * up, -0.088],
      ],
      tip: [
        [0, 0.245 * up, -0.135],
        [0, 0.085 * up, -0.125],
      ],
      long: (v) => (0.4 + 0.6 * (1 - soft(v, 0.02, 0.5))) * (1 - 0.1 * (1 - soft(v, 0, 0.07)) ** 2),
      close: 1.7,
      ...{ skin, rows: fine ? 4 : 2, across: fine ? 15 : 5 },
    });
  if (fine)
    for (const side of [-1, 1])
      web(flesh, {
        root: [
          [side * 0.011, -0.012, 0.062],
          [side * 0.011, -0.03, 0.054],
        ],
        tip: [
          [side * 0.034, -0.008, 0.008],
          [side * 0.026, -0.05, 0.014],
        ],
        long: (v) => 0.55 + 0.45 * sin(v * PI) ** 0.7,
        ...{ skin: (u, v) => [dye(0xe7b98a, 0xfff0d4, rays(v, 5)), 0.1 + 0.2 * u] as const },
        ...{ rows: 3, across: 8 },
      });
  return tail(flesh, {
    ...{ z: -0.106, root: 0.019, wide: 0.066, long: 0.068, notch: 0.2 },
    skin: (u, v) => [
      dye(
        dye(0xf4eddc, 0xffdcae, u),
        0xb5442c,
        bump(u, 0.45, 0.17) + 0.25 * (fine ? rays(v, 8) : BLUR),
      ),
      0.08 + 0.4 * soft(u, 0.75, 1),
    ],
    ...{ rows: fine ? 5 : 2, across: fine ? 12 : 2 },
  }).build();
};

/** Lamps under it, in one row from its throat to its tail. */
const LAMPS = [0.062, 0.04, 0.018, -0.004, -0.026, -0.048, -0.07] as const;

/** 27 cm of dark glass with a row of lamps along the belly, for looking up at. It looks up itself. */
export const risen: Made = (fine = true) => {
  const flesh = new Flesh().loft(
    flowing(
      [
        ring(0.1, 0.005, -0.012, 0.002),
        ring(0.092, 0.014, -0.022, 0.014),
        ring(0.062, 0.022, -0.034, 0.027),
        ring(0.02, 0.0215, -0.036, 0.029),
        ring(-0.035, 0.014, -0.025, 0.021),
        ring(-0.085, 0.006, -0.011, 0.012),
        ring(-0.112, 0.003, -0.009, 0.01),
      ],
      fine ? 0.0115 : 0.043,
    ),
    fine ? 12 : 6,
    (_x, y, z, around) => {
      const lamp = fine
        ? max(...LAMPS.map((at) => bump(z, at, 0.0062))) * soft(-around, 0.42, 0.72)
        : 0.42 * soft(-around, 0.4, 0.9) * soft(z, -0.09, -0.06);
      const glass = dye(0x35507a, 0x141a2e, soft(around, -0.35, 0.55));
      const spine = fine ? bump(around, 0.1, 0.12) * (0.5 + 0.5 * sin(z * 260)) : 0;
      const jaw = fine ? bump(y + 0.35 * (0.1 - z), 0.0, 0.002) * soft(z, 0.07, 0.084) : 0;
      return [
        dye(dye(glass, 0x5b7fae, 0.4 * spine), lamp > jaw ? 0xcfeaff : 0x05070d, max(lamp, jaw)),
        0.1 + 2.4 * lamp,
      ];
    },
  );
  // They sit on top of its head and look up, at whatever the surface shows them.
  eyes(flesh, fine, [0.0145, 0.0155, 0.07], 0.0095, {
    lid: 0x26345a,
    iris: 0x8fc9e4,
    glow: 0.3,
    up: 0.75,
  });
  const clear = (u: number, v: number): Skin => [
    dye(
      dye(0x26345a, 0xb8d8f0, soft(u, 0.3, 1)),
      0x141a2e,
      0.5 * (fine ? rays(v, 6) : BLUR) * (1 - u),
    ),
    0.12 + 0.6 * soft(u, 0.6, 1),
  ];
  web(flesh, {
    root: [
      [0, 0.0265, 0.006],
      [0, 0.016, -0.058],
    ],
    tip: [
      [0, 0.066, -0.036],
      [0, 0.03, -0.078],
    ],
    ...{ long: swept, skin: clear, rows: fine ? 4 : 1, across: fine ? 8 : 3 },
  });
  if (fine)
    for (const side of [-1, 1])
      web(flesh, {
        root: [
          [side * 0.02, -0.012, 0.044],
          [side * 0.018, -0.018, 0.028],
        ],
        tip: [
          [side * 0.062, -0.03, -0.006],
          [side * 0.044, -0.034, -0.012],
        ],
        ...{
          long: (v) => 0.6 + 0.4 * sin(v * PI) ** 0.7,
          skin: clear,
          rows: 4,
          across: 6,
          beat: 0,
        },
      });
  return tail(flesh, {
    ...{ z: -0.104, root: 0.01, wide: 0.05, long: 0.07, notch: 0.45, skin: clear },
    ...{ rows: fine ? 4 : 2, across: fine ? 12 : 4 },
  }).build();
};

/** Pale, blind and as long as a forearm. It hears with the long threads round its head. */
export const hushling: Made = (fine = true) => {
  const flesh = new Flesh().loft(
    flowing(
      [
        ring(0.2, 0.008, -0.014, 0.006),
        ring(0.19, 0.021, -0.025, 0.021),
        ring(0.155, 0.035, -0.036, 0.036),
        ring(0.09, 0.037, -0.041, 0.041),
        ring(0, 0.027, -0.034, 0.033),
        ring(-0.1, 0.016, -0.022, 0.021),
        ring(-0.2, 0.007, -0.011, 0.011),
        ring(-0.285, 0.002, -0.003, 0.003),
      ],
      fine ? 0.028 : 0.095,
    ),
    fine ? 12 : 7,
    (_x, y, z, around) => {
      const line =
        bump(around, 0.02, fine ? 0.16 : 0.24) * soft(z, 0.17, 0.12) * soft(z, -0.29, -0.2);
      const blood = soft(around, 0.1, 1) * (0.75 + 0.25 * sin(z * 70));
      const gill = fine
        ? max(...[0.104, 0.092, 0.08].map((at) => bump(z - 4 * y * y, at, 0.0028))) *
          soft(abs(around + 0.15), 0.62, 0.4)
        : 0;
      const jaw = fine ? bump(y, -0.006 - 0.25 * (0.2 - z), 0.002) * soft(z, 0.158, 0.175) : 0;
      return [
        dye(dye(0xf4e9e2, 0xd3a3a8, blood), 0x9c5f6b, max(0.7 * gill, 0.85 * jaw)),
        0.12 + 0.8 * line * (fine ? 0.6 + 0.4 * sin(z * 105) : 0.7),
      ];
    },
  );
  const veil = (u: number, v: number): Skin => [
    dye(
      dye(0xe4c0be, 0xffffff, soft(u, 0.2, 1)),
      0xc99a9e,
      0.35 * (fine ? rays(v, 18) : BLUR) * (1 - u),
    ),
    0.7 * soft(u, 0.6, 1),
  ];
  // One low fin runs down its back, round the end of it and forward again underneath.
  for (const up of [-1, 1])
    web(flesh, {
      root: [
        [0, 0.031 * up, up > 0 ? 0.06 : 0.0],
        [0, 0, -0.275],
      ],
      tip: [
        [0, 0.068 * up, up > 0 ? 0.0 : -0.06],
        [0, 0.001 * up, -0.345],
      ],
      long: (v) => soft(v, -0.06, 0.4),
      ...{ skin: veil, rows: fine ? 2 : 1, across: fine ? 20 : 5 },
    });
  if (fine) flesh.grows(0.02);
  for (const [turn, long] of [
    [0.5, 0.34],
    [2.64, 0.34],
    [3.9, 0.25],
    [5.52, 0.25],
  ] as const) {
    const [c, s] = [cos(turn), sin(turn)];
    const steps = fine ? 8 : 3;
    flesh.tube(
      Array.from({ length: steps + 1 }, (_, n): Triple => {
        const t = n / steps;
        return [
          c * (0.02 + (long * 0.62 - 0.02) * t),
          s * (0.02 + (long * 0.5 - 0.02) * t) + 0.05 * s * sin(PI * t),
          0.158 + 0.02 * sin(t * PI * 0.5) - long * 0.7 * t ** 1.9,
        ];
      }),
      (t) => 0.0052 * (1 - 0.72 * t),
      fine ? 5 : 3,
      turn,
      (t) => [dye(0xe9cfca, 0xffffff, t), 0.9 * soft(t, 0.5, 1)],
    );
  }
  return flesh.build();
};
