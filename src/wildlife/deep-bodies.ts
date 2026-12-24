import { DoubleSide, type BufferGeometry } from 'three';
import type { CreatureHabit } from '../contracts';
import { bump, dye, Flesh, flowing, soft, type Ring } from './flesh';
import type { Look } from './herd';
import { hide, paces, spine, swim, wings, type Frame } from './skin';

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
const { abs, cos, exp, max, min, PI, sin, sqrt } = Math;
const TURN = PI * 2;
const ring = (z: number, half: number, low: number, high: number, square = 2): Ring => ({
  ...{ z, half, low, high, square },
});
/** A curve through three points, for a limb with a bend in it. */
export const bent = (a: Triple, knee: Triple, b: Triple, steps: number): Triple[] =>
  Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps;
    const at = (k: 0 | 1 | 2) =>
      (1 - t) * (1 - t) * a[k] + 2 * t * (1 - t) * knee[k] + t * t * b[k];
    return [at(0), at(1), at(2)];
  });

/** How thick a limb is: wide where it leaves the body, `slim` of that at the end, and round there. */
export const limbed =
  (thick: number, slim: number, flare = 0.7) =>
  (t: number) =>
    thick * (1 - (1 - slim) * t + flare * exp(-t / 0.07)) * sqrt(max(0, 1 - t ** 14)) + 0.001;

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
  const rings = Array.from({ length: 36 }, (_, i): Ring => {
    // The front of it is round, and from there it only grows thinner.
    const round = min(1, i / 9) * (PI / 2);
    const t = i < 9 ? 0.13 * (1 - cos(round)) : 0.13 + (0.87 * (i - 9)) / 26;
    const tall = 0.108 * sin(round) * (1 - soft(t, 0.35, 1.04)) ** 0.8 + 0.003;
    const thick = 0.027 * sin(round) * (1 - 0.85 * t) + 0.002;
    return ring(0.7 - 1.5 * t, thick, -tall * 0.94, tall * 1.06, 1.7);
  });
  const flesh = new Flesh().loft(rings, 16, (_x, _y, z, around) => {
    const head = soft(z, 0.46, 0.62);
    const hem = soft(abs(around), 0.62, 0.95);
    const bar = 0.5 + 0.5 * sin(z * 21);
    const side = dye(0xd9e6ea, 0x93afc6, bar * (1 - head));
    return [dye(side, 0xf6fcff, max(hem, 0.6 * head)), 0.12 + 0.8 * hem * (1 - head)];
  });
  flesh.eye([0.014, 0.014, 0.6], 0.016, 0xc7d6da, 0x9fc4d8);
  return flesh.build();
}

// ------------------------------------------------------------- Those that walk under their shells

/** In `limb.y`: hinged at the front, and not a leg. */
export const HINGED = 20;
/** Whatever stands out from a body and does nothing by itself. */
export const HORN = 5;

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
  /** Whether it comes up off the back all round, and not straight up. */
  readonly round?: boolean;
  /** How far behind the middle of it a tail begins, if it has one. */
  readonly tail?: number;
}

/** `live` is its beat, how much of a stride it makes, and how far its plates are up. */
export const tread = ({
  stride,
  step,
  raise,
  tip,
  dim,
  lit,
  round = false,
  tail = -99,
}: Gait): Frame => ({
  head: `attribute vec3 live, move;\n${paces}`,
  normal: /* glsl */ `
    skinLight = ${dim.toFixed(2)} + ${lit.toFixed(2)} * live.z * (0.8 + 0.2 * sin(skinTime * 7.0 + position.z * 3.0));
  `,
  position: /* glsl */ `
    // Three feet stand while the other three go, and the shell rocks from the one lot to the other.
    vec3 skinWeight = vec3(move.y, ${(0.1 * step).toFixed(3)} * live.y * sin(live.x + 0.9), ${(0.13 * step).toFixed(3)} * live.y * cos(live.x * 2.0 - 0.6));
    vec3 skinOver = skinCarry(transformed, 0.4, skinWeight);
    // A tail is thrown the other way from every turn, and swings behind every stride.
    float skinTail = max(0.0, ${tail.toFixed(2)} - position.z);
    skinOver.x += skinTail * (0.12 * live.y * sin(live.x - 1.2 - skinTail) - 0.35 * move.x * skinTail);
    skinOver.y += 0.05 * skinTail * sin(skinTime * 0.8 + live.x);
    if (limb.y > ${(HINGED - 0.5).toFixed(1)}) {
      float skinUp = live.z * (0.93 + 0.07 * sin(skinTime * 17.0 + limb.y * 2.0));
      transformed += ${round ? 'normalize(vec3(normal.x, max(0.0, normal.y) + 0.3, 0.0))' : 'vec3(0.0, 1.0, 0.0)'}
        * limb.x * ${raise.toFixed(3)} * skinUp;
      transformed.z += limb.x * limb.x * ${tip.toFixed(3)} * skinUp;
      transformed += skinOver;
    } else if (limb.x > 0.0 && limb.y < 1.5) {
      vec2 skinWay = skinPace(live.x + limb.y * 3.14159, 0.56) * live.y;
      transformed += skinLeg(limb.x, skinWay, ${stride.toFixed(3)}, ${step.toFixed(3)}, 0.0) + (1.0 - limb.x) * skinOver;
      // The knee comes up with the foot, and a foot in the air is drawn in towards the shell.
      transformed.y += ${(0.5 * step).toFixed(3)} * skinWay.y * sin(3.14159 * limb.x);
      transformed.x *= 1.0 - 0.14 * limb.x * skinWay.y;
      // Turning, the feet on one side reach further than those on the other.
      transformed.z += sign(position.x) * limb.x * skinWay.x * ${(-0.4 * stride).toFixed(3)} * move.x;
    } else transformed += skinOver;
  `,
});

/** Six legs, bent out from under the edge of a shell. */
export function legs(
  flesh: Flesh,
  spots: readonly {
    readonly z: number;
    readonly hip: number;
    readonly foot: number;
    readonly back?: number;
  }[],
  high: number,
  half: (t: number) => number,
  skin: (t: number) => readonly [tint: number, glow?: number],
): void {
  spots.forEach(({ z, hip, foot, back = 0.12 }, n) => {
    for (const side of [-1, 1])
      flesh.tube(
        bent(
          [side * hip, high, z],
          [side * foot * 1.12, high * 1.22, z - back * 0.4 * foot],
          [side * foot, 0.6 * half(0.9), z - back * foot],
          18,
        ),
        half,
        12,
        (n + (side > 0 ? 1 : 0)) % 2,
        skin,
      );
  });
}

/** Walks up sand: a low ridged shield as wide as it is long, with a rake across the front of it. */
function comber(): BufferGeometry {
  /** How far its rim is from the middle, `a` radians round from the front. */
  const rim = (a: number) =>
    0.45 * (1 + 0.05 * cos(2 * a)) + 0.13 * max(0, -cos(a)) ** 7 - 0.03 * max(0, cos(a)) ** 12;
  /** 1 on the back of a ridge, and 0 in the groove. No two of them are equally wide. */
  const ridge = (a: number) => 0.5 + 0.5 * cos(a * 17 + 0.8 * sin(a * 3 + 1) + 0.5 * sin(a * 5));
  const RIM = 0.105;
  const flesh = new Flesh()
    .patch(
      16,
      72,
      (u, v) => {
        // Its top lies a little to the back, and the ridges all begin just off that.
        const a = v * TURN;
        const out = rim(a) * u ** 0.86 + 0.03 * soft(u, 0.8, 1);
        const rise = 0.012 * (ridge(a) - 0.5) * soft(u, 0.06, 0.4) * (1 - 0.7 * soft(u, 0.85, 1));
        const y = RIM + 0.215 * max(0, 1 - u ** 1.9) ** 0.8 * (1 + 0.06 * cos(a) * u) + rise;
        return [sin(a) * out, y, cos(a) * out - 0.02 - 0.09 * (1 - u) ** 1.4];
      },
      (u, v) => {
        // Polished by the sand on every ridge, and dark in the grooves.
        const high = ridge(v * TURN) * soft(u, 0.03, 0.3) + 1 - soft(u, 0.03, 0.3);
        const worn = dye(0x8d8273, 0xe6dcc8, 0.2 + 0.8 * high);
        return [dye(worn, 0x6d6358, soft(u, 0.86, 1) * 0.6), 0.08 * high * soft(u, 0.3, 0.8)];
      },
      { closed: true },
    )
    // What it carries underneath, that all of its legs come out of.
    .patch(
      8,
      72,
      (u, v) => {
        const a = -v * TURN;
        const out = (rim(a) + 0.03) * u;
        return [
          sin(a) * out,
          RIM - 0.05 * (1 - soft(u, 0.55, 0.95)) + 0.02 * bump(u, 0.9, 0.1),
          cos(a) * out - 0.02,
        ];
      },
      (u) => [dye(0x7d6f62, 0x4a423b, u)],
      { closed: true },
    );
  // Eleven teeth from under the front of its shell, long in the middle.
  flesh.grows(0.02);
  for (let i = 0; i < 11; i++) {
    const a = (i - 5) * 0.135;
    const [s, c] = [sin(a), cos(a)];
    const from = rim(a) - 0.08;
    const long = 0.3 - 0.018 * abs(i - 5);
    flesh.tube(
      bent(
        [s * from, 0.075, c * from],
        [s * (from + long * 0.62), 0.115, c * (from + long * 0.62)],
        [s * (from + long * 0.96), -0.045, c * (from + long)],
        10,
      ),
      limbed(0.0125, 0.3, 0.2),
      ...[7, HINGED + i],
      (t) => [dye(0x7a7064, 0xf4ead2, soft(t, 0.1, 0.9)), 0.3 * t],
    );
  }
  legs(
    flesh,
    [
      { z: 0.2, hip: 0.18, foot: 0.62, back: -0.12 },
      { z: 0, hip: 0.2, foot: 0.7, back: 0.06 },
      { z: -0.2, hip: 0.18, foot: 0.64, back: 0.24 },
    ],
    0.07,
    (t) => limbed(0.036, 0.5)(t) * (1 + 0.45 * bump(t, 0.93, 0.07)),
    (t) => [dye(0xa3968a, 0x3f3a36, soft(t, 0.45, 1))],
  );
  // Two eyes on stalks, that look out from under the front of its shell.
  for (const side of [-1, 1])
    flesh.tube(
      bent([side * 0.1, 0.075, 0.33], [side * 0.14, 0.07, 0.49], [side * 0.15, 0.15, 0.49], 12),
      (t) => 0.013 * (1 - 0.35 * t) + 0.001,
      ...[9, HORN],
      (t) => [dye(0x8a7d70, 0xcfc2ac, t)],
    );
  flesh.eye([0.148, 0.172, 0.49], 0.02, 0xcfc2ac, 0x8fb4b0);
  return flesh.build();
}

/** Lies on warm ground: four and a half metres of plate, over a body with the heat still in it. */
function cinder(): BufferGeometry {
  // One line from its lips to the club on its tail.
  const rings = flowing(
    [
      ring(2.2, 0.03, 0.3, 0.33),
      ring(2.17, 0.17, 0.22, 0.42, 2.4),
      ring(2.02, 0.29, 0.16, 0.54, 2.6),
      ring(1.78, 0.36, 0.17, 0.7, 2.4),
      ring(1.5, 0.4, 0.23, 0.84, 2.2),
      ring(1.2, 0.52, 0.27, 0.95, 2.2),
      ring(0.8, 0.76, 0.24, 1.09, 2.3),
      ring(0.3, 0.92, 0.22, 1.2, 2.3),
      ring(-0.2, 0.92, 0.23, 1.2, 2.3),
      ring(-0.7, 0.76, 0.27, 1.07, 2.2),
      ring(-1.15, 0.53, 0.33, 0.88),
      ring(-1.6, 0.33, 0.37, 0.71),
      ring(-2.05, 0.2, 0.39, 0.6),
      ring(-2.4, 0.155, 0.38, 0.55),
      ring(-2.62, 0.2, 0.34, 0.6),
      ring(-2.82, 0.29, 0.29, 0.66),
      ring(-3.0, 0.27, 0.31, 0.64),
      ring(-3.12, 0.15, 0.38, 0.57),
      ring(-3.16, 0.02, 0.46, 0.49),
    ],
    0.085,
  );
  const heat = (z: number) => soft(z, -2.5, -1.7) * (1 - soft(z, 1.3, 1.6));
  const flesh = new Flesh().loft(rings, 34, (x, _y, z, around) => {
    // Hide as thick as a hand: pale and creased below, and burnt dark above.
    const crease = 0.5 + 0.5 * sin(z * 17 + 2 * sin(x * 5));
    const hide = dye(dye(0x7d6a5b, 0x685648, crease), 0x3b332f, soft(around, -0.35, 0.55));
    const muzzle = dye(hide, 0x8b7a6b, soft(z, 1.95, 2.18) * 0.7);
    const club = dye(muzzle, 0x9a8b7a, 1 - soft(z, -2.95, -2.45));
    const hot = heat(z) * soft(around, -0.12, 0.3);
    const vein = 0.5 + 0.5 * sin(z * 18.5 + 0.9 * sin(x * 7));
    return [dye(club, dye(0xb8421c, 0xffa04c, vein), hot), hot * (0.45 + 0.85 * vein)];
  });
  /** A point of its skin: so far back, and `turn` radians round from its right side over the top. */
  const over = (z: number, turn: number, out: number): Triple => {
    let i = 1;
    while (i < rings.length - 1 && (rings[i]?.z ?? 0) > z) i++;
    const [a, b] = [rings[i - 1], rings[i]];
    if (!a || !b) return [0, 0, z];
    const t = min(1, max(0, (a.z - z) / max(1e-6, a.z - b.z)));
    const at = (k: 'half' | 'low' | 'high') => a[k] + (b[k] - a[k]) * t;
    const power = 2 / (a.square ?? 2);
    const [c, s] = [cos(turn), sin(turn)];
    const [low, high] = [at('low'), at('high')];
    return [
      (at('half') + out) * Math.sign(c) * abs(c) ** power,
      (low + high) / 2 + ((high - low) / 2 + out) * Math.sign(s) * abs(s) ** power,
      z,
    ];
  };
  // Eleven plates, each lying on the next like a tile. The front edge of each is what it turns on.
  flesh.grows(0);
  for (let i = 0; i < 11; i++) {
    const front = 1.42 - i * 0.34;
    const long = 0.59 - 0.015 * i;
    flesh.patch(
      8,
      26,
      (u, v) => {
        const side = abs(v - 0.5) * 2;
        // Rounded off at both ends, and drawn out into a low point over the spine.
        const deep = long * (1 - 0.72 * side ** 3) * (1 + 0.16 * bump(side, 0, 0.16));
        const keel = 0.045 * bump(side, 0, 0.1) + 0.028 * bump(side, 0.52, 0.09);
        const out = 0.018 + 0.052 * u ** 0.7 + keel * sin(u * PI * 0.62);
        return over(front - deep * u - 0.1 * side ** 2, PI * (0.5 + 1.16 * (0.5 - v)), out);
      },
      (u, v) => {
        const side = abs(v - 0.5) * 2;
        const line = 0.5 + 0.5 * sin(u * 26);
        const horn = dye(0x2c2826, 0x57504a, 0.35 * line + 0.5 * soft(u, 0.2, 0.9));
        return [dye(horn, 0xab9c8a, max(soft(u, 0.86, 1), soft(side, 0.9, 1)) * 0.85)];
      },
      { limb: (u) => [u, HINGED + i] },
    );
  }
  flesh.grows(0.13);
  legs(
    flesh,
    [
      { z: 0.92, hip: 0.5, foot: 1.05, back: -0.1 },
      { z: 0.05, hip: 0.62, foot: 1.2, back: 0.02 },
      { z: -0.8, hip: 0.46, foot: 1.02, back: 0.14 },
    ],
    0.52,
    (t) => limbed(0.165, 0.74, 0.55)(t) * (1 + 0.24 * bump(t, 0.95, 0.09)),
    (t) => [dye(dye(0x5b4d43, 0x4a4039, t), 0x1d1a18, soft(t, 0.84, 0.95))],
  );
  // A horn over each eye, that begins as its brow.
  flesh.grows(0.07);
  for (const side of [-1, 1])
    flesh.tube(
      bent([side * 0.22, 0.6, 1.62], [side * 0.52, 0.9, 1.74], [side * 0.44, 0.98, 2.24], 18),
      (t) => 0.085 * (1 - t) ** 0.85 * (1 + 0.6 * exp(-t / 0.1)) + 0.004,
      ...[12, HORN],
      (t) => [dye(0x4a403a, 0xe2d2b4, soft(t, 0.15, 0.85))],
    );
  flesh.eye([0.33, 0.47, 1.86], 0.05, 0x4a403a, 0xffb060, 0.7);
  return flesh.build();
}

// -------------------------------------------------------------------------------- The hangback

/** In `limb.y`: the trunk, and then the fringe that hangs under it. */
const TRUNK = 8;
const FRINGE = 10;
/** Where its trunk begins, and the height of the middle of that. */
const LIP = 1.42;
const HELD = 0.12;

/** `live` is its stroke, its light, and how far its trunk is up. Its tail lies flat, and goes up and down. */
const graze: Frame = {
  fogScale: 0.7,
  head: `attribute vec3 live, move;\nvarying float skinPlain, skinPulse;\n${curl}\n${spine}\n${wings}`,
  normal: /* glsl */ `
    skinLight = live.y;
    skinPlain = 1.0 - smoothstep(0.0, 0.05, limb.x);
    skinPulse = live.y;
    float skinReach = step(${(TRUNK - 0.5).toFixed(1)}, limb.y) * (1.0 - step(${(TRUNK + 0.5).toFixed(1)}, limb.y));
    float skinS = position.z - ${LIP.toFixed(2)};
    float skinBend = 0.16 + 1.12 * live.z + 0.09 * sin(live.x * 0.8);
    float skinTilt = skinBend * skinS;
    if (skinReach > 0.5) {
      float skinC = cos(skinTilt), skinN = sin(skinTilt);
      objectNormal.zy = vec2(objectNormal.z * skinC - objectNormal.y * skinN, objectNormal.z * skinN + objectNormal.y * skinC);
    }
    skinSwim(clamp((${LIP.toFixed(2)} - position.z) / 3.62, 0.0, 1.0), ${LIP.toFixed(2)}, 3.62, 0.3, 2.1, 0.12, live.x * 0.5, move, vec2(0.0, 1.0));
    vec3 skinOpen = position;
    if (limb.x > 0.0 && limb.y < 1.5 && skinReach < 0.5) {
      // It rows with its paddles, the back pair after the front, and steers with them when it is slow.
      float skinRow = live.x - limb.y * 1.7 + 0.5 * (position.z - 0.6 + 1.22 * limb.y);
      float skinHard = 0.35 + 0.65 * min(1.0, move.z);
      vec2 skinOar = skinDown(skinRow);
      skinOpen = skinWing(position, vec2(0.3 - 0.04 * limb.y, -0.14), limb.x, 0.26 * skinHard * skinOar.x - 0.05,
        0.72 * skinHard * skinDown(skinRow - 0.95).x - 0.1 - 0.5 * sign(position.x) * move.x);
      skinOpen.z += limb.x * skinHard * (0.24 * skinOar.y - 0.2 * skinOar.x - 0.08);
      objectNormal = skinWinged(objectNormal);
    }
    objectNormal = skinTurned(objectNormal);
  `,
  position: /* glsl */ `
    transformed = skinOpen;
    if (limb.y > ${(FRINGE - 0.5).toFixed(1)}) {
      transformed.x += limb.x * (0.14 * sin(live.x * 0.7 + position.z * 3.0 - limb.x * 1.2) + 0.3 * move.x);
      transformed.z += limb.x * (0.12 * cos(live.x * 0.6 + position.z * 2.0 - limb.x) - 0.08 - 0.2 * move.z);
    } else if (skinReach > 0.5) {
      vec2 skinWay = skinCurl(skinS, 0.0, skinBend);
      float skinOff = position.y - ${HELD.toFixed(2)};
      transformed.z = ${LIP.toFixed(2)} + skinWay.x - skinOff * sin(skinTilt);
      transformed.y = ${HELD.toFixed(2)} + skinWay.y + skinOff * cos(skinTilt);
      // The end of it opens and closes on whatever it has found.
      transformed.x *= 1.0 + 0.4 * live.z * smoothstep(0.85, 1.0, limb.x) * sin(live.x * 3.0);
    }
    transformed = skinMid + skinTurned(transformed - vec3(0.0, 0.0, skinMid.z));
  `,
  shared: 'varying float skinPlain, skinPulse;',
  shine: /* glsl */ `
    // Two rows of lights along each side of it, the lower one smaller.
    float skinLine = skinPoint.y - 0.04 - 0.1 * sin(skinPoint.z * 1.5 + 0.6);
    float skinRow = length(vec2((fract(skinPoint.z * 3.4) - 0.5) / 3.4, skinLine));
    float skinRow2 = length(vec2((fract(skinPoint.z * 3.4 + 0.5) - 0.5) / 3.4, skinLine + 0.15));
    float skinLamps = smoothstep(0.042, 0.02, skinRow) + 0.25 * exp(-420.0 * skinRow * skinRow)
      + 0.7 * smoothstep(0.026, 0.012, skinRow2);
    skinShine += skinPlain * skinLamps * smoothstep(1.35, 1.15, skinPoint.z) * smoothstep(-1.75, -1.4, skinPoint.z)
      * smoothstep(0.08, 0.2, abs(skinPoint.x)) * 1.5 * skinPulse;
  `,
};

/** Eats a forest from below: a barrel of an animal, 3.4 m long, with a trunk that reaches up. */
function hangback(): BufferGeometry {
  // One line again, from the end of its trunk to its tail.
  const reach = 1.55;
  const rings = flowing(
    [
      ring(LIP + reach, 0.055, HELD - 0.05, HELD + 0.05),
      ring(LIP + reach - 0.03, 0.105, HELD - 0.095, HELD + 0.095),
      ring(LIP + reach - 0.16, 0.085, HELD - 0.08, HELD + 0.08),
      ring(LIP + 0.9, 0.08, HELD - 0.08, HELD + 0.08),
      ring(LIP + 0.4, 0.115, HELD - 0.115, HELD + 0.11),
      ring(LIP + 0.1, 0.17, HELD - 0.19, HELD + 0.15),
      ring(LIP - 0.12, 0.25, -0.17, 0.33),
      ring(1.0, 0.43, -0.36, 0.49),
      ring(0.6, 0.63, -0.56, 0.6),
      ring(0.1, 0.75, -0.67, 0.64),
      ring(-0.45, 0.7, -0.6, 0.59),
      ring(-0.95, 0.52, -0.42, 0.46),
      ring(-1.4, 0.32, -0.23, 0.31),
      ring(-1.75, 0.2, -0.11, 0.18),
      ring(-2.02, 0.15, -0.045, 0.09),
      ring(-2.2, 0.06, -0.02, 0.03),
    ],
    0.075,
  );
  const flesh = new Flesh().loft(
    rings,
    30,
    (_x, _y, z, around) => {
      const trunk = soft(z, LIP - 0.2, LIP + 0.3);
      // Broad bands over its back, that give out before they come to the belly.
      const band = soft(sin(z * 4.3 + 0.7), -0.3, 0.7) * soft(around, -0.25, 0.7);
      const back = dye(0x57766a, 0x5c4d78, band * 0.8);
      const side = dye(0xcbd6b6, back, soft(around, -0.75, 0.1));
      const folds = 0.5 + 0.5 * sin(z * 46);
      const nose = dye(0x4f6b5f, 0x3f574d, folds);
      const end = soft(z, LIP + reach - 0.2, LIP + reach - 0.06);
      return [dye(dye(side, nose, trunk), 0xf0c4d2, end), 0.5 * end];
    },
    (z) => (z > LIP ? [(z - LIP) / reach, TRUNK] : [0, 0]),
  );
  // Two pairs of broad paddles with round ends, and a level tail.
  flesh.grows(0.16);
  for (const side of [-1, 1]) {
    for (const [n, z, wide, long, inside] of [
      [0, 0.6, 0.56, 1.26, 0.3],
      [1, -0.62, 0.42, 0.96, 0.26],
    ] as const)
      flesh.blade(
        16,
        (u) => {
          const round = sqrt(max(0, 1 - max(0, (u - 0.62) / 0.38) ** 2));
          const middle = z - 0.62 * long * u ** 1.6;
          const half = wide * 0.5 * (0.02 + round) * (1 + 0.45 * exp(-u / 0.12) - 0.18 * u);
          const x = side * (inside + long * u);
          const y = -0.14 - 0.14 * u + 0.09 * sin(u * PI);
          return [
            [x, y, middle + half],
            [x, y, middle - half],
            0.1 * (1 - 0.72 * u) * (0.1 + 0.9 * round),
          ];
        },
        (u, chord) => [
          dye(0x4f6e60, 0xb4dcb0, soft(chord, 0.6, 1) * u),
          0.3 * u * soft(chord, 0.8, 1),
        ],
        (u) => [u, n],
      );
    flesh.blade(
      14,
      (u) => {
        const round = sqrt(max(0, 1 - max(0, (u - 0.45) / 0.55) ** 2));
        const x = side * (0.02 + 0.82 * u);
        const middle = -1.98 - 0.4 * u ** 1.7;
        const half = 0.2 * (0.03 + round) * (1 - 0.3 * u);
        return [
          [x, 0.02, middle + half],
          [x, 0.02, middle - half * 1.1],
          0.05 * (0.1 + 0.9 * round),
        ];
      },
      (u, chord) => [dye(0x587668, 0xb4dcb0, soft(chord, 0.55, 1) * soft(u, 0.1, 0.7))],
      () => [0, 0],
    );
    // What falls past its mouth is caught in this. It hangs from the line of its jaw.
    flesh.grows(0.05);
    for (let i = 0; i < 13; i++) {
      const t = i / 12;
      const z = 1.12 - 1.05 * t;
      const [x, y] = [side * (0.2 + 0.18 * sin(t * PI * 0.8)), -0.2 - 0.36 * sin(t * PI * 0.62)];
      const deep = 0.16 + 0.62 * sin(PI * (0.12 + 0.8 * t));
      flesh.tube(
        Array.from({ length: 9 }, (_, n): Triple => [
          x + side * 0.03 * sin((n / 8) * PI),
          y + 0.06 - ((deep + 0.06) * n) / 8,
          z - 0.05 * (n / 8) ** 2,
        ]),
        limbed(0.017, 0.35, 0.8),
        ...[6, FRINGE],
        (u) => [dye(0xbfc9a6, 0xe9f6d8, u), 0.45 * soft(u, 0.6, 1)],
      );
    }
    flesh.grows(0.16);
  }
  flesh.eye([0.29, 0.13, 1.13], 0.052, 0x6d8a7c, 0x1c2a26);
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
    // They do not come up all at once. Each has its own place in the order, and lets the last one start.
    float skinLate = limb.y > 9.5 ? fract(limb.y * 0.618034) : 0.0;
    skinUp = smoothstep(0.0, 1.0, skinUp * (1.0 + 0.4 * skinLate) - 0.4 * skinLate * (1.0 - skinUp));
    skinShut = smoothstep(0.0, 1.0, skinShut * 1.12 - 0.12 * skinLate);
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
  // Its mantle comes up out of the bed and turns in over the lip, down to its mouth.
  const line = flowing(
    (
      [
        [0.0, 0.03],
        [0.02, 0.3],
        [0.12, 0.52],
        [0.27, 0.68],
        [0.36, 0.8],
        [0.34, 0.93],
        [0.2, 1.1],
        [0.04, 1.36],
        [-0.08, 1.7],
        [-0.4, 2.0],
      ] as const
    ).map(([y, half]) => ring(y, half, 0, 0)),
    0.055,
  );
  const flesh = new Flesh().turned(
    line.map(({ z, half }) => [z, half] as const),
    72,
    (x, y, z) => {
      const out = sqrt(x * x + z * z);
      const inside = 1 - soft(out, 0.5, 0.78);
      const lip = bump(out, 0.8, 0.15) * soft(y, 0.1, 0.3);
      const mantle = dye(0x3d473e, 0x5a6552, soft(y, -0.05, 0.3));
      return [dye(dye(mantle, 0x99667a, lip), 0x3a0c18, inside), 0.1 * lip + 0.45 * inside];
    },
    { lobes: FINGERS, depth: 0.045 },
  );
  flesh.grows(0.14);
  for (let i = 0; i < FINGERS; i++) {
    const a = (i / FINGERS) * TURN;
    const [c, s] = [cos(a), sin(a)];
    flesh.tube(
      Array.from({ length: 30 }, (_, n): Triple => {
        const r = ROOT - 0.16 + ((FINGER + 0.16) * n) / 29;
        return [c * r, 0.12, s * r];
      }),
      (t) =>
        0.135 * (1 - t) ** 0.62 * (1 + 0.55 * exp(-t / 0.09)) +
        0.011 * bump((t * 5.5) % 1, 0.5, 0.2) +
        0.004,
      ...[12, 10 + i],
      (t) => {
        // From above it could be weed. The lights at its joints are another matter.
        const joint = bump((t * 5.5) % 1, 0.5, 0.17) * (1 - soft(t, 0.8, 0.95));
        const weed = dye(0x4c5a44, 0xb26c7c, soft(t, 0.55, 1));
        return [dye(weed, 0x93a06a, joint), 0.08 + 0.85 * joint];
      },
    );
  }
  // The stalk is no thicker than a finger, and widens into the lamp at the end of it.
  const top = LAMP + 0.24;
  flesh.grows(0.06).tube(
    Array.from({ length: 44 }, (_, n): Triple => {
      const t = (n / 43) ** 0.62;
      return [0, 0.02 + (top - 0.02) * t, 0];
    }),
    (t) => {
      const y = 0.02 + (top - 0.02) * t ** 0.62;
      const lamp = min(1, max(0, (y - LAMP + 0.42) / 0.66));
      const stalk = 0.026 + 0.03 * (1 - y / LAMP) + 0.05 * exp(-y / 0.09);
      return max(stalk * (1 - lamp ** 3), 0.215 * sin(PI * lamp ** 1.45) ** 0.85) + 0.002;
    },
    ...[18, STALK],
    (t) => {
      const lamp = soft(0.02 + (top - 0.02) * t ** 0.62, LAMP - 0.34, LAMP - 0.05);
      return [dye(0x56664f, 0xeafff0, lamp), 0.08 * t + 1.45 * lamp];
    },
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
      if (mod(limb.y, 3.0) > 0.5 && mod(limb.y, 3.0) < 1.5) {
        // The middle pair are its oars. They sweep back together, and are lifted on their way forward.
        float skinSweep = (position.x < 0.0 ? -1.0 : 1.0) * (1.15 * live.z - 0.3) * limb.x;
        float skinC = cos(skinSweep), skinN = sin(skinSweep);
        transformed.xz = vec2(transformed.x * skinC + transformed.z * skinN, transformed.z * skinC - transformed.x * skinN);
        transformed.xz *= 1.0 + 0.25 * live.z * limb.x;
        transformed.y += 0.28 * limb.x * live.z * (1.0 - live.z) * (1.0 - live.z);
      } else {
        // The others only slide, and are pushed out wide by the weight that comes down on them.
        transformed.xz *= 1.0 + 0.16 * live.z * limb.x;
        transformed.z += 0.05 * live.z * limb.x;
      }
    }
    transformed.y -= (1.0 - limb.x) * (0.075 * live.z - 0.02 + 0.014 * sin(live.x + limb.y));
    // Its nose comes up as it is pushed on.
    transformed.y += (1.0 - limb.x) * position.z * 0.16 * live.z;
  `,
};

/** Stands on six wide feet on the skin of the brine. Not quite a metre across. */
function saltskate(): BufferGeometry {
  const flesh = new Flesh().loft(
    flowing(
      [
        ring(0.25, 0.004, 0.208, 0.214),
        ring(0.235, 0.024, 0.19, 0.232),
        ring(0.17, 0.05, 0.172, 0.254),
        ring(0.07, 0.066, 0.16, 0.268),
        ring(-0.05, 0.06, 0.163, 0.264),
        ring(-0.17, 0.036, 0.178, 0.248),
        ring(-0.28, 0.016, 0.195, 0.23),
        ring(-0.36, 0.003, 0.208, 0.214),
      ],
      0.02,
    ),
    18,
    (_x, _y, z, around) => {
      const back = dye(0xc65a34, 0xefb48e, 0.5 + 0.5 * sin(z * 52));
      const line = soft(around, 0.72, 0.98) * soft(z, -0.3, 0.1);
      return [dye(0xf6e8d0, dye(back, 0xffe2bc, line), soft(around, -0.5, 0.3)), 0.1 + 0.7 * line];
    },
  );
  for (let i = 0; i < 6; i++) {
    const a = 0.5 + (i % 3) * 1.07;
    const side = i < 3 ? 1 : -1;
    const [c, s] = [sin(a) * side, cos(a)];
    flesh.grows(0.022).tube(
      bent(
        [c * 0.02, 0.212, 0.35 * s * 0.13 + 0.01],
        [c * 0.34, 0.47, s * 0.34],
        [c * 0.5, 0.012, s * 0.5],
        18,
      ),
      (t) => 0.0125 * (1 - 0.45 * t + 0.9 * exp(-t / 0.06)) + 0.016 * soft(t, 0.93, 1),
      ...[9, i],
      (t) => [dye(0xb4613f, 0x8a4630, soft(t, 0, 0.3))],
    );
    // A foot as thin as a leaf, that the leg spreads out into.
    flesh.grows(0).patch(
      6,
      18,
      (u, v) => {
        const round = v * TURN;
        const r = 0.012 + 0.066 * u;
        return [c * 0.5 + sin(round) * r, 0.02 * (1 - u) ** 2.2 + 0.004, s * 0.5 + cos(round) * r];
      },
      (u) => [dye(0x8a4630, 0xfff2dc, soft(u, 0.05, 0.75)), 0.75 * soft(u, 0.3, 0.9)],
      { closed: true, limb: () => [1, i] },
    );
  }
  flesh.eye([0.03, 0.224, 0.178], 0.0125, 0xd8875f, 0x40201a);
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
  const limb = [0, HEAD] as const;
  const RIBS = 13;
  // A horn: from the rim of the dish it draws in to a neck, and that is the body. Further back it
  // runs out into a tail.
  const flesh = new Flesh().patch(
    26,
    78,
    (u, v) => {
      const a = v * TURN;
      const dish = 1 - soft(u, 0, 0.4);
      const flare = dish ** 1.55;
      const body = 0.105 * bump(u, 0.52, 0.15) + 0.05 * (1 - soft(u, 0.45, 1)) + 0.002;
      const lobe = 1 + 0.075 * dish ** 1.2 * cos(RIBS * a);
      const r = (0.47 * flare + body) * lobe;
      const z = 0.38 - 0.46 * soft(u, 0, 0.42) - 0.98 * max(0, u - 0.28);
      return [cos(a) * r * 1.1, NECK + sin(a) * r * 0.95 - 0.09 * soft(u, 0.6, 1), z];
    },
    (u, v) => {
      const rib = 0.5 + 0.5 * cos(RIBS * v * TURN);
      const dish = 1 - soft(u, 0.02, 0.36);
      const rim = 1 - soft(u, 0, 0.07);
      const flesh = dye(0xeceee8, 0xb4bcc0, soft(u, 0.55, 1));
      return [
        dye(dye(flesh, 0xcdd5dc, dish * (1 - rib) * 0.8), 0xffffff, rim),
        0.05 + dish * (0.1 + 0.22 * rib) + rim * (0.25 + 1.1 * rib ** 2),
      ];
    },
    { closed: true, limb: () => limb },
  );
  // The inside of the dish, darker the further in, down to what it hears with.
  flesh.patch(
    12,
    78,
    (u, v) => {
      const a = v * TURN;
      const deep = 0.33 * u;
      const dish = 1 - soft(deep, 0, 0.4);
      const r = 0.47 * dish ** 1.55 * (1 + 0.075 * dish ** 1.2 * cos(RIBS * a)) - 0.004 * u;
      const close = 1 - soft(u, 0.82, 1);
      return [
        cos(a) * r * 1.1 * close,
        NECK + sin(a) * r * 0.95 * close,
        0.383 - 0.46 * soft(deep, 0, 0.42) - 0.98 * max(0, deep - 0.28),
      ];
    },
    (u, v) => {
      const rib = 0.5 + 0.5 * cos(RIBS * v * TURN);
      const rim = 1 - soft(u, 0, 0.16);
      const lining = dye(0xdde4e8, 0x4d5f70, soft(u, 0.1, 0.85));
      return [
        dye(dye(lining, 0xb9c6d2, (1 - rib) * 0.6 * (1 - u)), 0xffffff, rim),
        (1 - u) * (0.1 + 0.25 * rib) + rim * (0.25 + 1.1 * rib ** 2) + 0.7 * soft(u, 0.86, 1),
      ];
    },
    { closed: true, limb: () => limb },
  );
  flesh.grows(0.07);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TURN + PI;
    const [c, s] = [sin(a), cos(a)];
    flesh.tube(
      [
        ...bent(
          [c * 0.015, NECK - 0.02, s * 0.06 - 0.14],
          [c * 0.66, NECK * 0.84, s * 0.66 - 0.05],
          [c * 0.52, 0, s * 0.52],
          26,
        ),
        [c * 0.522, -0.16, s * 0.522],
        [c * 0.523, -0.34, s * 0.523],
      ],
      (t) => 0.03 * (1 - 0.5 * t + 0.95 * exp(-t / 0.05)) + 0.011 * bump(t, 0.4, 0.045),
      ...[10, i],
      (t) => [dye(0xe8eae6, 0x858b90, soft(t, 0.66, 1)), 0.03 + 0.6 * bump(t, 0.4, 0.04)],
    );
  }
  return flesh.build();
}

export const thin = () => {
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
      frame: { ...swim(0.7, 1.5, 0.2, 7.2, { head: 0.45 }), fogScale: 0.6 },
      ...{ marks: 16, depth: 0.2, glow: 0xcfeaff },
    },
  },
  climbs_sand: {
    name: 'deep-comber',
    body: comber,
    hide: {
      name: 'comber',
      frame: {
        ...tread({ stride: 0.13, step: 0.07, raise: 0.2, tip: 0, dim: 0.5, lit: 0.4 }),
        // One line for each time that it has grown, closer and closer towards the rim.
        tone: /* glsl */ `
          float skinAge = length(skinPoint.xz + vec2(0.0, 0.06));
          float skinYear = smoothstep(0.35, 0.95, sin(skinAge * skinAge * 210.0 + 0.8 * sin(skinAge * 31.0)));
          diffuseColor.rgb *= 1.0 - 0.22 * skinYear * smoothstep(0.08, 0.2, skinAge) * smoothstep(0.1, 0.13, skinPoint.y) * step(skinAge, 0.62);
        `,
      },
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
        ...tread({
          ...{ stride: 0.5, step: 0.3, raise: 0.3, tip: 0.05 },
          ...{ dim: 0.16, lit: 1.25, round: true, tail: -1.5 },
        }),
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
