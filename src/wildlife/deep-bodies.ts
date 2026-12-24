import { DoubleSide, type BufferGeometry } from 'three';
import type { CreatureHabit } from '../contracts';
import { Flesh, type Ring } from './flesh';
import type { Look } from './herd';
import { hide, swim, type Frame } from './skin';

/** The ways of living that belong to the rooms under the trench. */
export type DeepHabit = Extract<
  CreatureHabit,
  | 'threads_current'
  | 'climbs_sand'
  | 'browses_roof'
  | 'lies_in_wait'
  | 'guards_heat'
  | 'skates_brine'
  | 'stands_in_ooze'
  | 'calls_round'
>;
/** All of them but the great one, whose body is laid along its way instead. */
export type SmallHabit = Exclude<DeepHabit, 'calls_round'>;

type Triple = readonly [number, number, number];
const { abs, cos, max, min, PI, sin, sqrt } = Math;
const TURN = PI * 2;
const ring = (z: number, half: number, low: number, high: number, square = 2): Ring => ({
  ...{ z, half, low, high, square },
});
/** A curve through three points, for a limb with a bend in it. */
const bent = (a: Triple, knee: Triple, b: Triple, steps: number): Triple[] =>
  Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps;
    const at = (k: 0 | 1 | 2) =>
      (1 - t) * (1 - t) * a[k] + 2 * t * (1 - t) * knee[k] + t * t * b[k];
    return [at(0), at(1), at(2)];
  });

/**
 * A straight limb rolled up: how far out and how far up the point `s` metres along it comes to, when
 * it leaves its root at an angle and bends by so many radians a metre from there.
 */
const curl = /* glsl */ `
  vec2 skinCurl(float s, float from, float bend) {
    float skinEnd = from + bend * s;
    return vec2(sin(skinEnd) - sin(from), cos(from) - cos(skinEnd)) / bend;
  }
`;

// ------------------------------------------------------------------------------------ The skein

/** One of a string of them: a metre and a half of ribbon on edge, lit along both of its hems. */
function skein(): BufferGeometry {
  const rings = Array.from({ length: 22 }, (_, i): Ring => {
    const t = i / 21;
    const tall = 0.1 * min(1, t * 9 + 0.25) * (1 - t) ** 0.35 + 0.004;
    return ring(0.7 - 1.5 * t, 0.026 * (1 - 0.8 * t) * min(1, t * 8 + 0.3), -tall, tall * 1.1, 1.7);
  });
  const flesh = new Flesh().loft(rings, 12, (_x, _y, z, around) => {
    if (z > 0.62) return [0xe9efe4, 0.3];
    const hem = abs(around) > 0.8;
    const bar = sin(z * 21) > 0.35;
    if (hem) return [0xf4fbff, 0.95];
    return [bar ? 0x9fb9cc : 0xd5e3e8, bar ? 0.06 : 0.2];
  });
  for (const side of [-1, 1])
    flesh.knob([side * 0.02, 0.012, 0.632], [0.014, 0.022, 0.022], 0x05080c, 0x223040, 0, 7);
  return flesh.build();
}

// ------------------------------------------------------------- Those that walk under their shells

/** In `limb.y`: hinged at the front, and not a leg. */
const HINGED = 20;

interface Gait {
  /** Metres that a foot swings, and how high it is lifted. */
  readonly stride: number;
  readonly step: number;
  /** How far the back edge of whatever is hinged comes up, and how far forward it goes. */
  readonly raise: number;
  readonly tip: number;
  /** Light of the skin while that is down, and what is added when it is up. */
  readonly dim: number;
  readonly lit: number;
}

/** `live` is its beat, how much of a stride it makes, and how far its plates are up. */
const tread = ({ stride, step, raise, tip, dim, lit }: Gait): Frame => ({
  head: 'attribute vec3 live;',
  normal: /* glsl */ `
    skinLight = ${dim.toFixed(2)} + ${lit.toFixed(2)} * live.z * (0.8 + 0.2 * sin(skinTime * 7.0 + position.z * 3.0));
  `,
  position: /* glsl */ `
    if (limb.y > ${(HINGED - 0.5).toFixed(1)}) {
      float skinUp = live.z * (0.93 + 0.07 * sin(skinTime * 17.0 + limb.y * 2.0));
      transformed.y += limb.x * ${raise.toFixed(3)} * skinUp;
      transformed.z += limb.x * limb.x * ${tip.toFixed(3)} * skinUp;
    } else if (limb.x > 0.0) {
      // Three feet stand while the other three go.
      float skinStep = live.x + limb.y * 3.14159;
      transformed.z += limb.x * live.y * ${stride.toFixed(3)} * sin(skinStep);
      transformed.y += limb.x * live.y * ${step.toFixed(3)} * max(0.0, cos(skinStep));
    } else {
      transformed.y += ${(0.12 * step).toFixed(3)} * live.y * sin(live.x * 2.0);
    }
  `,
});

/** Six legs, bent out from under the edge of a shell. */
function legs(
  flesh: Flesh,
  spots: readonly { readonly z: number; readonly hip: number; readonly foot: number }[],
  high: number,
  thick: number,
  skin: (t: number) => readonly [tint: number, glow?: number],
): void {
  spots.forEach(({ z, hip, foot }, n) => {
    for (const side of [-1, 1])
      flesh.tube(
        bent(
          [side * hip, high, z],
          [side * (foot + 0.1 * foot), high * 1.25, z + 0.06 * foot],
          [side * foot, 0, z + 0.12 * foot],
          8,
        ),
        (t) => thick * (1 - 0.62 * t) + (t > 0.93 ? thick * 0.3 : 0),
        7,
        (n + (side > 0 ? 1 : 0)) % 2,
        skin,
      );
  });
}

/** Walks up sand: a low ridged shield as wide as it is long, with a rake across the front of it. */
function comber(): BufferGeometry {
  const flesh = new Flesh().loft(
    [
      ring(0.4, 0.2, 0.05, 0.1, 2.6),
      ring(0.36, 0.32, 0.03, 0.15, 2.8),
      ring(0.24, 0.41, 0.02, 0.22, 2.6),
      ring(0.05, 0.44, 0.02, 0.27, 2.4),
      ring(-0.16, 0.39, 0.02, 0.25, 2.3),
      ring(-0.33, 0.27, 0.03, 0.18, 2.2),
      ring(-0.44, 0.12, 0.05, 0.11),
    ],
    20,
    (x, _y, z, around) => {
      if (around < -0.2) return [0xb7a58c];
      // Ridges along its back, polished by the sand, and dark in the grooves.
      const ridge = cos(x * 44);
      return ridge > 0.2
        ? [0xe2d8c2, sin(z * 26 + x * 8) > 0.86 ? 0.5 : 0]
        : [ridge < -0.6 ? 0x6a6660 : 0xa79e90];
    },
  );
  for (let i = 0; i < 9; i++) {
    const x = (i - 4) * 0.078;
    const long = 0.27 - 0.05 * abs(i - 4) * 0.5;
    flesh.fin({
      root: [
        [x - 0.022, 0.12, 0.35],
        [x + 0.022, 0.12, 0.35],
      ],
      tip: [
        [x * 1.25 - 0.008, -0.03, 0.37 + long],
        [x * 1.25 + 0.008, -0.03, 0.37 + long],
      ],
      ...{ thick: 0.028, steps: 4, bow: 0.06, tint: 0x6f665c, edge: 0xf0e4c8, glow: 0.35 },
      beat: HINGED + i,
    });
  }
  legs(
    flesh,
    [
      { z: 0.2, hip: 0.32, foot: 0.62 },
      { z: -0.02, hip: 0.36, foot: 0.68 },
      { z: -0.24, hip: 0.28, foot: 0.58 },
    ],
    ...[0.12, 0.036],
    (t) => [t > 0.7 ? 0x4a4744 : 0x9a8f80],
  );
  for (const side of [-1, 1])
    flesh.knob([side * 0.15, 0.17, 0.33], [0.026, 0.03, 0.026], 0x0b0d10, 0x3f4a52, 0, 7);
  return flesh.build();
}

/** Lies on warm ground: four and a half metres of plate, over a body with the heat still in it. */
function cinder(): BufferGeometry {
  const rings: Ring[] = [
    ring(1.55, 0.3, 0.42, 0.66, 2.4),
    ring(1.3, 0.62, 0.3, 0.9, 2.5),
    ring(0.9, 0.86, 0.24, 1.1, 2.4),
    ring(0.4, 0.98, 0.22, 1.24, 2.3),
    ring(-0.15, 0.94, 0.24, 1.2, 2.3),
    ring(-0.65, 0.76, 0.28, 1.04, 2.2),
    ring(-1.1, 0.5, 0.34, 0.84),
    ring(-1.5, 0.29, 0.38, 0.68),
    ring(-2.0, 0.17, 0.38, 0.58),
    ring(-2.45, 0.11, 0.36, 0.5),
  ];
  const flesh = new Flesh().loft(rings, 22, (x, _y, z, around) => {
    if (around < -0.45) return [0x5b463c];
    // Seen only between the plates, and then it is the brightest thing about it.
    const seam = sin(z * 11.5) + 0.5 * sin(x * 9 + z * 4);
    return seam > 0.1 ? [0xff9a4a, 1.5] : [0x7a2f1c, 0.45];
  });
  const back = (z: number): readonly [half: number, high: number] => {
    for (let i = 1; i < rings.length; i++) {
      const [a, b] = [rings[i - 1], rings[i]];
      if (!a || !b || z < b.z) continue;
      const t = min(1, max(0, (a.z - z) / (a.z - b.z)));
      return [a.half + (b.half - a.half) * t, a.high + (b.high - a.high) * t];
    }
    return [0.11, 0.5];
  };
  // Eleven plates over each other like tiles. The front edge of each is what it turns on.
  for (let i = 0; i < 11; i++) {
    const front = 1.42 - i * 0.34;
    const long = 0.52 - 0.012 * i;
    flesh.patch(
      5,
      14,
      (u, v) => {
        const z = front - long * u;
        const [half, high] = back(z);
        const turn = PI * (0.5 + 1.02 * (0.5 - v));
        const ridge = 0.05 * max(0, cos((v - 0.5) * TURN * 2.5)) ** 4 * (0.4 + u);
        const out = 1.05 + 0.03 * u + ridge;
        const scallop = 0.06 * abs(sin((v - 0.5) * PI * 5)) * u;
        return [
          cos(turn) * half * out * 1.03,
          0.3 + sin(turn) ** 1 * (high - 0.3) * out + 0.035 * u,
          z + scallop,
        ];
      },
      (u, v) => {
        const edge = u > 0.85 || abs(v - 0.5) > 0.46;
        const crust = sin(v * 31 + i * 5) + sin(u * 9 + i * 2.3 + v * 12);
        if (edge) return [0x9c8d7e, 0.12];
        return [crust > 0.7 ? 0x5e5a55 : crust < -0.9 ? 0x25211f : 0x39342f];
      },
      { limb: (u) => [u, HINGED + i] },
    );
  }
  // The head: a wedge that it carries low, with a horn over each eye.
  flesh.loft(
    [
      ring(2.12, 0.14, 0.24, 0.34, 3),
      ring(2.04, 0.3, 0.2, 0.46, 3),
      ring(1.82, 0.4, 0.2, 0.64, 2.6),
      ring(1.5, 0.42, 0.26, 0.82, 2.3),
      ring(1.2, 0.34, 0.36, 0.86),
    ],
    16,
    (_x, y, z, around) => {
      if (around < -0.4) return [0x6d574a];
      if (z > 2) return [0x8d7c6c];
      return [y > 0.6 ? 0x2f2a27 : 0x4c433c];
    },
  );
  for (const side of [-1, 1]) {
    flesh.tube(
      bent([side * 0.26, 0.66, 1.62], [side * 0.5, 0.94, 1.8], [side * 0.46, 1.0, 2.22], 7),
      (t) => 0.085 * (1 - t) ** 0.8 + 0.006,
      ...[8, 0],
      (t) => [t > 0.6 ? 0xd8c4a4 : 0x5a4c40],
    );
    flesh.knob([side * 0.33, 0.52, 1.82], [0.05, 0.055, 0.06], 0x120a08, 0xffb060, 0.7, 8);
  }
  // A club on the end of its tail.
  for (const [x, y, z, size] of [
    [0, 0.46, -2.62, 0.25],
    [0.17, 0.42, -2.52, 0.16],
    [-0.17, 0.42, -2.52, 0.16],
    [0, 0.5, -2.86, 0.17],
  ] as const)
    flesh.knob([x, y, z], [size, size * 0.8, size * 1.1], 0x352f2b, 0x8c7d6e, 0, 9);
  legs(
    flesh,
    [
      { z: 0.95, hip: 0.6, foot: 1.16 },
      { z: 0.1, hip: 0.72, foot: 1.3 },
      { z: -0.75, hip: 0.5, foot: 1.08 },
    ],
    ...[0.5, 0.17],
    (t) => [t > 0.8 ? 0x1f1b19 : t > 0.4 ? 0x5d5249 : 0x463d37],
  );
  return flesh.build();
}

// -------------------------------------------------------------------------------- The hangback

/** In `limb.y`: the trunk, and then the fringe that hangs under it. */
const TRUNK = 8;
const FRINGE = 10;
const LIP = 1.42;

/** `live` is its stroke, its light, and how far its trunk is up. */
const graze: Frame = {
  fogScale: 0.7,
  head: `attribute vec3 live;\n${curl}`,
  normal: 'skinLight = live.y;',
  position: /* glsl */ `
    if (limb.y > ${(FRINGE - 0.5).toFixed(1)}) {
      transformed.x += limb.x * 0.16 * sin(live.x * 0.7 + limb.y * 2.4);
      transformed.z += limb.x * (0.14 * cos(live.x * 0.6 + limb.y) - 0.1);
    } else if (limb.y > ${(TRUNK - 0.5).toFixed(1)}) {
      float skinS = position.z - ${LIP.toFixed(2)};
      float skinBend = 0.12 + 1.05 * live.z + 0.1 * sin(live.x * 0.8);
      vec2 skinWay = skinCurl(skinS, 0.1 + 0.25 * live.z, skinBend);
      float skinTilt = 0.1 + 0.25 * live.z + skinBend * skinS;
      float skinOff = position.y - 0.12;
      transformed.z = ${LIP.toFixed(2)} + skinWay.x - skinOff * sin(skinTilt);
      transformed.y = 0.12 + skinWay.y + skinOff * cos(skinTilt);
      // The end of it opens and closes on whatever it has found.
      transformed.x *= 1.0 + 0.4 * live.z * smoothstep(0.85, 1.0, limb.x) * sin(live.x * 3.0);
    } else if (limb.x > 0.0) {
      transformed.y += limb.x * limb.x * 0.42 * sin(live.x - limb.y * 1.4);
      transformed.z -= limb.x * 0.2 * cos(live.x - limb.y * 1.4);
    } else {
      transformed.y += 0.2 * smoothstep(-0.7, -2.0, position.z) * sin(live.x - 1.1);
    }
  `,
};

/** Eats a forest from below: a barrel of an animal, 3.4 m long, with a trunk that reaches up. */
function hangback(): BufferGeometry {
  const flesh = new Flesh().loft(
    [
      ring(1.52, 0.13, 0.0, 0.24),
      ring(1.4, 0.27, -0.12, 0.36),
      ring(1.1, 0.45, -0.32, 0.52),
      ring(0.65, 0.66, -0.56, 0.62),
      ring(0.1, 0.77, -0.68, 0.64),
      ring(-0.45, 0.7, -0.6, 0.58),
      ring(-0.95, 0.5, -0.4, 0.44),
      ring(-1.4, 0.29, -0.2, 0.29),
      ring(-1.75, 0.16, -0.09, 0.17),
      ring(-1.95, 0.08, -0.03, 0.08),
    ],
    24,
    (x, _y, z, around) => {
      if (around < -0.55) return [0xc9d3b4, 0.05];
      // Rows of lights along its sides, closer together towards the head.
      const row = abs(around - 0.08) < 0.12 || abs(around + 0.3) < 0.1;
      if (row && sin((z + 2.4) ** 2 * 5.4) > 0.45) return [0xe6ffd8, 1.2];
      const blotch = sin(z * 5.1 + x * 3) + sin(z * 2.3 - x * 7) + sin(around * 6);
      return [blotch > 0.9 ? 0x3d5a4c : blotch < -0.8 ? 0x7d6c94 : 0x587263, 0.02];
    },
  );
  flesh.tube(
    Array.from({ length: 13 }, (_, i): Triple => [0, 0.12, LIP + (1.5 * i) / 12]),
    (t) => 0.15 * (1 - 0.62 * t) + 0.05 * max(0, (t - 0.86) / 0.14),
    ...[12, TRUNK],
    (t) => [t > 0.9 ? 0xf0c8d8 : sin(t * 40) > 0 ? 0x587263 : 0x486052, t > 0.9 ? 0.6 : 0.03],
  );
  // Two pairs of broad paddles, and a level tail.
  for (const [n, z, wide, long] of [
    [0, 0.72, 0.62, 1.05],
    [1, -0.55, 0.44, 0.8],
  ] as const)
    flesh.pair({
      root: [
        [0.5, -0.16, z + wide * 0.5],
        [0.5, -0.16, z - wide * 0.5],
      ],
      tip: [
        [0.5 + long, -0.3, z - wide * 0.55],
        [0.4 + long, -0.3, z - wide * 1.15],
      ],
      ...{ thick: 0.15, steps: 6, bow: 0.1, tint: 0x4d6a5a, edge: 0xb9e0b4, glow: 0.4, beat: n },
    });
  flesh.pair({
    root: [
      [0.03, 0.03, -1.7],
      [0.03, 0.03, -1.96],
    ],
    tip: [
      [0.72, 0.03, -2.05],
      [0.5, 0.03, -2.3],
    ],
    ...{ thick: 0.07, steps: 4, tint: 0x4d6a5a, edge: 0xb9e0b4 },
  });
  // What falls past its mouth is caught in this.
  for (let i = 0; i < 11; i++) {
    const side = i % 2 ? 1 : -1;
    const z = 0.95 - i * 0.13;
    const x = side * (0.1 + 0.16 * sin(i * 2.2) ** 2);
    const deep = 0.55 + 0.4 * sin(i * 1.7) ** 2;
    flesh.tube(
      Array.from({ length: 6 }, (_, n): Triple => [x, -0.48 - (deep * n) / 5, z]),
      (t) => 0.026 * (1 - 0.6 * t),
      ...[5, FRINGE + i],
      (t) => [0xa7b592, t > 0.75 ? 0.5 : 0.04],
    );
  }
  for (const side of [-1, 1])
    flesh
      .knob([side * 0.31, 0.16, 1.24], [0.07, 0.085, 0.08], 0x0a0d0c, 0x26332d, 0, 9)
      .knob([side * 0.17, 0.4, 1.12], [0.1, 0.07, 0.12], 0x486052, 0x8fa58c, 0, 8);
  return flesh.build();
}

// -------------------------------------------------------------------------------- The latelight

export const FINGERS = 9;
/** Where a finger is rooted, how long it is, and how high the lamp stands. */
const ROOT = 0.92;
const FINGER = 2.5;
export const LAMP = 2.75;
const STALK = 30;

/**
 * `live` is its sway, the light of its lamp, and what its fingers are doing: 0 is flat on the bed, 1
 * is up all round, and 2 is shut.
 */
const snare: Frame = {
  fogScale: 0.55,
  head: `attribute vec3 live;\nvarying float skinAnger;\n${curl}`,
  normal: /* glsl */ `
    float skinUp = clamp(live.z, 0.0, 1.0), skinShut = clamp(live.z - 1.0, 0.0, 1.0);
    skinAnger = max(smoothstep(0.12, 0.5, skinUp), skinShut);
    skinLight = limb.y > ${(STALK - 0.5).toFixed(1)} ? live.y : skinUp * (0.7 + 0.3 * sin(skinTime * 23.0 + limb.y * 2.1));
    // One finger, as if it lay straight out along x. Its own turn is put back at the end.
    float skinArm = step(9.5, limb.y) * (1.0 - step(${(STALK - 0.5).toFixed(1)}, limb.y));
    float skinWhich = (limb.y - 10.0) * ${(TURN / FINGERS).toFixed(5)};
    vec2 skinDir = vec2(cos(skinWhich), sin(skinWhich));
    float skinFrom = mix(mix(0.04, 0.62, skinUp), 1.0, skinShut);
    float skinBend = mix(mix(-0.035, 0.36, skinUp), 0.95, skinShut);
    float skinS = dot(position.xz, skinDir) - ${ROOT.toFixed(2)};
    float skinTilt = skinFrom + skinBend * skinS;
    if (skinArm > 0.5) {
      float skinOut = dot(objectNormal.xz, skinDir), skinHigh = objectNormal.y;
      vec2 skinTurned = vec2(skinOut * cos(skinTilt) - skinHigh * sin(skinTilt), skinOut * sin(skinTilt) + skinHigh * cos(skinTilt));
      objectNormal.xz += skinDir * (skinTurned.x - skinOut);
      objectNormal.y = skinTurned.y;
    }
  `,
  position: /* glsl */ `
    if (skinArm > 0.5) {
      float skinOff = position.y - 0.12;
      vec2 skinAcross = position.xz - skinDir * (skinS + ${ROOT.toFixed(2)});
      vec2 skinWay = skinCurl(skinS, skinFrom, skinBend);
      float skinShake = 0.05 * limb.x * skinUp * (1.0 - skinShut) * sin(skinTime * 31.0 + limb.y * 1.7);
      transformed.xz = skinAcross + skinDir * (${ROOT.toFixed(2)} + skinWay.x - skinOff * sin(skinTilt) + skinShake);
      transformed.y = 0.12 + skinWay.y + skinOff * cos(skinTilt);
    } else if (limb.y > ${(STALK - 0.5).toFixed(1)}) {
      // The stalk leans about in a current that nothing else feels, and is drawn in before it shuts.
      transformed.y *= 1.0 - 0.62 * skinShut;
      float skinSway = limb.x * limb.x * (1.0 - 0.8 * skinShut);
      transformed.x += skinSway * 0.34 * sin(live.x);
      transformed.z += skinSway * 0.3 * cos(live.x * 0.73 + 1.0);
    }
  `,
  shared: 'varying float skinAnger;',
  shine: /* glsl */ `
    gl_FragColor.rgb += mix(skinGlow, vec3(1.0, 0.13, 0.05), skinAnger) * skinGlowing;
    skinShine = 0.0;
  `,
};

/** Lies buried to its lips, with its fingers spread out flat round it, and holds up a light. */
function latelight(): BufferGeometry {
  const flesh = new Flesh().turned(
    [
      [0.02, 0.02],
      [0.03, 0.34],
      [0.16, 0.56],
      [0.34, 0.74],
      [0.4, 0.86],
      [0.34, 1.0],
      [0.18, 1.18],
      [-0.02, 1.36],
      [-0.4, 1.5],
    ],
    36,
    (x, y, z) => {
      const out = sqrt(x * x + z * z);
      if (out < 0.6) return [0x3a0f1c, 0.5];
      if (y > 0.3) return [0x8a5a6a, 0.12];
      return [sin(x * 9 + z * 7) + sin(z * 13) > 0.6 ? 0x5d6a52 : 0x3c463c];
    },
    { lobes: FINGERS, depth: 0.05 },
  );
  for (let i = 0; i < FINGERS; i++) {
    const a = (i / FINGERS) * TURN;
    const [c, s] = [cos(a), sin(a)];
    flesh.tube(
      Array.from({ length: 17 }, (_, n): Triple => {
        const r = ROOT + (FINGER * n) / 16;
        return [c * r, 0.12, s * r];
      }),
      (t) => 0.14 * (1 - t) ** 0.7 + 0.014 + (sin(t * 34) > 0.7 ? 0.016 : 0),
      ...[9, 10 + i],
      (t) => {
        // From above it could be weed. The other side of it is another matter.
        const joint = sin(t * 34) > 0.7;
        return [joint ? 0x7d8a5e : t > 0.8 ? 0xb06a78 : 0x4c5a44, joint ? 0.9 : 0.1];
      },
    );
  }
  flesh.tube(
    Array.from({ length: 13 }, (_, n): Triple => [0, 0.1 + ((LAMP - 0.3) * n) / 12, 0]),
    (t) => 0.05 * (1 - 0.7 * t) + 0.012,
    ...[7, STALK],
    (t) => [0x5a6a58, 0.12 * t],
  );
  // The lamp, and a few small ones that hang under it.
  flesh.turned(
    Array.from({ length: 11 }, (_, i): [number, number] => {
      const t = i / 10;
      return [LAMP + 0.24 - 0.56 * t, 0.22 * sin(PI * min(1, t * 1.03)) ** 0.75 + 0.006];
    }),
    16,
    (_x, y) => [0xeafff0, y > LAMP - 0.2 ? 1.5 : 0.8],
    { lobes: 5, depth: 0.08, limb: [1, STALK] },
  );
  return flesh.build();
}

// -------------------------------------------------------------------------------- The saltskate

/** `live` is its beat, its light, and how far its legs are pushed out behind a stroke. */
const skate: Frame = {
  fogScale: 0.6,
  head: 'attribute vec3 live;',
  normal: 'skinLight = live.y;',
  position: /* glsl */ `
    if (limb.x > 0.0) {
      transformed.xz *= 1.0 + 0.22 * live.z * limb.x;
      transformed.z -= 0.12 * live.z * limb.x;
    }
    transformed.y -= (1.0 - limb.x) * (0.07 * live.z + 0.012 * sin(live.x + limb.y));
  `,
};

/** Stands on six wide feet on the skin of the brine. Not quite a metre across. */
function saltskate(): BufferGeometry {
  const flesh = new Flesh().loft(
    [
      ring(0.24, 0.012, 0.2, 0.222),
      ring(0.18, 0.045, 0.175, 0.25),
      ring(0.07, 0.07, 0.16, 0.268),
      ring(-0.06, 0.062, 0.165, 0.262),
      ring(-0.18, 0.034, 0.18, 0.245),
      ring(-0.32, 0.007, 0.205, 0.222),
    ],
    12,
    (_x, _y, z, around) => {
      if (around < -0.3) return [0xf6e8d0, 0.35];
      return [sin(z * 60) > 0.2 ? 0xc65a34 : 0xf0b088, sin(z * 60) > 0.85 ? 0.8 : 0.08];
    },
  );
  for (let i = 0; i < 6; i++) {
    const a = 0.5 + (i % 3) * 1.07;
    const side = i < 3 ? 1 : -1;
    const [c, s] = [sin(a) * side, cos(a)];
    flesh.tube(
      [
        ...bent(
          [c * 0.04, 0.21, s * 0.07],
          [c * 0.3, 0.4, s * 0.3],
          [c * 0.47, 0.012, s * 0.47],
          9,
        ),
        [c * 0.5, 0.006, s * 0.5],
        [c * 0.56, 0.006, s * 0.56],
      ],
      (t) => (t > 0.88 ? 0.034 : 0.013 * (1 - 0.5 * t)),
      ...[6, i],
      (t) => [t > 0.88 ? 0xfff2dc : 0x8a4630, t > 0.88 ? 0.7 : 0],
    );
  }
  for (const side of [-1, 1])
    flesh.knob([side * 0.036, 0.222, 0.17], [0.018, 0.02, 0.018], 0x0b0604, 0x40201a, 0, 7);
  return flesh.build();
}

// --------------------------------------------------------------------------------- The listener

/** How high its neck is, and in `limb.y` what turns on that. */
export const NECK = 2.35;
const HEAD = 6;

/**
 * `live` is its sway, its light and how deep it bows. `mien` is how far it is folded down, and how
 * far up it is looking.
 */
const heed: Frame = {
  fogScale: 0.7,
  head: 'attribute vec3 live, mien;',
  normal: /* glsl */ `
    skinLight = live.y;
    float skinHeld = step(${(HEAD - 0.5).toFixed(1)}, limb.y);
    float skinNod = skinHeld * (mien.y - 0.75 * live.z);
    float skinC = cos(skinNod), skinN = sin(skinNod);
    objectNormal.yz = vec2(objectNormal.y * skinC + objectNormal.z * skinN, objectNormal.z * skinC - objectNormal.y * skinN);
  `,
  position: /* glsl */ `
    float skinLow = 1.0 - 0.66 * mien.x - 0.12 * live.z;
    if (skinHeld > 0.5) {
      vec2 skinArm = position.yz - vec2(${NECK.toFixed(2)}, 0.0);
      transformed.yz = vec2(${NECK.toFixed(2)} * skinLow + skinArm.x * skinC + skinArm.y * skinN, skinArm.y * skinC - skinArm.x * skinN);
    } else {
      // The feet stay where they stand. The knees go out as it comes down.
      float skinKnee = sin(3.14159 * limb.x);
      transformed.y *= skinLow;
      transformed.xz *= 1.0 + (1.0 - skinLow) * (0.5 + 2.2 * skinKnee) * step(0.001, limb.x);
    }
    float skinSway = 0.03 * transformed.y;
    transformed.x += skinSway * sin(live.x);
    transformed.z += skinSway * cos(live.x * 0.8);
  `,
};

/** Three thin legs, taller than a person, and on top of them one wide dish that it hears with. */
function listener(): BufferGeometry {
  const flesh = new Flesh();
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TURN + PI;
    const [c, s] = [sin(a), cos(a)];
    flesh.tube(
      [
        ...bent(
          [c * 0.06, NECK, s * 0.06],
          [c * 0.62, NECK * 0.78, s * 0.62],
          [c * 0.52, 0, s * 0.52],
          14,
        ),
        [c * 0.53, -0.35, s * 0.53],
      ],
      (t) => 0.034 * (1 - 0.55 * t) + (abs(t - 0.42) < 0.05 ? 0.012 : 0),
      ...[7, i],
      (t) => [t > 0.86 ? 0x8a8f94 : 0xe6e8e4, abs(t - 0.42) < 0.05 ? 0.7 : 0.03],
    );
  }
  const limb = [0, HEAD] as const;
  flesh.loft(
    [
      ring(0.12, 0.05, NECK - 0.05, NECK + 0.05),
      ring(0.02, 0.12, NECK - 0.12, NECK + 0.12),
      ring(-0.14, 0.13, NECK - 0.13, NECK + 0.13),
      ring(-0.36, 0.08, NECK - 0.08, NECK + 0.07),
      ring(-0.62, 0.02, NECK - 0.03, NECK + 0.02),
      ring(-0.86, 0.004, NECK - 0.03, NECK - 0.02),
    ],
    12,
    (_x, _y, z) => [z < -0.3 ? 0xb9c0c2 : 0xeceee8, 0.06],
    limb,
  );
  // The dish: ribbed like a shell, and thin enough for its own light to come through.
  const RIBS = 13;
  flesh.patch(
    7,
    52,
    (u, v) => {
      const a = v * TURN;
      const lobe = 1 + 0.07 * u * cos(RIBS * a);
      const r = (0.05 + 0.5 * u) * lobe;
      return [cos(a) * r * 1.12, NECK + sin(a) * r * 0.94, 0.1 + 0.27 * u ** 1.7];
    },
    (u, v) => {
      const rib = cos(RIBS * v * TURN) > 0.55;
      if (u > 0.93) return [0xffffff, rib ? 1.5 : 0.35];
      return [rib ? 0xcfd6dc : 0xf0ece6, (rib ? 0.3 : 0.1) * (0.4 + u)];
    },
    { closed: true, limb: () => limb },
  );
  return flesh.build();
}

const thin = () => {
  const material = hide(0.55);
  material.side = DoubleSide;
  return material;
};

export const deepLooks: Readonly<Record<SmallHabit, Look>> = {
  threads_current: {
    name: 'deep-skein',
    body: skein,
    hide: {
      name: 'skein',
      frame: { ...swim(0.7, 1.5, 0.2, 7.2), fogScale: 0.6 },
      ...{ marks: 16, depth: 0.2, glow: 0xcfeaff },
    },
  },
  climbs_sand: {
    name: 'deep-comber',
    body: comber,
    hide: {
      name: 'comber',
      frame: tread({ stride: 0.1, step: 0.09, raise: 0.2, tip: 0, dim: 0.5, lit: 0.4 }),
      ...{ marks: 15, depth: 0.4, glow: 0xffe9b8 },
    },
  },
  browses_roof: {
    name: 'deep-hangback',
    body: hangback,
    hide: { name: 'hangback', frame: graze, marks: 6, depth: 0.4, glow: 0xb4ffc4 },
  },
  lies_in_wait: {
    name: 'deep-latelight',
    body: latelight,
    material: thin,
    hide: { name: 'latelight', frame: snare, marks: 7, depth: 0.45, glow: 0xa8ffb8 },
  },
  guards_heat: {
    name: 'deep-cinder',
    body: cinder,
    material: thin,
    hide: {
      name: 'cinder',
      frame: {
        ...tread({ stride: 0.34, step: 0.24, raise: 0.42, tip: 0.1, dim: 0.16, lit: 1.25 }),
        fogScale: 0.7,
      },
      ...{ marks: 4, depth: 0.5, glow: 0xff7a2c },
    },
  },
  skates_brine: {
    name: 'deep-saltskate',
    body: saltskate,
    hide: { name: 'saltskate', frame: skate, marks: 30, depth: 0.25, glow: 0xffc890 },
  },
  stands_in_ooze: {
    name: 'deep-listener',
    body: listener,
    material: thin,
    hide: { name: 'listener', frame: heed, marks: 12, depth: 0.16, glow: 0xdff2ff },
  },
};
