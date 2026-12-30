import type { BufferGeometry } from 'three';
import type { Forge, Lamp } from './forge';
import {
  dice,
  type Joiner,
  made,
  rounded,
  TAU,
  through,
  type Air,
  type Look,
  type Placing,
} from './joinery';

/** The paints, the light and the small things that every room and piece of furniture shares. */
type Triple = readonly [number, number, number];
type Pair = readonly [number, number];
const { abs, cos, PI, sin } = Math;

export const paints = {
  cream: { tint: 0xe4dcc6, of: made.enamel, gloss: 0.42 },
  pale: { tint: 0xefe9d8, of: made.enamel, gloss: 0.3 },
  orange: { tint: 0xe0662f, of: made.enamel, gloss: 0.62 },
  navy: { tint: 0x3d5667, of: made.cloth },
  grey: { tint: 0x98a09b, of: made.enamel, gloss: 0.5 },
  steel: { tint: 0xb4bcbd, of: made.metal, gloss: 0.62 },
  brass: { tint: 0xc79a4e, of: made.metal, gloss: 0.66 },
  rubber: { tint: 0x20272d, of: made.leather, gloss: 0.12 },
  oak: { tint: 0xb08860, of: made.wood, gloss: 0.4 },
  dark: { tint: 0x684b36, of: made.wood, gloss: 0.34 },
  iron: { tint: 0x39434b, of: made.enamel, gloss: 0.3 },
  hide: { tint: 0x9a5a34, of: made.leather, gloss: 0.4 },
  linen: { tint: 0xe6dcc6, of: made.cloth },
  sea: { tint: 0x35586c, of: made.cloth },
  rust: { tint: 0xcf6236, of: made.wool },
  sand: { tint: 0xd9b27a, of: made.wool },
  clay: { tint: 0xb8653f, of: made.enamel, gloss: 0.12 },
  leaf: { tint: 0x4f8a4a, of: made.enamel, gloss: 0.34 },
  soil: { tint: 0x3f2c1f, of: made.wool },
  teak: { tint: 0x8d5f3c, of: made.wood, gloss: 0.46 },
} as const satisfies Record<string, Look>;

/** How far the ring of light is from the middle of a ceiling. */
export const RING = 1.2;
export const roomLamps: readonly Lamp[] = [
  ...Array.from({ length: 8 }, (_, i) => ({
    at: [cos((i * PI) / 4) * RING, 2.6, sin((i * PI) / 4) * RING] as Triple,
    colour: 0xffe2bf,
    power: 0.34,
    reach: 1.9,
  })),
  // Daylight through the round windows.
  ...Array.from({ length: 4 }, (_, i) => ({
    at: [cos((i * PI) / 2) * 2.6, 1.3, sin((i * PI) / 2) * 2.6] as Triple,
    colour: 0x9fdcec,
    power: 0.34,
    reach: 0.7,
  })),
];
export const roomAir: Air = {
  over: 0x7e7a73,
  under: 0x6b5a4c,
  shut: [{ n: [0, 1, 0], d: 0 }],
};

/** The same light, for what stands in a corner with its back to -X. */
const cornerLamps = roomLamps.map(({ at: [x, y, z], ...lamp }): Lamp => ({
  ...lamp,
  at: [x + 2.5, y, z],
}));
const cornerAir: Air = {
  ...roomAir,
  shut: [
    { n: [0, 1, 0], d: 0 },
    { n: [1, 0, 0], d: -0.54 },
  ],
};
export const inCorner = (j: Joiner, ...lamps: Lamp[]): BufferGeometry =>
  j.bake([...cornerLamps, ...lamps], cornerAir);
export const onFloor = (j: Joiner, ...lamps: Lamp[]): BufferGeometry =>
  j.bake([...roomLamps, ...lamps], roomAir);
/** For what is lit elsewhere, or shines by itself: its colours as they are. */
export const unlit = (j: Joiner): BufferGeometry =>
  j.bake([], { over: 0xffffff, under: 0xffffff, near: 0.001 });

/** A flat ring of light that looks up. */
export function halo(
  g: Forge,
  tint: number,
  [from, to]: Pair,
  [x, y, z]: Triple,
  sides = 40,
): void {
  const at = (i: number, r: number): Triple => [
    x + cos((i / sides) * TAU) * r,
    y,
    z - sin((i / sides) * TAU) * r,
  ];
  for (let i = 0; i < sides; i++)
    g.quad(at(i, from), at(i, to), at(i + 1, to), at(i + 1, from), [tint]);
}

/** A handle that stands off a door on two feet, `long` from end to end along Y, towards +X. */
export function grip(
  j: Joiner,
  look: Look,
  long: number,
  out: number,
  thick: number,
  placing: Placing,
): void {
  const h = long / 2;
  const line = rounded(
    [
      [-0.02, -h],
      [out, -h, out * 0.8],
      [out, h, out * 0.8],
      [-0.02, h],
    ],
    3,
    false,
  ).map(([x, y]): Triple => [x, y, 0]);
  j.tube(look, line, thick, { ...placing, sides: 8, open: true });
}

/** A drawer pull like half a shell, open below. It faces +X. */
export function pull(j: Joiner, look: Look, wide: number, placing: Placing): void {
  j.sheet(
    look,
    (u, v) => {
      const across = u * 2 - 1;
      const round = (1 - across ** 4) ** 0.5;
      const t = v * PI * 0.62;
      return [
        0.001 + sin(t) * 0.033 * round,
        0.02 - (1 - cos(t)) * 0.022 * round,
        -across * wide * 0.5,
      ];
    },
    8,
    5,
    { ...placing, both: true, size: [wide, 0.04] },
  );
}

/** A mug that stands on something, in the frame of the piece that it belongs to. */
export interface Mug {
  readonly look: Look;
  readonly at: Triple;
}
let aside: Mug[] | null = null;
/** Makes something without its mugs, and says where they would have stood. */
export function withoutMugs<T>(make: () => T): { readonly made: T; readonly mugs: readonly Mug[] } {
  const mugs: Mug[] = (aside = []);
  try {
    return { made: make(), mugs };
  } finally {
    aside = null;
  }
}

/** A mug with something hot in it. */
export function mug(j: Joiner, look: Look, placing: Placing): void {
  if (aside) {
    aside.push({ look, at: placing.at ?? [0, 0, 0] });
    return;
  }
  j.group(placing, () => {
    j.turned(
      look,
      [
        [0.03, 0],
        [0.037, 0.006],
        [0.04, 0.03],
        [0.041, 0.088],
        [0.0375, 0.088],
        [0.036, 0.072],
      ],
      { sides: 18 },
    );
    j.turned(
      { tint: 0x3a2317, of: made.enamel, gloss: 0.8 },
      [
        [0.0365, 0.074],
        [0, 0.074],
      ],
      { sides: 18 },
    );
    j.tube(
      look,
      through(
        [
          [0.038, 0.072, 0],
          [0.062, 0.068, 0],
          [0.066, 0.042, 0],
          [0.038, 0.022, 0],
        ],
        8,
      ),
      0.0055,
      { sides: 6, open: true },
    );
  });
}

const bindings = [
  0x8a4432, 0x2f5168, 0xb98a3e, 0x4a6848, 0x5d4a63, 0xb5a98a, 0x7c3a34, 0x35656a,
] as const;
/** Books side by side along +Z, standing on y 0 with their backs to +X. How far they came is returned. */
export function books(j: Joiner, count: number, seed: number, placing: Placing): number {
  const some = dice(seed);
  let along = 0;
  j.group(placing, () => {
    for (let i = 0; i < count; i++) {
      const [thick, high, deep] = [some(0.022, 0.05), some(0.19, 0.27), some(0.15, 0.19)];
      const tint = bindings[Math.floor(some(0, bindings.length))] ?? bindings[0];
      const last = i === count - 1;
      const z = along + thick / 2 + (last ? 0.03 : 0);
      j.group({ at: [-deep / 2, 0, z], turn: [last ? 0.17 : 0, 0, 0] }, () => {
        const cover: Look = { tint, of: made.cloth };
        j.block(cover, [deep, high, thick], { at: [0, high / 2, 0], edge: 0.004, bare: '-x-y+y' });
        j.block({ tint: 0xe9dfc8 }, [deep - 0.01, 0.002, thick - 0.007], {
          at: [-0.002, high - 0.004, 0],
          edge: 0,
          bare: '-y',
        });
        for (const y of [0.16, 0.8])
          j.block(paints.brass, [0.0016, 0.006, thick - 0.007], {
            at: [deep / 2, high * y, 0],
            edge: 0,
            bare: '-x',
          });
      });
      along += thick + 0.0015;
    }
  });
  return along;
}

/**
 * One leaf that grows out along +X from its foot and bends over by its own weight. `wide` is where
 * it is widest, and `lift` how steeply it sets out.
 */
export function blade(
  j: Joiner,
  look: Look,
  {
    long,
    wide,
    lift,
    droop = 0.5,
    fold = 0.35,
    steps = 5,
    blunt = 1,
  }: {
    readonly long: number;
    readonly wide: number;
    readonly lift: number;
    readonly droop?: number;
    readonly fold?: number;
    readonly steps?: number;
    readonly blunt?: number;
  },
  placing: Placing,
): void {
  j.sheet(
    look,
    (u, v) => {
      // It leans further and further over.
      const bend = lift - droop * v * 1.4;
      const [x, y] = [long * v * cos((lift + bend) / 2), long * v * sin((lift + bend) / 2)];
      const half = (wide / 2) * sin(PI * (0.06 + 0.94 * v) ** (0.75 / blunt)) ** (0.8 / blunt);
      return [
        x - sin(bend) * abs(u) * half * fold,
        y + cos(bend) * abs(u) * half * fold,
        -u * half,
      ];
    },
    [-1, 0, 1],
    steps,
    { ...placing, both: true, size: [wide, long] },
  );
}

/** A crystal with six sides, standing on y 0. */
export function crystal(j: Joiner, look: Look, r: number, high: number, placing: Placing): void {
  const at = (i: number, y: number, out: number): Triple => [
    cos((i * PI) / 3) * r * out,
    y,
    -sin((i * PI) / 3) * r * out,
  ];
  j.facets(
    look,
    Array.from({ length: 6 }, (_, i) => [
      [at(i, 0, 0.8), at(i + 1, 0, 0.8), at(i + 1, high * 0.68, 1), at(i, high * 0.68, 1)],
      [at(i, high * 0.68, 1), at(i + 1, high * 0.68, 1), [r * 0.12, high, r * 0.05] as const],
    ]).flat(),
    placing,
  );
}

/** A picture in a frame of oak that faces +X. */
export function picture(j: Joiner, wide: number, high: number, placing: Placing): void {
  j.group(placing, () => {
    j.block(paints.dark, [0.02, high, wide], { edge: 0.005, bare: '-x' });
    j.block({ tint: 0xeee5d0 }, [0.004, high - 0.03, wide - 0.03], {
      at: [0.01, 0, 0],
      edge: 0,
      bare: '-x',
    });
    const [h, w] = [high - 0.09, wide - 0.1];
    // A low sun over hills, in five flat colours, as a printer would do it.
    const land = (tint: number, y: (z: number) => number, out: number) => {
      j.sheet(
        { tint },
        (u, v) => [0.0125 + out, -h / 2 + v * (y(u) + 0.5) * h, (0.5 - u) * w],
        12,
        1,
      );
    };
    land(0xe9b877, () => 0.5, 0);
    j.turned(
      { tint: 0xf6e3b4 },
      [
        [h * 0.16, 0],
        [0, 0],
      ],
      { sides: 20, at: [0.0127, h * 0.16, w * 0.14], turn: [0, 0, -PI / 2] },
    );
    land(0xc9764a, (u) => 0.02 + 0.09 * sin(u * 5 + 0.4), 0.0004);
    land(0x7a5560, (u) => -0.12 + 0.1 * sin(u * 4 + 2.2), 0.0008);
    land(0x2f5168, (u) => -0.27 + 0.05 * sin(u * 7), 0.0012);
  });
}

/** Points on a slanting line, for legs that are thinner at the foot. */
export const leg = (top: Triple, foot: Triple): readonly Triple[] => [foot, top];
export type { Pair, Triple };
