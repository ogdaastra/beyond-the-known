import type { BufferGeometry } from 'three';
import type { CreatureHabit } from '../contracts';
import { bent, HORN, legs, limbed, thin, tread } from './deep-bodies';
import { bump, dye, Flesh, flowing, rounded, soft, type Ring } from './flesh';
import type { Look } from './herd';
import type { Frame } from './skin';

/** The ways of living on the slopes between the shelf and the deep, and in the halls under them. */
export type SlopeHabit = Extract<
  CreatureHabit,
  'walks_in_line' | 'strings_lights' | 'turns_out' | 'hangs_lit'
>;

type Triple = readonly [number, number, number];
const { abs, cos, exp, max, PI, sin, sqrt } = Math;
const TURN = PI * 2;
const ring = (z: number, half: number, low: number, high: number, square = 2): Ring => ({
  ...{ z, half, low, high, square },
});
/** The same number for every run, and another for each `n`. */
const own = (n: number) => (((sin(n * 12.9898) * 43758.5453) % 1) + 1) % 1;

// ----------------------------------------------------------------------------------- The trudge

/** Where the lamp on its tail is, metres behind its middle and over the bed. */
export const TAIL = { back: 1.02, high: 0.72 } as const;

/** Shell like an upturned boat with a keel along it, two long arms in front and a lamp behind. */
function trudge(): BufferGeometry {
  const rings = flowing(
    [
      ring(0.62, 0.05, 0.27, 0.35),
      ring(0.58, 0.19, 0.2, 0.47),
      ring(0.44, 0.33, 0.17, 0.64),
      ring(0.18, 0.43, 0.16, 0.8),
      ring(-0.12, 0.45, 0.16, 0.83),
      ring(-0.36, 0.37, 0.18, 0.7),
      ring(-0.52, 0.21, 0.23, 0.52),
      ring(-0.58, 0.06, 0.32, 0.42),
    ],
    0.046,
  );
  const flesh = new Flesh().loft(rings, 32, (x, y, z, around) => {
    // Seven years of shell, each a band with a paler edge to it.
    const year = (z + 0.62 + 0.03 * sin(x * 9)) * 6.2;
    const edge = exp(-(((((year % 1) + 1) % 1) - 0.06) ** 2) / 0.012);
    const shell = dye(0x4c5a55, 0x7d7a5e, soft(y, 0.3, 0.8));
    const keel = soft(around, 0.9, 1);
    const grown = dye(shell, 0xc9c09a, max(0.75 * edge, 0.8 * keel) * soft(around, -0.35, 0.1));
    return [dye(grown, 0xb48a70, soft(-around, 0.35, 0.9)), 0.16 * edge];
  });
  // What has settled on it on the way.
  for (let i = 0; i < 7; i++) {
    const z = 0.34 - 0.62 * own(i * 1.7);
    const a = PI * (0.22 + 0.56 * own(i * 3.1));
    const wide = 0.42 * sqrt(max(0.1, 1 - ((z + 0.03) / 0.62) ** 2));
    const size = 0.022 + 0.026 * own(i * 5.3);
    flesh.knob(
      [cos(a) * wide * 1.02, 0.48 + 0.33 * sin(a) * (1 - 0.7 * z * z), z],
      [size * 1.3, size, size * 1.3],
      ...([0x8d8468, 0xe3d8b8, 0, 12, 0.16] as const),
    );
  }
  // A small head that it carries low.
  flesh.grows(0.05);
  flesh.loft(
    flowing(
      [
        ring(0.84, 0.05, 0.17, 0.25),
        ring(0.79, 0.1, 0.13, 0.29),
        ring(0.68, 0.11, 0.14, 0.31),
        ring(0.52, 0.09, 0.2, 0.34),
      ],
      0.05,
    ),
    12,
    (_x, _y, _z, around) => [dye(0xa87c62, 0x5f4a3e, soft(around, 0, 0.8))],
    [0, HORN],
  );
  flesh.eye([0.088, 0.26, 0.75], 0.02, 0x7a5c4a, 0x1b1712, 0, { round: 12, limb: [0, HORN] });
  flesh.grows(0.04);
  // Two arms that reach for the tail in front, and meet round it.
  for (const side of [-1, 1])
    flesh.tube(
      bent([side * 0.1, 0.25, 0.7], [side * 0.26, 0.5, 0.92], [side * 0.03, 0.7, 1.02], 30),
      // Drawn thin, with a soft pad at the end.
      (t) => (0.021 * (1 - 0.5 * t) + 0.013 * bump(t, 0.94, 0.05)) * rounded(t, 0.93) + 0.0005,
      ...[10, HORN],
      (t) => [dye(0x9a705a, 0xe0c6a0, soft(t, 0.75, 1)), 0.1 * soft(t, 0.8, 1)],
      { crowd: 1.8 },
    );
  // The tail stands up behind it, with the lamp hung from the end.
  const tail = bent([0, 0.38, -0.5], [0, 0.98, -0.72], [0, TAIL.high + 0.08, -TAIL.back], 24);
  flesh.tube(
    tail,
    (t) => 0.034 * (1 - 0.62 * t),
    ...[10, HORN],
    (t) => [dye(0x6d5a4a, 0xd8b088, t), 0.25 * t ** 3],
  );
  flesh.grows(0);
  flesh.patch(
    16,
    30,
    (u, v) => {
      const a = -v * TURN;
      // Five soft lobes, gathered at the stalk like the segments of a fruit.
      const out = 0.092 * sin(PI * u) ** 0.85 * (1 + 0.07 * cos(5 * a));
      const y = TAIL.high + 0.085 - 0.19 * (0.5 - 0.5 * cos(PI * u));
      return [cos(a) * out, y, -TAIL.back + sin(a) * out];
    },
    (u, v) => {
      const seam = soft(cos(5 * v * TURN), -0.4, -1);
      return [dye(dye(0xffe0a4, 0xffc070, u), 0xb87a3c, 0.6 * seam), 1 - 0.35 * seam];
    },
    { closed: true, limb: () => [0, HORN] },
  );
  flesh.grows(0.05);
  legs(
    flesh,
    [
      { z: 0.34, hip: 0.24, foot: 0.5, back: -0.2 },
      { z: 0.02, hip: 0.3, foot: 0.58, back: 0.04 },
      { z: -0.3, hip: 0.24, foot: 0.5, back: 0.3 },
    ],
    0.27,
    limbed(0.05, 0.62, 0.4),
    (t) => [dye(0x8d6c58, 0x4a3a32, soft(t, 0.5, 1))],
  );
  return flesh.build();
}

// --------------------------------------------------------------------------------- The lampline

/** One small bell of a chain: the light in it, the cord on to the next, and four long threads. */
function link(): BufferGeometry {
  const flesh = new Flesh().patch(
    14,
    48,
    (u, v) => {
      const a = -v * TURN;
      const lip = 1 + 0.16 * cos(6 * a) * u ** 5;
      const out = (0.13 * sin(u * PI * 0.5) ** 0.75 + 0.085 * u ** 4) * lip;
      return [cos(a) * out, 0.13 - 0.25 * u ** 1.4 + 0.02 * u ** 8, sin(a) * out];
    },
    (u, v) => {
      const rib = 0.5 + 0.5 * cos(v * TURN * 6);
      return [dye(0x5d7f92, 0xe9c3d2, u * (0.35 + 0.65 * rib)), 0.05 + 0.4 * u ** 3 * rib];
    },
    { closed: true },
  );
  // The light itself hangs out of the mouth of it.
  flesh.patch(
    12,
    16,
    (u, v) => {
      const a = -v * TURN;
      const out = 0.062 * sin(PI * u) ** 0.9 * (1 + 0.12 * cos(PI * u));
      return [cos(a) * out, -0.06 - 0.17 * (0.5 - 0.5 * cos(PI * u)), sin(a) * out];
    },
    () => [0xfff1cf, 1.7],
    { closed: true },
  );
  // One cord through all of them. It sags from bell to bell, and is knotted halfway.
  flesh.tube(
    Array.from({ length: 41 }, (_, i): Triple => {
      const z = 0.46 * (1 - i / 20);
      return [0, 0.085 + 0.042 * cos((z / 0.45) * PI * 0.5) ** 2, z];
    }),
    (t) => {
      const out = abs(2 * t - 1);
      return (0.007 + 0.011 * bump(out, 0.965, 0.035)) * rounded(out, 0.95) + 0.0004;
    },
    ...[8, 0],
    (t) => [0xcfe4e6, 0.35 + 0.5 * soft(abs(2 * t - 1), 0.92, 0.97)],
  );
  for (let n = 0; n < 4; n++) {
    const a = n * 1.62 + 0.4;
    const long = [1.5, 0.95, 1.9, 1.2][n] ?? 1;
    flesh.tube(
      Array.from({ length: 11 }, (_, i): Triple => {
        const t = i / 10;
        return [cos(a) * 0.09 * (1 + t), -0.06 - long * t, sin(a) * 0.09 * (1 + t)];
      }),
      (t) => 0.0085 * (1 - 0.6 * t),
      ...[5, n + 1],
      (t) => [dye(0xf2d8e2, 0xd97a96, t), 0.18 + 0.5 * (0.5 + 0.5 * sin(t * 46)) ** 3],
    );
  }
  return flesh.build();
}

/** `live` is its time, its light, and how far its threads are let down. */
const string: Frame = {
  // It has to be seen before the black shape of a slope is.
  fogScale: 0.42,
  head: 'attribute vec3 live, move;',
  normal: 'skinLight = live.y;',
  position: /* glsl */ `
    if (limb.y > 0.5) {
      float skinFall = limb.x * live.z;
      transformed.y = -0.06 + (transformed.y + 0.06) * live.z;
      float skinLate = skinTime * 0.9 + live.x - skinFall * 2.4 + limb.y * 1.9;
      transformed.x += 0.16 * skinFall * sin(skinLate) + 0.03 * skinFall * sin(skinLate * 2.7);
      transformed.z += 0.16 * skinFall * cos(skinLate * 0.83);
    } else if (abs(position.z) < 0.2) {
      // The bell opens and shuts, each a little after the one before it.
      float skinIn = pow(0.5 + 0.5 * sin(skinTime * 1.5 + live.x), 3.0);
      transformed.xz *= 1.0 - 0.17 * skinIn * smoothstep(0.1, -0.12, position.y);
    }
  `,
};

// --------------------------------------------------------------------------------- The turncoat

/** The root of the cloak behind its body, and how long the arms in it are, in metres. */
const CLOAK = { out: 0.17, back: -0.12, long: 1.05, arms: 8 } as const;
/** How far from straight back the cloak leaves its root, and how it bends from there. */
const REST = { from: 0.42, bend: -0.24 } as const;

/** Where the point `s` metres along the cloak is at rest: how far out, and how far along the body. */
function drape(s: number): readonly [out: number, z: number, lean: number] {
  const { from, bend } = REST;
  const lean = from + bend * s;
  return [
    CLOAK.out + (cos(from) - cos(lean)) / bend,
    CLOAK.back - (sin(lean) - sin(from)) / bend,
    lean,
  ];
}

/** A round soft body with two ears, large pale eyes, and a cloak between eight arms. */
function turncoat(): BufferGeometry {
  const flesh = new Flesh().loft(
    flowing(
      [
        ring(0.5, 0.03, -0.03, 0.03),
        ring(0.46, 0.12, -0.11, 0.13),
        ring(0.32, 0.2, -0.19, 0.21),
        ring(0.12, 0.23, -0.22, 0.23),
        ring(-0.06, 0.2, -0.19, 0.2),
        ring(-0.18, 0.17, -0.165, 0.17),
        ring(-0.24, 0.06, -0.06, 0.06),
      ],
      0.05,
    ),
    24,
    (_x, _y, z, around) => {
      const dark = dye(0x5a1f2a, 0x2c1018, soft(around, -0.2, 0.9));
      return [dye(dark, 0x8a3a3c, 0.4 * soft(z, 0.1, 0.45)), 0.02];
    },
  );
  flesh.eye([0.2, 0.03, 0.02], 0.058, 0x401620, 0x9fe0ff, 0.55, { round: 20 });
  flesh.grows(0.05);
  for (const side of [-1, 1])
    flesh.blade(
      8,
      (u) => {
        const half = 0.1 * sqrt(max(0, 1 - max(0, (u - 0.5) / 0.5) ** 2)) + 0.004;
        const x = side * (0.17 + 0.24 * u);
        return [
          [x, 0.1 + 0.05 * u, 0.28 + half],
          [x, 0.1 + 0.05 * u, 0.26 - half],
          0.018 * (1 - 0.7 * u),
        ];
      },
      (u, chord) => [dye(0x4a1a24, 0xa8504a, u * chord), 0.05 * u],
      (u) => [u, side > 0 ? 101 : 100],
      12,
    );
  flesh.grows(0);
  // The cloak: longest along the arms, and hung in a bow from each to the next.
  const { arms, long } = CLOAK;
  flesh.patch(
    12,
    arms * 8,
    (u, v) => {
      const a = -v * TURN;
      const arm = 0.5 + 0.5 * cos(a * arms);
      const s = long * u * (0.66 + 0.24 * arm ** 1.6);
      const [out, z] = drape(s);
      return [cos(a) * out, sin(a) * out, z];
    },
    (u, v) => {
      const arm = 0.5 + 0.5 * cos(v * TURN * arms);
      return [
        dye(dye(0x3a1019, 0x742631, 1 - u), 0xc06a58, 0.5 * arm ** 6 + 0.4 * soft(u, 0.9, 1)),
        0.1 + 0.16 * u,
      ];
    },
    {
      closed: true,
      limb: (u, v) => {
        const arm = 0.5 + 0.5 * cos(v * TURN * arms);
        return [u * (0.66 + 0.24 * arm ** 1.6), -v * TURN];
      },
    },
  );
  for (let n = 0; n < arms; n++) {
    const a = -(n / arms) * TURN;
    const steps = 18;
    flesh.tube(
      Array.from({ length: steps + 1 }, (_, i): Triple => {
        const [out, z] = drape((long * i) / steps);
        return [cos(a) * out, sin(a) * out, z];
      }),
      (t) => 0.024 * (1 - 0.7 * t) + 0.012 * bump(t, 0.985, 0.02),
      ...[6, a],
      (t) => [dye(0x6a2430, 0xe09a80, t), 0.12 + 1.5 * bump(t, 0.98, 0.03)],
    );
    // Rows of lights down the inside of each, that nobody sees until it is turned out.
    for (let i = 0; i < 9; i++)
      for (const side of [-1, 1]) {
        const s = long * (0.16 + 0.082 * i);
        const [out, z, lean] = drape(s);
        const in_ = 0.026;
        const across = side * (0.028 + 0.01 * (i % 2));
        const [r, zz] = [out - cos(lean) * in_, z - sin(lean) * in_];
        const at: Triple = [cos(a) * r - sin(a) * across, sin(a) * r + cos(a) * across, zz];
        const size = 0.0165 - 0.0007 * i;
        flesh.bead(at, [size, size * 1.25], () => [0xbfeaff, 2.6], [s / long, a + 20], 4, 7);
      }
  }
  return flesh.build();
}

/**
 * `live` is its stroke, its light, and how far the cloak is turned out. A point of the cloak is taken
 * off the line that it was made on, and laid on the one that the cloak has now.
 */
const cloak: Frame = {
  fogScale: 0.62,
  head: /* glsl */ `
    attribute vec3 live, move;
    // How far out and along the body, and which way it goes there, for a point on a bent line.
    vec4 skinDrape(float s, float from, float bend) {
      float lean = from + bend * s;
      return vec4(${CLOAK.out.toFixed(3)} + (cos(from) - cos(lean)) / bend,
        ${CLOAK.back.toFixed(3)} - (sin(lean) - sin(from)) / bend, sin(lean), -cos(lean));
    }
  `,
  normal: /* glsl */ `
    bool skinCloth = limb.x > 0.0 && limb.y < 99.0;
    float skinTurned = smoothstep(0.0, 1.0, live.z);
    skinLight = live.y;
    vec3 skinMoved = position;
    if (skinCloth) {
      bool skinInside = limb.y > 9.0;
      float skinA = skinInside ? limb.y - 20.0 : limb.y;
      vec3 skinOut = vec3(cos(skinA), sin(skinA), 0.0), skinWide = vec3(-sin(skinA), cos(skinA), 0.0);
      float skinS = limb.x * ${CLOAK.long.toFixed(3)};
      vec4 skinWas = skinDrape(skinS, ${REST.from.toFixed(3)}, ${REST.bend.toFixed(3)});
      // The arms do not all come over together, and they breathe with its stroke.
      float skinLate = clamp(skinTurned * 1.25 - 0.12 * (1.0 + sin(skinA * 2.0 + 0.7)), 0.0, 1.0);
      float skinFrom = mix(${REST.from.toFixed(3)} + 0.2 * sin(live.x) * (0.4 + move.z), 1.75, skinLate);
      float skinBend = mix(${REST.bend.toFixed(3)} - 0.25 * sin(live.x - 1.0) - 0.3 * move.z, 1.25, skinLate);
      if (abs(skinBend) < 0.02) skinBend = 0.02;
      vec4 skinNow = skinDrape(skinS, skinFrom, skinBend);
      vec3 skinD0 = skinOut * skinWas.z + vec3(0.0, 0.0, skinWas.w), skinD1 = skinOut * skinNow.z + vec3(0.0, 0.0, skinNow.w);
      vec3 skinN0 = skinOut * -skinWas.w + vec3(0.0, 0.0, skinWas.z), skinN1 = skinOut * -skinNow.w + vec3(0.0, 0.0, skinNow.z);
      vec3 skinOff = position - skinOut * skinWas.x - vec3(0.0, 0.0, skinWas.y);
      skinMoved = skinOut * skinNow.x + vec3(0.0, 0.0, skinNow.y)
        + skinD1 * dot(skinOff, skinD0) + skinN1 * dot(skinOff, skinN0) + skinWide * dot(skinOff, skinWide);
      skinMoved += skinN1 * 0.05 * limb.x * sin(skinTime * 1.1 + skinA * 3.0 - limb.x * 4.0);
      objectNormal = normalize(skinD1 * dot(objectNormal, skinD0) + skinN1 * dot(objectNormal, skinN0) + skinWide * dot(objectNormal, skinWide));
      // The lights inside come on from the root to the tip as it turns.
      float skinOn = smoothstep(limb.x * 0.8, limb.x * 0.8 + 0.3, skinTurned);
      skinLight = skinInside ? live.y * skinOn * (0.75 + 0.25 * sin(skinTime * 5.0 - limb.x * 9.0)) : live.y * (0.3 + 0.12 * skinTurned);
    } else if (limb.x > 0.0) {
      skinMoved.y += 0.13 * limb.x * sin(live.x * 1.5 - limb.x * 1.2);
    }
  `,
  position: 'transformed = skinMoved;',
};

// --------------------------------------------------------------------------------- The hangfire

/** Seven threads out of one soft foot on the roof, with drops of light all the way down. */
function clump(fine = true): BufferGeometry {
  const flesh = new Flesh().patch(
    fine ? 12 : 4,
    fine ? 42 : 14,
    (u, v) => {
      const a = v * TURN;
      // It spreads out over the roof in soft lobes, and has a swelling where each thread leaves it.
      const spread = 1 + 0.13 * sin(3 * a + 1) + 0.07 * sin(5 * a) + 0.05 * u ** 4 * sin(11 * a);
      const out = 0.21 * sin(PI * 0.5 * u) ** 0.9 * spread;
      const lump = 0.012 * sin(PI * u) * sin(4 * a + 6 * u) * sin(9 * u);
      return [cos(a) * out, 0.055 - 0.13 * cos(PI * 0.5 * u) ** 1.3 + lump, sin(a) * out];
    },
    (u, v) => {
      const fleck = soft(sin(v * TURN * 9 + u * 7) * sin(u * 17), 0.35, 0.9);
      return [
        dye(dye(0x7a86a0, 0x39415a, u), 0x9fc4d8, 0.6 * fleck),
        0.12 * (1 - u) + 0.25 * fleck,
      ];
    },
    { closed: true },
  );
  for (let n = 0; n < 7; n++) {
    const a = own(n * 2.3) * TURN;
    const out = 0.03 + 0.13 * own(n * 4.1);
    const long = 0.65 + 1.75 * own(n * 1.9 + 0.4) ** 1.5;
    const [x, z] = [cos(a) * out, sin(a) * out];
    const phase = n * 1.7 + 0.3;
    flesh.tube(
      Array.from({ length: 9 }, (_, i): Triple => [x, -0.05 - (long * i) / 8, z]),
      () => 0.0035,
      ...[fine ? 5 : 3, phase],
      () => [0xa8c4d8, 0.12],
    );
    const drops = Math.round(long * 3.6);
    for (let i = 0; i < drops; i++) {
      const t = (i + 0.6 + 0.35 * own(n * 7 + i)) / (drops + 0.4);
      const size = 0.013 + 0.011 * own(n * 3 + i * 1.3) + 0.012 * bump(t, 1, 0.12);
      // Fuller below than above, the way a drop hangs.
      const y = -0.05 - long * t;
      flesh.bead(
        [x, y, z],
        [size, size * 1.3],
        () => [0xd6f6ff, 1.5],
        [t, phase],
        ...(fine ? [6, 9] : [3, 5]),
      );
    }
  }
  return flesh.build();
}

/** `live` is its place in the wave, and its light. */
const dangle: Frame = {
  fogScale: 0.5,
  head: 'attribute vec3 live, move;',
  normal: /* glsl */ `
    // Each drop has a glimmer of its own. The lowest go out first, and come back last.
    float skinGo = clamp(live.y * 1.6 - 0.6 * limb.x, 0.0, 1.0);
    skinLight = skinGo * (0.82 + 0.18 * sin(skinTime * 1.3 + position.y * 5.0 + limb.y * 4.0 + live.x));
  `,
  position: /* glsl */ `
    float skinDeep = position.y * position.y;
    transformed.x += 0.028 * skinDeep * sin(skinTime * 0.5 + live.x + limb.y * 0.3);
    transformed.z += 0.028 * skinDeep * cos(skinTime * 0.43 + live.x * 1.3 + limb.y * 0.4);
  `,
};

export const slopeLooks: Readonly<Record<SlopeHabit, Look>> = {
  walks_in_line: {
    name: 'slope-trudge',
    body: trudge,
    hide: {
      name: 'trudge',
      frame: {
        ...tread({ stride: 0.19, step: 0.1, raise: 0, tip: 0, dim: 0.16, lit: 1.7 }),
        fogScale: 0.7,
      },
      ...{ marks: 11, depth: 0.4, glow: 0xffd79a },
    },
  },
  strings_lights: {
    name: 'slope-lampline',
    body: link,
    material: thin,
    hide: { name: 'lampline', frame: string, marks: 20, depth: 0.12, glow: 0xffe9c2 },
  },
  turns_out: {
    name: 'slope-turncoat',
    body: turncoat,
    material: thin,
    hide: { name: 'turncoat', frame: cloak, marks: 13, depth: 0.35, glow: 0xa8e6ff },
  },
  hangs_lit: {
    name: 'slope-hangfire',
    body: () => clump(),
    far: { body: () => clump(false), from: 8 },
    hide: { name: 'hangfire', frame: dangle, marks: 20, depth: 0.1, glow: 0xb4ecff },
  },
};
