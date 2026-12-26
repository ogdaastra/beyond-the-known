import type { BufferGeometry } from 'three';
import type { CreatureHabit } from '../contracts';
import { burbleLook } from './burble-body';
import { bent, HINGED, HORN, legs, limbed, thin, tread } from './deep-bodies';
import { bump, dye, Flesh, flowing, soft, type Ring } from './flesh';
import type { Look } from './herd';
import { spine, swim, wings, type Frame } from './skin';

/** The ways of living that belong to the open sea, all over the older regions. */
export type OpenHabit = Extract<
  CreatureHabit,
  | 'mows_beds'
  | 'clears_falls'
  | 'drives_shoals'
  | 'keeps_step'
  | 'asks_for_touch'
  | 'stops_dead'
  | 'rises_at_dusk'
  | 'hears_all'
  | 'blooms'
>;
/** All of them that have a body worth the name. */
export type Bodied = Exclude<OpenHabit, 'blooms'>;

type Triple = readonly [number, number, number];
const { abs, cos, exp, max, min, PI, sign, sin, sqrt } = Math;
const TURN = PI * 2;
const ring = (z: number, half: number, low: number, high: number, square = 2): Ring => ({
  ...{ z, half, low, high, square },
});
/** 1 along the limb, and round at the end of it. */
const rounded = (u: number, from: number) => sqrt(max(0, 1 - max(0, (u - from) / (1 - from)) ** 2));

// ------------------------------------------------------------------------------ The thatchback

/** In `limb.y`, what grows on its back. */
const THATCH = 20;

/** `live` is its stroke, its light, and how far the thatch stands up. */
const wallow: Frame = {
  fogScale: 0.8,
  head: `attribute vec3 live, move;\n${spine}\n${wings}`,
  normal: /* glsl */ `
    skinLight = live.y * (limb.y > ${(THATCH - 0.5).toFixed(1)} ? 1.0 : 0.6);
    // The blade behind goes slowly up and down, and its shoulders hardly move.
    skinSwim(clamp((1.26 - position.z) / 3.1, 0.0, 1.0), 1.26, 3.1, 0.34, 1.9, 0.08, live.x * 0.8, move, vec2(0.0, 1.0));
    vec3 skinOpen = position;
    if (limb.x > 0.0 && limb.y < 1.5) {
      // The two of them pull it along the bed in turn: back while they are down, and forward lifted.
      float skinHard = 0.4 + 0.6 * min(1.0, move.z);
      float skinPull = live.x + limb.y * 3.14159;
      float skinWay = skinPull + 0.5 * (1.0 - cos(skinPull));
      skinOpen = skinWing(position, vec2(0.3, -0.24), limb.x, 0.3 * skinHard * cos(skinWay) + 0.06,
        0.75 * skinHard * skinDown(skinPull - 0.8).x - 0.05 - 0.4 * sign(position.x) * move.x);
      skinOpen.z += limb.x * skinHard * (0.42 * sin(skinWay - 0.5 * limb.x) - 0.06);
      objectNormal = skinWinged(objectNormal);
    }
    objectNormal = skinTurned(objectNormal);
  `,
  position: /* glsl */ `
    transformed = skinOpen;
    if (limb.y > ${(THATCH - 0.5).toFixed(1)}) {
      // Every blade of it comes round after the back that it grows on, and lies down at speed.
      vec3 skinOut = normalize(vec3(position.x, max(0.1, position.y), 0.0));
      float skinFar = limb.x * limb.x;
      transformed += skinOut * skinFar * (0.3 * live.z + 0.045 * sin(live.x * 0.8 + position.z * 1.2 - limb.x * 1.4 + limb.y) - 0.03 * move.z);
      transformed.x += limb.x * (0.05 * sin(live.x * 0.6 + limb.y * 1.7 + position.z * 3.0 - limb.x) + 0.16 * limb.x * move.x);
      transformed.z += limb.x * 0.05 * cos(live.x * 0.5 + limb.y * 2.3 - limb.x) - 0.06 * skinFar * move.z;
    }
    transformed = skinMid + skinTurned(transformed - vec3(0.0, 0.0, skinMid.z));
  `,
};

/** Two and a half metres of slow animal, with a garden on its back that it never sees. */
function thatchback(): BufferGeometry {
  const rings = flowing(
    [
      ring(1.26, 0.3, -0.36, -0.24, 3),
      ring(1.21, 0.39, -0.42, -0.1, 3),
      ring(1.08, 0.37, -0.38, 0.05, 2.6),
      ring(0.86, 0.33, -0.31, 0.2, 2.3),
      ring(0.55, 0.45, -0.38, 0.4, 2.2),
      ring(0.1, 0.6, -0.46, 0.55, 2.2),
      ring(-0.35, 0.58, -0.44, 0.52, 2.2),
      ring(-0.75, 0.4, -0.3, 0.36),
      ring(-1.05, 0.22, -0.16, 0.2),
      ring(-1.25, 0.12, -0.08, 0.1),
    ],
    0.12,
  );
  const flesh = new Flesh().loft(rings, 22, (x, _y, z, around) => {
    const crease = 0.5 + 0.5 * sin(z * 21 + 1.5 * sin(x * 7));
    const hide = dye(0x8f8a72, 0x7c775f, crease);
    const back = dye(hide, 0x4c5640, soft(around, 0.05, 0.6));
    const belly = dye(back, 0xd8cdb0, soft(-around, 0.3, 0.9) * 0.8);
    return [dye(belly, 0xc79a8c, soft(z, 1.1, 1.22) * soft(-around, -0.4, 0.4))];
  });
  /** A point of its back: so far along, and `turn` radians round from its right side. */
  const over = (z: number, turn: number): Triple => {
    let i = 1;
    while (i < rings.length - 1 && (rings[i]?.z ?? 0) > z) i++;
    const [a, b] = [rings[i - 1], rings[i]];
    if (!a || !b) return [0, 0, z];
    const t = min(1, max(0, (a.z - z) / max(1e-6, a.z - b.z)));
    const at = (k: 'half' | 'low' | 'high') => a[k] + (b[k] - a[k]) * t;
    const [low, high] = [at('low'), at('high')];
    return [at('half') * cos(turn), (low + high) / 2 + ((high - low) / 2) * sin(turn), z];
  };
  // A comb along its lip that it crops with.
  flesh.grows(0.03);
  for (let i = 0; i < 13; i++) {
    const x = (i / 12 - 0.5) * 0.66;
    flesh.tube(
      [
        [x, -0.36, 1.2],
        [x * 1.03, -0.42, 1.24],
        [x * 1.05, -0.49, 1.23],
      ],
      (t) => 0.022 * (1 - 0.55 * t),
      ...[5, HORN],
      (t) => [dye(0xc79a8c, 0xf1e8d2, soft(t, 0.1, 0.6))],
    );
  }
  flesh.grows(0.12);
  for (const side of [-1, 1])
    flesh.blade(
      10,
      (u) => {
        const x = side * (0.3 + 0.72 * u);
        const middle = 0.42 - 0.34 * u ** 1.5;
        const half = 0.17 * (0.05 + rounded(u, 0.55)) * (1 + 0.4 * exp(-u / 0.12));
        const y = -0.24 - 0.3 * u;
        return [
          [x, y, middle + half],
          [x, y, middle - half],
          0.07 * (1 - 0.6 * u) * (0.15 + 0.85 * rounded(u, 0.55)),
        ];
      },
      (u, chord) => [dye(0x7c775f, 0xb7ab8c, soft(chord, 0.6, 1) * u)],
      (u) => [u, side > 0 ? 1 : 0],
      12,
    );
  // One wide level blade for a tail.
  flesh.patch(
    8,
    22,
    (u, v) => {
      const a = v * TURN;
      const wide = 0.56 * sin(min(1, 0.12 + u) * PI * 0.72) + 0.02;
      const x = cos(a) * wide * (u < 0.999 ? 1 : 0.55);
      return [x, 0.01 + sin(a) * 0.055 * (1 - 0.75 * u), -1.12 - 0.66 * u - 0.1 * u * abs(cos(a))];
    },
    (u, v) => [dye(0x5f6048, 0xb7ab8c, u * soft(abs(cos(v * TURN)), 0.6, 1))],
    { closed: true },
  );
  // The thatch: long soft blades in rows that lie over each other like a roof.
  flesh.grows(0.05);
  for (let row = 0; row < 7; row++)
    for (let i = 0; i < 9; i++) {
      const n = row * 9 + i;
      const t = (i + 0.5 * (row % 2)) / 8.5;
      const turn = PI * (0.13 + 0.74 * t);
      const z = 0.6 - row * 0.24 + 0.05 * sin(n * 2.7);
      const [x, y] = over(z, turn);
      const low = abs(t - 0.5) * 2;
      const long = 0.36 + 0.16 * low + 0.1 * sin(n * 4.1);
      const lit = n % 4 === 1;
      flesh.tube(
        Array.from({ length: 6 }, (_, k): Triple => {
          const s = k / 5;
          return [
            x * (1 + 0.12 * s) + sign(cos(turn)) * 0.1 * low * s,
            y + 0.1 * sin(s * PI * 0.7) - 0.3 * low * s * s,
            z - long * s,
          ];
        }),
        (s) => 0.032 * (1 - s) ** 0.7 + 0.004,
        ...[4, THATCH + (n % 7)],
        (s) => [
          dye(dye(0x3c5236, 0x59723c, (n * 0.37) % 1), lit ? 0xe8e08c : 0x9db158, soft(s, 0.4, 1)),
          lit ? 1.1 * soft(s, 0.75, 1) : 0.05,
        ],
      );
    }
  flesh.eye([0.31, 0.06, 0.93], 0.032, 0x8f8a72, 0x2c2a20);
  return flesh.build();
}

// ----------------------------------------------------------------------------------- The picker

/** A hand's breadth of shell on six quick feet, that dresses itself in what it finds. */
function picker(): BufferGeometry {
  const flesh = new Flesh().patch(
    9,
    22,
    (u, v) => {
      const a = v * TURN;
      const out = 0.115 * (1 + 0.12 * cos(a) + 0.05 * cos(3 * a)) * u ** 0.8;
      return [sin(a) * out, 0.045 + 0.075 * max(0, 1 - u ** 2.2) ** 0.75, cos(a) * out - 0.01];
    },
    (u, v) => {
      const band = 0.5 + 0.5 * sin(v * TURN * 6 + u * 5);
      return [dye(dye(0xd77a4a, 0x8f3f2c, band * u), 0xf4d9a8, soft(u, 0.86, 1)), 0.12 * u];
    },
    { closed: true },
  );
  flesh.patch(
    3,
    22,
    (u, v) => {
      const a = -v * TURN;
      const out = 0.112 * (1 + 0.12 * cos(a) + 0.05 * cos(3 * a)) * u;
      return [sin(a) * out, 0.036, cos(a) * out - 0.01];
    },
    () => [0x6b3a2c],
    { closed: true },
  );
  // Bits of shell and stone that it has stuck to itself.
  for (let i = 0; i < 9; i++) {
    const a = i * 2.39996;
    const r = 0.075 * sqrt((i + 0.4) / 9);
    const size = 0.024 + 0.012 * sin(i * 3.1);
    flesh.knob(
      [sin(a) * r, 0.116 - 4 * r * r, cos(a) * r - 0.01],
      [size * 1.4, size * 0.8, size],
      ...([0x6d7466, [0xe6e0cc, 0x8fae9c, 0xb3a48a][i % 3] ?? 0xe6e0cc, 0, 5] as const),
    );
  }
  flesh.grows(0.01);
  legs(
    flesh,
    [
      { z: 0.05, hip: 0.07, foot: 0.17, back: -0.2 },
      { z: 0, hip: 0.08, foot: 0.19, back: 0.02 },
      { z: -0.05, hip: 0.07, foot: 0.17, back: 0.26 },
    ],
    0.045,
    limbed(0.0105, 0.35),
    (t) => [dye(0xc96a42, 0x5a2a20, soft(t, 0.5, 1))],
  );
  // Two long arms, folded under its front until there is something to pick up.
  for (const side of [-1, 1])
    flesh.tube(
      bent([side * 0.05, 0.055, 0.08], [side * 0.13, 0.05, 0.2], [side * 0.03, 0.012, 0.21], 10),
      (t) => 0.011 * (1 - 0.35 * t) + 0.007 * bump(t, 0.93, 0.06),
      ...[7, HINGED + (side > 0 ? 1 : 0)],
      (t) => [dye(0xd77a4a, 0xf4e2c0, soft(t, 0.7, 1)), 0.25 * soft(t, 0.8, 1)],
    );
  return flesh.build();
}

// ----------------------------------------------------------------------------------- The drover

/** `live` is its stroke, its light, and how far its long fins are open. */
const drive: Frame = {
  fogScale: 0.85,
  head: `attribute vec3 live, move;\n${spine}\n${wings}`,
  normal: /* glsl */ `
    skinSwim(clamp((1.02 - position.z) / 2.3, 0.0, 1.0), 1.02, 2.3, 0.24, 3.4, 0.13, live.x, move, vec2(1.0, 0.0));
    vec3 skinOpen = position;
    skinLight = live.y;
    if (limb.x > 0.0) {
      // Shut, they lie along its sides. Open, a wave runs back through them, and lights their edge.
      float skinWide = smoothstep(0.0, 1.0, live.z);
      float skinRow = live.x * 0.6 - limb.y * 0.85;
      skinOpen.x *= mix(1.0 - 0.55 * limb.x, 1.0, skinWide);
      skinOpen = skinWing(skinOpen, vec2(0.12, -0.02), limb.x, 0.24 * skinWide * skinDown(skinRow).x - 0.6 * (1.0 - skinWide),
        0.55 * skinWide * skinDown(skinRow - 1.0).x - 0.9 * (1.0 - skinWide) - 0.4 * sign(position.x) * move.x);
      skinOpen.z -= 0.12 * limb.x * (1.0 - skinWide);
      skinLight *= 1.0 + 0.7 * skinWide * sin(skinRow * 2.0 - 0.8);
      objectNormal = skinWinged(objectNormal);
    }
    objectNormal = skinTurned(objectNormal);
  `,
  position: 'transformed = skinMid + skinTurned(skinOpen - vec3(0.0, 0.0, skinMid.z));',
};

/** Two metres of hunter. The long fins along its sides are what it drives a shoal with. */
function drover(): BufferGeometry {
  const rings = flowing(
    [
      ring(1.02, 0.012, -0.02, 0.012),
      ring(0.97, 0.05, -0.055, 0.045, 2.3),
      ring(0.84, 0.095, -0.1, 0.1, 2.3),
      ring(0.6, 0.14, -0.15, 0.165, 2.1),
      ring(0.25, 0.17, -0.185, 0.21),
      ring(-0.12, 0.155, -0.165, 0.19),
      ring(-0.5, 0.105, -0.115, 0.13),
      ring(-0.8, 0.05, -0.06, 0.065),
      ring(-0.98, 0.028, -0.045, 0.045),
    ],
    0.075,
  );
  const flesh = new Flesh().loft(rings, 20, (_x, _y, z, around) => {
    // Black above, white below, and a clean line in between that can be seen from far off.
    const line = 0.05 + 0.12 * sin(z * 3.4 + 0.6);
    const white = soft(line - around, -0.04, 0.06);
    const bars = soft(sin(z * 15), 0.35, 0.75) * soft(around, 0.1, 0.35) * (1 - soft(z, 0.45, 0.6));
    const back = dye(0x15212b, 0x38596b, bars);
    const lamp = bump(around, line + 0.12, 0.06) * soft(z, -0.85, -0.6) * (1 - soft(z, 0.6, 0.75));
    return [dye(back, 0xeef0e2, white), 1.3 * lamp];
  });
  flesh.grows(0.05);
  for (const side of [-1, 1])
    flesh.patch(
      16,
      8,
      (u, v) => {
        // Wide at the shoulder, and all the way back to its tail.
        const c = 0.5 - 0.5 * cos(v * TURN);
        const z = 0.52 - 1.2 * u;
        const wide = 0.36 * sin(min(1, u * 1.15 + 0.08) * PI) ** 0.7 * (1 - 0.35 * u) + 0.01;
        const half = 0.155 - 0.1 * u;
        return [
          side * (half * 0.75 + (wide + 0.03) * c),
          -0.02 + side * sin(v * TURN) * 0.018 * (1 - c) - 0.05 * c,
          z - 0.16 * c,
        ];
      },
      (u, v) => {
        const c = 0.5 - 0.5 * cos(v * TURN);
        const ray = 0.5 + 0.5 * sin(u * 60);
        return [
          dye(dye(0x1c2e3b, 0x3f6a7c, ray * c), 0xffd9a0, soft(c, 0.82, 1)),
          0.15 * c + 1.1 * soft(c, 0.8, 1),
        ];
      },
      {
        closed: true,
        limb: (u, v) => [0.5 - 0.5 * cos(v * TURN), u * 5],
      },
    );
  // An upright tail like a sickle, and one low sail.
  for (const [up, back] of [
    [0.36, 0.3],
    [-0.27, 0.22],
  ] as const)
    flesh.fin({
      root: [
        [0, 0.02 * sign(up), -0.88],
        [0, 0.015 * sign(up), -1],
      ],
      tip: [
        [0, up, -1 - back],
        [0, up * 0.92, -1.04 - back],
      ],
      ...{ thick: 0.03, steps: 4, tint: 0x1c2e3b, edge: 0x7fa3a8, glow: 0.3 },
    });
  flesh.fin({
    root: [
      [0, 0.17, 0.2],
      [0, 0.15, -0.3],
    ],
    tip: [
      [0, 0.33, -0.24],
      [0, 0.28, -0.36],
    ],
    ...{ thick: 0.03, steps: 3, tint: 0x15212b, edge: 0x38596b },
  });
  flesh.eye([0.112, 0.03, 0.76], 0.019, 0xeef0e2, 0xffb14a, 0.5);
  return flesh.build();
}

// --------------------------------------------------------------------------------- The tagalong

/** In `limb.y`, its arms. */
const ARM = 12;

/** `live` is its ripple, its light, and how far its arms are open. */
const hover: Frame = {
  fogScale: 0.75,
  head: `attribute vec3 live, move;\nvarying float skinTell;\n${spine}\n${wings}`,
  normal: /* glsl */ `
    skinLight = live.y;
    skinTell = live.y;
    skinSwim(clamp((0.34 - position.z) / 0.81, 0.0, 1.0), 0.34, 0.81, 0.035, 1.4, 0.5, live.x * 0.5, move, vec2(0.0, 1.0));
    vec3 skinOpen = position;
    if (limb.x > 0.0 && limb.y < ${(ARM - 0.5).toFixed(1)}) {
      // One wave after another runs back along the skirt, and out to its edge a little later.
      float skinHard = 0.45 + 0.55 * min(1.0, move.z);
      float skinRow = live.x - limb.y * 0.8;
      skinOpen = skinWing(position, vec2(0.13, 0.005), limb.x, 0.3 * skinHard * sin(skinRow),
        0.85 * skinHard * sin(skinRow - 0.9) - 0.4 * sign(position.x) * move.x);
      objectNormal = skinWinged(objectNormal);
    }
    objectNormal = skinTurned(objectNormal);
  `,
  position: /* glsl */ `
    // It draws water in slowly and pushes it out again, harder when it is in a hurry.
    float skinBreath = smoothstep(0.1, -0.12, position.z);
    transformed = skinOpen;
    transformed.xy *= 1.0 + skinBreath * 0.04 - skinBreath * (0.05 + 0.13 * move.z) * skinSqueeze(live.x * 0.4);
    if (limb.y > ${(ARM - 0.5).toFixed(1)}) {
      float skinTurn = (limb.y - ${ARM.toFixed(1)}) * ${(TURN / 6).toFixed(5)} + 0.52;
      vec2 skinOut = vec2(cos(skinTurn), sin(skinTurn));
      float skinFar = limb.x * limb.x;
      // They open from the root, and their tips curl back after them.
      transformed.xy += skinOut * (0.34 * live.z * skinFar + 0.03 * skinFar * sin(live.x * 0.5 + limb.y * 2.0 - limb.x * 1.5));
      transformed.z -= live.z * skinFar * (0.12 + 0.16 * limb.x);
      transformed.x += skinFar * (0.035 * sin(live.x * 0.4 + limb.y - limb.x) - 0.25 * move.x);
      transformed.y -= skinFar * 0.2 * move.y;
    }
    transformed = skinMid + skinTurned(transformed - vec3(0.0, 0.0, skinMid.z));
  `,
  shared: 'varying float skinTell;',
  tone: /* glsl */ `
    // Bands that run along its back, forwards when it is pleased.
    float skinBand = 0.5 + 0.5 * sin(skinPoint.z * 34.0 - skinTell * 9.0 + 2.0 * skinMark);
    float skinTop = smoothstep(-0.02, 0.08, skinPoint.y);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.93, 0.62, 0.32), 0.55 * skinBand * skinTop * smoothstep(0.25, 0.9, skinTell));
  `,
};

/** Not quite a metre of soft animal, with a skirt it hovers by, and a great deal of eye. */
function tagalong(): BufferGeometry {
  const rings = flowing(
    [
      ring(0.34, 0.03, -0.035, 0.02),
      ring(0.31, 0.085, -0.085, 0.07),
      ring(0.22, 0.125, -0.105, 0.115, 2.3),
      ring(0.12, 0.11, -0.085, 0.1, 2.2),
      ring(0.02, 0.15, -0.09, 0.13, 2.2),
      ring(-0.14, 0.165, -0.09, 0.135, 2.2),
      ring(-0.3, 0.13, -0.07, 0.1),
      ring(-0.42, 0.06, -0.035, 0.05),
      ring(-0.47, 0.01, -0.005, 0.01),
    ],
    0.05,
  );
  const flesh = new Flesh().loft(rings, 22, (_x, _y, z, around) => {
    const freckle = soft(sin(z * 63) * sin(around * 17 + z * 20), 0.55, 0.8);
    const back = dye(0xa8706a, 0x6d3f55, soft(around, 0.2, 0.95));
    const side = dye(0xf0d8c4, back, soft(around, -0.35, 0.3));
    return [dye(side, 0xffe9c8, freckle * 0.7), 0.5 * freckle * soft(around, -0.1, 0.4)];
  });
  flesh.grows(0.03);
  for (const side of [-1, 1])
    flesh.patch(
      22,
      8,
      (u, v) => {
        const c = 0.5 - 0.5 * cos(v * TURN);
        const z = 0.09 - 0.54 * u;
        const wide = 0.115 * sin(min(1, 0.06 + u) * PI) ** 0.5 + 0.005;
        const half = 0.15 * sin(min(1, 0.32 + 0.62 * u) * PI) ** 0.6 + 0.012;
        return [
          side * (half * 0.85 + (wide + 0.02) * c),
          0.005 + side * sin(v * TURN) * 0.01 * (1 - c),
          z,
        ];
      },
      (_u, v) => {
        const c = 0.5 - 0.5 * cos(v * TURN);
        return [dye(0xb9837a, 0xfff0d8, soft(c, 0.4, 1)), 0.1 + 0.9 * soft(c, 0.72, 1)];
      },
      { closed: true, limb: (u, v) => [0.5 - 0.5 * cos(v * TURN), u * 11] },
    );
  // Six arms round its mouth, held together in front like a beak until it is interested.
  flesh.grows(0.03);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TURN + 0.52;
    const [c, s] = [cos(a), sin(a)];
    const long = i % 3 === 0 ? 0.34 : 0.27;
    flesh.tube(
      Array.from({ length: 10 }, (_, n): Triple => {
        const t = n / 9;
        const out = 0.055 * (1 - 0.65 * t);
        return [c * out, -0.01 + s * out, 0.27 + (long + 0.03) * t];
      }),
      (t) => 0.024 * (1 - t) ** 0.6 * (1 + 0.3 * exp(-t / 0.1)) + 0.004,
      ...[8, ARM + i],
      (t) => [dye(0xc78d80, 0xfff0d8, soft(t, 0.5, 1)), 0.8 * soft(t, 0.8, 1)],
    );
  }
  flesh.eye([0.112, 0.035, 0.2], 0.036, 0xb9837a, 0xf2d27a, 0.35);
  return flesh.build();
}

// --------------------------------------------------------------------------- Those that school

/** As flat as a leaf: 30 cm long, 24 cm high, and nothing at all from in front. */
function foldfin(): BufferGeometry {
  const flesh = new Flesh().loft(
    flowing(
      [
        ring(0.15, 0.002, -0.008, 0.008),
        ring(0.11, 0.009, -0.05, 0.05),
        ring(0.04, 0.012, -0.105, 0.105),
        ring(-0.03, 0.009, -0.085, 0.085),
        ring(-0.08, 0.004, -0.025, 0.025),
        ring(-0.1, 0.002, -0.02, 0.02),
      ],
      0.062,
    ),
    8,
    (_x, _y, z, around) => {
      const bar = soft(sin(z * 62 + 0.4), -0.3, 0.5);
      return [dye(0xf2ede0, 0xb5442c, bar), 0.08 + 0.25 * (1 - bar) * (1 - abs(around))];
    },
  );
  for (const up of [-1, 1])
    flesh.fin({
      root: [
        [0, 0.09 * up, 0.05],
        [0, 0.07 * up, -0.04],
      ],
      tip: [
        [0, 0.2 * up, -0.09],
        [0, 0.15 * up, -0.11],
      ],
      ...{ thick: 0.006, steps: 1, tint: 0xb5442c, edge: 0xffd9a8, glow: 0.5 },
    });
  return flesh
    .fin({
      root: [
        [0, 0.02, -0.095],
        [0, -0.02, -0.095],
      ],
      tip: [
        [0, 0.075, -0.17],
        [0, -0.075, -0.17],
      ],
      ...{ thick: 0.005, steps: 1, tint: 0xf2ede0, edge: 0xffd9a8, glow: 0.4 },
    })
    .build();
}

/** A finger of dark glass with a row of lamps under it, for looking up at. */
function risen(): BufferGeometry {
  const flesh = new Flesh().loft(
    flowing(
      [
        ring(0.1, 0.008, -0.01, 0.01),
        ring(0.085, 0.022, -0.026, 0.024),
        ring(0.04, 0.026, -0.036, 0.03),
        ring(-0.02, 0.018, -0.026, 0.022),
        ring(-0.09, 0.006, -0.009, 0.009),
        ring(-0.13, 0.002, -0.004, 0.004),
      ],
      0.052,
    ),
    7,
    (_x, _y, z, around) => {
      const lamp = soft(-around, 0.3, 0.8) * (0.35 + 0.65 * soft(sin(z * 95), -0.9, 0.9));
      return [dye(0x1c2438, 0x8fb6d8, soft(-around, 0, 0.8)), 0.14 + 2.4 * lamp];
    },
  );
  return flesh
    .knob([0.02, 0.008, 0.07], [0.007, 0.009, 0.009], 0x0a0d16, 0x7fb4cc, 0.25, 5)
    .knob([-0.02, 0.008, 0.07], [0.007, 0.009, 0.009], 0x0a0d16, 0x7fb4cc, 0.25, 5)
    .fin({
      root: [
        [0, 0.012, -0.11],
        [0, -0.012, -0.11],
      ],
      tip: [
        [0, 0.045, -0.18],
        [0, -0.045, -0.18],
      ],
      ...{ thick: 0.004, steps: 1, tint: 0x3a4a68, edge: 0xb8d8f0, glow: 0.7 },
    })
    .build();
}

/** Pale, blind and as long as a forearm. It hears with the long threads round its head. */
function hushling(): BufferGeometry {
  const flesh = new Flesh().loft(
    flowing(
      [
        ring(0.2, 0.012, -0.016, 0.012),
        ring(0.17, 0.036, -0.036, 0.034),
        ring(0.09, 0.043, -0.045, 0.042),
        ring(-0.02, 0.03, -0.033, 0.032),
        ring(-0.13, 0.014, -0.018, 0.017),
        ring(-0.22, 0.004, -0.007, 0.007),
      ],
      0.085,
    ),
    9,
    (_x, _y, z, around) => {
      const line = bump(around, 0, 0.22) * soft(z, -0.2, -0.1);
      return [dye(0xf2e6e0, 0xd3a9ae, soft(around, 0.2, 1)), 0.12 + 0.8 * line];
    },
  );
  for (const [turn, long] of [
    [0.5, 0.34],
    [2.64, 0.34],
    [3.9, 0.25],
    [5.52, 0.25],
  ] as const) {
    const [c, s] = [cos(turn), sin(turn)];
    flesh.fin({
      root: [
        [c * 0.028, s * 0.028, 0.165],
        [c * 0.028, s * 0.028, 0.14],
      ],
      tip: [
        [c * long * 0.62, s * long * 0.5, 0.165 - long * 0.55],
        [c * long * 0.62, s * long * 0.5, 0.147 - long * 0.55],
      ],
      ...{ thick: 0.011, steps: 3, bow: 0.05 * s, tint: 0xeed9d4, edge: 0xffffff, glow: 0.9 },
      beat: turn,
    });
  }
  return flesh
    .fin({
      root: [
        [0, 0.015, -0.19],
        [0, -0.015, -0.19],
      ],
      tip: [
        [0, 0.07, -0.31],
        [0, -0.07, -0.31],
      ],
      ...{ thick: 0.004, steps: 1, tint: 0xe9cfca, edge: 0xffffff, glow: 0.7 },
    })
    .build();
}

/** What is left of something: a pale rag, a hand across. */
export function scrap(): BufferGeometry {
  return new Flesh()
    .patch(
      5,
      12,
      (u, v) => {
        const a = v * TURN;
        const r = 0.085 * u * (1 + 0.3 * sin(3 * a + 1) + 0.18 * sin(5 * a));
        return [cos(a) * r, 0.035 + 0.03 * sin(2 * a + u * 3) * u + 0.02 * (1 - u), sin(a) * r];
      },
      (u, v) => [dye(0xf0c9b6, 0xb06a62, soft(u, 0.3, 1) * (0.6 + 0.4 * sin(v * 40))), 0.1],
      { closed: true },
    )
    .build();
}

/** Loose in the water, it folds and opens. On the bed it lies still. */
const rag: Frame = {
  head: 'attribute vec3 live, move;',
  normal: '',
  position: /* glsl */ `
    float skinOff = dot(position.xz, vec2(sin(live.x), cos(live.x)));
    transformed.y += move.z * (5.0 * skinOff * skinOff * sin(skinTime * 2.3 + live.x)
      + 0.25 * length(position.xz) * sin(skinTime * 3.7 + live.x * 2.0 + skinOff * 14.0));
  `,
};

export const scrapLook: Look = {
  name: 'open-scrap',
  body: scrap,
  material: thin,
  hide: { name: 'scrap', frame: rag, marks: 22, depth: 0.3, glow: 0xffd8c0 },
};

export const openLooks: Readonly<Record<Bodied, Look>> = {
  asks_for_touch: burbleLook,
  mows_beds: {
    name: 'open-thatchback',
    body: thatchback,
    material: thin,
    hide: { name: 'thatchback', frame: wallow, marks: 9, depth: 0.4, glow: 0xf0e678 },
  },
  clears_falls: {
    name: 'open-picker',
    body: picker,
    hide: {
      name: 'picker',
      frame: tread({ stride: 0.055, step: 0.035, raise: 0.11, tip: 0.05, dim: 0.5, lit: 0.6 }),
      ...{ marks: 34, depth: 0.3, glow: 0xffc27a },
    },
  },
  drives_shoals: {
    name: 'open-drover',
    body: drover,
    hide: {
      name: 'drover',
      frame: drive,
      ...{ marks: 10, depth: 0.18, glow: 0xffc46a },
    },
  },
  keeps_step: {
    name: 'open-tagalong',
    body: tagalong,
    hide: { name: 'tagalong', frame: hover, marks: 24, depth: 0.25, glow: 0xffb87a },
  },
  stops_dead: {
    name: 'open-foldfin',
    body: foldfin,
    hide: {
      name: 'foldfin',
      frame: swim(0.15, 0.32, 0.03, 2.4),
      ...{ marks: 30, depth: 0.15, glow: 0xffd0a0 },
    },
  },
  rises_at_dusk: {
    name: 'open-risen',
    body: risen,
    hide: {
      name: 'risen',
      frame: { ...swim(0.1, 0.28, 0.03, 3.2), fogScale: 0.6 },
      ...{ marks: 40, depth: 0.15, glow: 0x9fdcff },
    },
  },
  hears_all: {
    name: 'open-hushling',
    body: hushling,
    hide: {
      name: 'hushling',
      frame: { ...swim(0.2, 0.5, 0.05, 3, { flap: 0.03 }), fogScale: 0.7 },
      ...{ marks: 26, depth: 0.15, glow: 0xffe8f0 },
    },
  },
};
