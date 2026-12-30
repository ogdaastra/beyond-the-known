import { Float32BufferAttribute, type BufferGeometry } from 'three';
import type { Vec3 } from '../contracts';
import { thin } from './deep-bodies';
import { bump, dye, Flesh, rounded, soft, type Ring } from './flesh';
import type { Look } from './herd';
import type { Point } from './round';
import { spine, wings, type Frame } from './skin';

type Triple = readonly [number, number, number];
const { abs, cos, exp, hypot, max, min, PI, sin, sqrt } = Math;
const TURN = PI * 2;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** The same thing on a hatchling, and on one that has grown up. */
type Ages<T> = readonly [young: T, grown: T];
const aged = ([a, b]: Ages<Triple>, t: number): Triple => [
  mix(a[0], b[0], t),
  mix(a[1], b[1], t),
  mix(a[2], b[2], t),
];

/** In `limb.y`, what each part of it is. All from the ears on belong to its head. */
const [FLIPPER, PADDLE, FLUKE, EAR, LID, EYE] = [1, 2, 3, 4, 5, 6] as const;

/*
 * Both ages are drawn in the size of a grown one, five metres long with its nose at +Z, and the
 * hatchling is that much smaller when it is shown. Every point goes from one to the other in a straight
 * line, so that nobody ever sees it change.
 */
const NOSE = 2;
/** From nose to the end of its tail, in metres: how large it is drawn when it hatches, and at the end. */
const HATCHED = 0.34;
export const LENGTH = 5;

/** Where its parts are rooted on the left. The right is the mirror of it. */
const SHOULDER: Ages<Triple> = [
  [0.46, -0.26, 0.2],
  [0.44, -0.24, 0.42],
];
const HIP: Ages<Triple> = [
  [0.33, -0.2, -0.86],
  [0.34, -0.2, -1.12],
];
const NAPE: Ages<Triple> = [
  [0.4, 0.42, 0.98],
  [0.25, 0.2, 1.06],
];
const SOCKET: Ages<Triple> = [
  [0.36, 0.08, 1.56],
  [0.262, 0.04, 1.54],
];
const BALL: Ages<number> = [0.232, 0.118];
/** The way that the left eye looks. */
const LOOKS: Triple = [0.74, 0.12, 0.66];

/** Top of its head, where a hand is laid, and where a stroke from there ends: along its nose and up. */
const CROWN: Ages<Triple> = [
  [0, 0.66, 1.3],
  [0, 0.34, 1.42],
];
const NECK: Ages<Triple> = [
  [0, 0.58, 0.7],
  [0, 0.33, 0.92],
];

/** How its body goes up and down when it swims. In numbers here and in the skin, for whoever rides on it. */
const SWIM = { length: 4.7, swing: 0.62, waves: 1.25, head: 0.035 } as const;

/** Metres that it is long from nose to tail, by how far it has grown from 0 to 1. */
export const lengthAt = (grown: number): number =>
  HATCHED + (LENGTH - HATCHED) * min(1, max(0, grown)) ** 1.3;
/** The same, as the size that it is drawn at. */
export const sizeAt = (grown: number): number => lengthAt(grown) / LENGTH;

const trunk: Ages<readonly (readonly [z: number, half: number, low: number, high: number])[]> = [
  [
    [2.0, 0.03, -0.17, -0.08],
    [1.965, 0.2, -0.3, 0.1],
    [1.83, 0.4, -0.43, 0.33],
    [1.52, 0.57, -0.52, 0.56],
    [1.12, 0.62, -0.54, 0.66],
    [0.74, 0.55, -0.5, 0.58],
    [0.42, 0.5, -0.49, 0.46],
    [0.06, 0.56, -0.56, 0.44],
    [-0.32, 0.59, -0.58, 0.46],
    [-0.74, 0.52, -0.5, 0.42],
    [-1.1, 0.39, -0.37, 0.34],
    [-1.44, 0.25, -0.23, 0.24],
    [-1.74, 0.15, -0.12, 0.15],
    [-1.98, 0.09, -0.06, 0.08],
    [-2.08, 0.03, -0.02, 0.03],
  ],
  [
    [2.0, 0.03, -0.13, -0.05],
    [1.96, 0.15, -0.21, 0.05],
    [1.81, 0.27, -0.28, 0.16],
    [1.55, 0.355, -0.32, 0.26],
    [1.25, 0.37, -0.33, 0.32],
    [0.95, 0.36, -0.36, 0.33],
    [0.6, 0.44, -0.43, 0.36],
    [0.2, 0.57, -0.51, 0.41],
    [-0.25, 0.62, -0.55, 0.4],
    [-0.75, 0.57, -0.51, 0.39],
    [-1.25, 0.42, -0.38, 0.33],
    [-1.75, 0.26, -0.23, 0.23],
    [-2.2, 0.15, -0.12, 0.13],
    [-2.52, 0.085, -0.055, 0.07],
    [-2.68, 0.03, -0.02, 0.03],
  ],
];

/** Rings on one smooth line through its trunk, as many at every age. */
function rings(age: number, each: number): Ring[] {
  const at = trunk[0].map((one, i) => {
    const old = trunk[1][i] ?? one;
    return [0, 1, 2, 3].map((k) => mix(one[k] ?? 0, old[k] ?? 0, age));
  });
  const line: Ring[] = [];
  for (let i = 0; i + 1 < at.length; i++)
    for (let n = 0; n < each; n++) {
      const t = n / each;
      const v = (k: number) => {
        const of = (j: number, or: number) => at[j]?.[k] ?? or;
        const [b, c] = [of(i, 0), of(i + 1, 0)];
        const [a, d] = [of(i - 1, b), of(i + 2, c)];
        return (
          0.5 *
          (2 * b +
            (c - a) * t +
            (2 * a - 5 * b + 4 * c - d) * t * t +
            (3 * b - a - 3 * c + d) * t * t * t)
        );
      };
      line.push({ z: v(0), half: max(0.012, v(1)), low: v(2), high: v(3), square: 2.15 });
    }
  const [z = 0, half = 0, low = 0, high = 0] = at.at(-1) ?? [];
  line.push({ z, half, low, high });
  return line;
}

const [INK, PLUM, CREAM, APRICOT] = [0x2c2f4a, 0x59517a, 0xf0e2ca, 0xff9d62] as const;

/** A rounded blade like `Flesh.leaf`, with its outside out, so that it grows from a trunk without a dark join. */
function petal(
  flesh: Flesh,
  steps: number,
  line: (along: number) => readonly [middle: Triple, wide: Triple, thick: Triple],
  skin: (along: number, chord: number) => readonly [tint: number, glow?: number],
  limb: (along: number) => readonly [along: number, part: number] = () => [0, 0],
  sides = 12,
): void {
  // Closer together towards the tip, so that it comes out round.
  const row = (u: number) => 1 - (1 - u) ** 1.7;
  const [[a, [wx, wy, wz], [tx, ty, tz]], [b]] = [line(0.4), line(0.6)];
  const way =
    (wy * tz - wz * ty) * (b[0] - a[0]) +
    (wz * tx - wx * tz) * (b[1] - a[1]) +
    (wx * ty - wy * tx) * (b[2] - a[2]);
  flesh.patch(
    steps,
    sides,
    (u, v) => {
      const angle = -Math.sign(way) * v * TURN;
      const [c, d] = [cos(angle), sin(angle)];
      const [middle, wide, thick] = line(row(u));
      const at = (k: 0 | 1 | 2) => middle[k] + wide[k] * c + thick[k] * d;
      return [at(0), at(1), at(2)];
    },
    (u, v) => skin(row(u), cos(v * TURN)),
    { closed: true, limb: (u) => limb(row(u)) },
  );
}

/** One of them at an age from 0, just hatched, to 1. Every age has the same points in the same order. */
function bodyAt(age: number): BufferGeometry {
  const line = rings(age, 5);
  const flesh = new Flesh().loft(line, 40, (x, _y, z, around) => {
    const back = dye(PLUM, INK, soft(around, 0.05, 0.9));
    const side = dye(CREAM, back, soft(around + 0.1 * sin(z * 5), -0.42, 0.1));
    // A pale chin and cheeks, and a dark stripe down over its brow to the end of its nose.
    const cheek = soft(z, 1.1, 1.5) * soft(-around, -0.5, 0) * (1 - 0.6 * bump(x, 0, 0.06));
    return [dye(side, CREAM, 0.9 * cheek), 1];
  });
  /** Its skin on top, where something is set on its back. */
  const top = (z: number): number => {
    const n = line.findIndex((ring) => ring.z <= z);
    const [a, b] = [line[max(0, n - 1)], line[max(0, n)]];
    if (!a || !b) return 0;
    return mix(a.high, b.high, min(1, max(0, (a.z - z) / max(1e-6, a.z - b.z))));
  };
  // Two soft ridges along its back. Its own mother has something to hold on to there.
  flesh.grows(0.12);
  for (const side of [-1, 1])
    petal(
      flesh,
      16,
      (u) => {
        const z = mix(0.72, -0.86, u);
        const full = sqrt(max(0, sin(PI * min(1, 0.06 + 0.94 * u)))) * rounded(u, 0.9);
        const x = 0.19 + 0.05 * sin(PI * u);
        return [
          [side * x, top(z) - 0.045, z],
          [-0.062 * full * mix(0.5, 1, age) - 0.002, 0, 0],
          [0, (0.085 * full + 0.002) * mix(0.55, 1, age), 0],
        ];
      },
      (u) => [dye(PLUM, APRICOT, 0.12 + 0.3 * sin(PI * u) ** 2), 1],
      undefined,
      12,
    );
  flesh.grows(0.1);
  const fin = (
    [x, y, z]: Triple,
    part: number,
    steps: number,
    long: number,
    shape: (u: number) => readonly [half: number, back: number, thick: number],
    tint: (u: number, chord: number) => readonly [number, number?],
  ) => {
    for (const side of [-1, 1])
      petal(
        flesh,
        steps,
        (u) => {
          const [half, back, thick] = shape(u);
          return [
            [side * (x + long * u), y, z - back],
            [0, 0, half + 0.001],
            [0, thick + 0.001, 0],
          ];
        },
        tint,
        (u) => [max(0.001, u), part],
        14,
      );
  };
  const edged = (u: number, chord: number): readonly [number, number?] => [
    dye(
      dye(INK, PLUM, 0.6 * (1 - u)),
      APRICOT,
      0.85 * soft(-chord, 0.35, 0.95) * soft(u, 0.15, 0.6),
    ),
    0.5,
  ];
  // Wings to fly through the water with. On a hatchling they are two mittens.
  fin(
    aged(SHOULDER, age),
    FLIPPER,
    18,
    mix(0.8, 1.7, age),
    (u) => [
      (mix(0.2, 0.3, age) + mix(0.14, 0.12, age) * sin(PI * min(1, 0.1 + 0.8 * u)) - mix(0.02, 0.2, age) * u) * // prettier-ignore
        rounded(u, mix(0.55, 0.82, age)),
      mix(0.12, 0.62, age) * u * u,
      mix(0.075, 0.07, age) * (1 - 0.72 * u) * rounded(u, 0.9),
    ],
    edged,
  );
  fin(
    aged(HIP, age),
    PADDLE,
    12,
    mix(0.4, 0.72, age),
    (u) => [
      (0.15 + 0.05 * sin(PI * u) - 0.05 * age * u) * rounded(u, 0.6),
      mix(0.14, 0.34, age) * u,
      0.045 * (1 - 0.6 * u) * rounded(u, 0.85),
    ],
    edged,
  );
  const stock = mix(-1.94, -2.52, age);
  fin(
    [0.01, 0, stock],
    FLUKE,
    16,
    mix(0.52, 1.02, age),
    (u) => [
      (mix(0.15, 0.16, age) + 0.14 * sin(PI * min(1, u * 1.1)) - 0.06 * u) * rounded(u, 0.7),
      0.06 + mix(0.12, 0.42, age) * u ** 1.4,
      0.05 * (1 - 0.7 * u) * rounded(u, 0.85),
    ],
    edged,
  );
  // Ears, or something that does as well. They say what it thinks.
  fin(
    aged(NAPE, age),
    EAR,
    14,
    mix(0.74, 0.62, age),
    (u) => [
      (mix(0.09, 0.05, age) + mix(0.17, 0.1, age) * sin(PI * min(1, u * 1.02) ** 0.8)) *
        rounded(u, 0.62),
      0.03 * u,
      mix(0.05, 0.034, age) * (1 - 0.5 * u) * rounded(u, 0.85),
    ],
    (u, chord) => [
      dye(dye(PLUM, INK, 0.4 * u), APRICOT, 0.9 * soft(u, 0.1, 0.95) * (0.55 + 0.45 * abs(chord))),
      0.7,
    ],
  );
  flesh.grows(0);
  const [ex, ey, ez] = aged(SOCKET, age);
  const ball = mix(...BALL, age);
  for (const side of [-1, 1]) {
    const long = hypot(...LOOKS);
    const [ox, oy, oz] = [(side * LOOKS[0]) / long, LOOKS[1] / long, LOOKS[2] / long];
    const flat = hypot(ox, oz);
    const [ax, az] = [oz / flat, -ox / flat];
    const [ux, uy, uz] = [oy * az, oz * ax - ox * az, -oy * ax];
    for (const [size, deep, part] of [
      [ball, PI * 0.6, EYE],
      [ball * 1.05, PI * 0.54, LID],
    ] as const)
      flesh.patch(
        10,
        22,
        (u, v) => {
          const [off, a] = [u * deep, v * TURN];
          const [h, up, out] = [
            sin(off) * cos(a) * size,
            sin(off) * sin(a) * size,
            cos(off) * size,
          ];
          return [
            side * ex + ax * h + ux * up + ox * out,
            ey + uy * up + oy * out,
            ez + az * h + uz * up + oz * out,
          ];
        },
        () => [part === EYE ? 0x0a0b0d : PLUM],
        { closed: true, limb: () => [0.001, part] },
      );
  }
  return flesh.build();
}

/** A grown one, which knows what it looked like on the day that it hatched. */
export function piggyback(): BufferGeometry {
  const [young, grown] = [bodyAt(0), bodyAt(1)];
  for (const [name, from] of [
    ['young', 'position'],
    ['youngFace', 'normal'],
  ] as const)
    grown.setAttribute(name, young.getAttribute(from).clone());
  young.dispose();
  return grown;
}

/** Its skin at an age, in the metres that it has then. For whoever wants to hold on to it. */
export function skinOf(shape: BufferGeometry, grown: number): BufferGeometry {
  const skin = shape.clone();
  const [position, young] = [shape.getAttribute('position'), shape.getAttribute('young')];
  const size = sizeAt(grown);
  const at = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i++)
    for (const k of [0, 1, 2])
      at[i * 3 + k] = size * mix(young.getComponent(i, k), position.getComponent(i, k), grown);
  skin.setAttribute('position', new Float32BufferAttribute(at, 3));
  return skin;
}

const vec = (v: Triple) => `vec3(${v.map((n) => n.toFixed(4)).join(', ')})`;
const at = ([a, b]: Ages<Triple>) => `mix(${vec(a)}, ${vec(b)}, live.z)`;
const is = (part: number) => `abs(limb.y - ${part.toFixed(1)}) < 0.5`;

/**
 * `live` is its stroke, its light, and how far it has grown. `mien` is how far its eyes are shut, how
 * its ears stand from -1, laid back, to 1, and a number that is its own. `face` is how far its head is
 * turned to its left, up, and over to one side. While it is held or lies somewhere, `move.z` is below
 * 0: it has drawn in its flippers and its tail.
 */
const flight: Frame = {
  fogScale: 0.75,
  head: /* glsl */ `
    attribute vec3 live, move, mien, face, young, youngFace;
    varying vec4 skinEye;
    varying vec3 skinOwn;
    ${spine}
    ${wings}
    mat3 skinNod(vec3 by) {
      vec3 c = cos(by), s = sin(by);
      mat3 yaw = mat3(c.x, 0.0, -s.x, 0.0, 1.0, 0.0, s.x, 0.0, c.x);
      mat3 pitch = mat3(1.0, 0.0, 0.0, 0.0, c.y, -s.y, 0.0, s.y, c.y);
      mat3 tilt = mat3(c.z, s.z, 0.0, -s.z, c.z, 0.0, 0.0, 0.0, 1.0);
      return yaw * pitch * tilt;
    }
    // Turns something that was made lying along +x to lie along \`way\`, with its front edge \`edge\`.
    mat3 skinAim(vec3 way, vec3 edge) {
      vec3 x = normalize(way);
      vec3 z = normalize(edge - x * dot(edge, x));
      return mat3(x, cross(z, x), z);
    }
  `,
  normal: /* glsl */ `
    float skinAge = live.z;
    vec3 skinOpen = mix(young, position, skinAge);
    objectNormal = normalize(mix(youngFace, normal, skinAge));
    skinLight = live.y;
    skinOwn = vec3(mien.z, skinAge, 0.55 + 0.45 * sin(skinTime * 2.2 + position.z * 1.9));
    skinEye = vec4(clamp(mien.x, 0.0, 1.0), 0.0, 0.0, limb.y < 0.5 ? -1.0 : 0.0);
    float skinSide = position.x < 0.0 ? -1.0 : 1.0;
    vec3 skinFlip = vec3(skinSide, 1.0, 1.0);
    float skinWorks = max(0.0, move.z), skinTuck = max(0.0, -move.z);
    vec3 skinMove = vec3(move.xy, skinWorks);
    float skinHead = smoothstep(mix(0.2, 0.62, skinAge), mix(0.85, 1.2, skinAge), skinOpen.z);
    float skinFrom = skinOpen.z;
    if (${is(FLIPPER)} || ${is(PADDLE)}) {
      bool skinFore = ${is(FLIPPER)};
      vec3 skinRoot = skinFore ? ${at(SHOULDER)} : ${at(HIP)};
      float skinRow = live.x * 0.5 + (skinFore ? 0.0 : 0.9);
      // It flies with the front pair, and holds them out to the side when it glides. The hind pair steers.
      float skinHard = (skinFore ? 0.2 + 0.8 * skinWorks : 0.12 + 0.3 * skinWorks) * (1.0 - skinTuck);
      vec2 skinOar = skinDown(skinRow), skinLate = skinDown(skinRow - 0.9);
      float skinLeans = -1.1 * skinSide * move.x * (skinFore ? 0.35 : 0.2);
      // A small one paddles, and has to do it more often.
      float skinHigh = mix(0.75, 0.62, skinAge);
      float skinRootLean = -0.16 + skinHigh * skinHard * skinOar.x + skinLeans;
      float skinTipLean = -0.22 + 1.45 * skinHigh * skinHard * skinLate.x + skinLeans;
      vec3 skinArm = skinOpen * skinFlip - skinRoot;
      // Its front edge goes down on the way down, and up again on the way up.
      float skinTwist = 0.5 * skinHard * (skinLate.y * 1.6 - 0.35) * limb.x;
      float c = cos(skinTwist), s = sin(skinTwist);
      skinArm.yz = vec2(c * skinArm.y + s * skinArm.z, c * skinArm.z - s * skinArm.y);
      vec3 skinWay = objectNormal * skinFlip;
      skinWay.yz = vec2(c * skinWay.y + s * skinWay.z, c * skinWay.z - s * skinWay.y);
      vec3 skinOut = skinWing(vec3(skinArm.x, skinArm.y, skinArm.z), vec2(0.0), limb.x, skinRootLean, skinTipLean);
      skinOut.z += limb.x * skinHard * (0.34 * skinLate.y - 0.12) * (skinFore ? 1.0 : 0.5);
      skinWay = skinWinged(skinWay);
      if (skinTuck > 0.0) {
        // Folded: down along its sides, and under its chin when it is very small.
        mat3 skinTo = skinAim(skinFore ? vec3(0.18, -0.55, mix(0.5, -0.8, skinAge)) : vec3(0.35, -0.3, -0.9), vec3(0.75, 0.1, skinFore ? 0.35 : 0.2));
        skinOut = mix(skinOut, skinTo * (skinArm * vec3(0.86, 1.0, 0.9)), skinTuck);
        skinWay = normalize(mix(skinWay, skinTo * (objectNormal * skinFlip), skinTuck));
      }
      skinOpen = (skinRoot + skinOut) * skinFlip;
      objectNormal = skinWay * skinFlip;
      skinHead = 0.0;
      skinFrom = skinRoot.z;
    } else if (${is(EAR)}) {
      vec3 skinRoot = ${at(NAPE)};
      float skinPerk = clamp(0.5 + 0.5 * mien.y - 0.5 * max(0.0, skinWorks - 0.35), 0.0, 1.0);
      float skinUp = clamp(skinPerk * (1.4 - 0.4 * limb.x), 0.0, 1.0);
      vec3 skinWay = mix(vec3(0.5, 0.02, -0.95), vec3(0.95, 0.72, -0.1), skinUp);
      // On a small one they are too large, and hang over at the ends.
      skinWay.y -= (1.0 - skinAge) * limb.x * limb.x * (0.75 - 0.25 * skinUp);
      skinWay.xy += 0.09 * limb.x * sin(skinTime * 1.7 + skinSide - 1.4 * limb.x)
        + 0.14 * limb.x * skinWorks * sin(live.x - 1.5 * limb.x);
      mat3 skinTo = skinAim(skinWay, mix(vec3(0.6, 0.35, 0.6), vec3(-0.45, 0.6, 0.6), skinUp));
      skinOpen = (skinRoot + skinTo * (skinOpen * skinFlip - skinRoot)) * skinFlip;
      objectNormal = (skinTo * (objectNormal * skinFlip)) * skinFlip;
      skinHead = 1.0;
    } else if (${is(LID)} || ${is(EYE)}) {
      vec3 skinOut = normalize(${vec(LOOKS)}) * skinFlip;
      vec3 skinAcross = normalize(vec3(skinOut.z, 0.0, -skinOut.x));
      vec3 skinOver = cross(skinOut, skinAcross);
      vec3 skinRoot = ${at(SOCKET)} * skinFlip;
      vec3 skinBall = skinOpen - skinRoot;
      float skinSized = mix(${BALL[0].toFixed(4)}, ${BALL[1].toFixed(4)}, skinAge);
      skinEye = vec4(vec3(dot(skinBall, skinAcross), dot(skinBall, skinOver), dot(skinBall, skinOut)) / skinSized, ${is(EYE)} ? 2.0 : 1.0);
      if (${is(LID)}) {
        // The lid is made shut. Open, it is rolled up under the brow.
        float skinRoll = 2.3 * (1.0 - mien.x);
        float c = cos(skinRoll), s = sin(skinRoll);
        skinBall *= mix(0.9, 1.0, smoothstep(0.0, 0.3, mien.x));
        vec2 skinAt = vec2(dot(skinBall, skinOver), dot(skinBall, skinOut));
        vec2 skinTo = vec2(dot(objectNormal, skinOver), dot(objectNormal, skinOut));
        skinOpen = skinRoot + skinAcross * dot(skinBall, skinAcross)
          + skinOver * (skinAt.x * c + skinAt.y * s) + skinOut * (skinAt.y * c - skinAt.x * s);
        objectNormal = skinAcross * dot(objectNormal, skinAcross)
          + skinOver * (skinTo.x * c + skinTo.y * s) + skinOut * (skinTo.y * c - skinTo.x * s);
      }
      skinHead = 1.0;
    }
    if (skinHead > 0.0) {
      vec3 skinNeck = vec3(0.0, 0.0, mix(0.55, 0.95, skinAge));
      mat3 skinBy = skinNod(face * skinHead);
      skinOpen = skinNeck + skinBy * (skinOpen - skinNeck);
      objectNormal = skinBy * objectNormal;
    }
    // Its tail goes up and down, and curls in under it when it is held.
    skinMove.y -= 1.5 * skinTuck * smoothstep(-0.4, -1.6, skinFrom);
    skinSwim(clamp((${NOSE.toFixed(1)} - skinFrom) / ${SWIM.length.toFixed(3)}, 0.0, 1.0), ${NOSE.toFixed(1)}, ${SWIM.length.toFixed(3)}, ${SWIM.swing.toFixed(3)} * (1.0 - skinTuck), ${SWIM.waves.toFixed(3)}, ${SWIM.head.toFixed(3)}, live.x, skinMove, vec2(0.0, 1.0));
    objectNormal = skinTurned(objectNormal);
  `,
  position: /* glsl */ `
    // It is always growing, so its size does not tell it from another.
    skinSelf = vec2(0.0);
    transformed = skinOpen;
    // It breathes. A small one does so more often, and more of it does.
    if (limb.y < 0.5) {
      float skinLung = sin(skinTime * mix(2.6, 1.1, skinAge)) * exp(-pow((position.z + 0.1) / 0.6, 2.0));
      transformed.x *= 1.0 + mix(0.05, 0.02, skinAge) * skinLung;
      if (transformed.y < 0.0) transformed.y *= 1.0 + mix(0.06, 0.03, skinAge) * skinLung;
    }
    if (${is(FLUKE)}) transformed.y += 0.2 * limb.x * limb.x * sin(live.x - 2.3) * skinWorks;
    transformed = skinMid + skinTurned(transformed - vec3(0.0, 0.0, skinMid.z));
  `,
  shared: 'varying vec4 skinEye; varying vec3 skinOwn;',
  tone: /* glsl */ `
    float skinDots = 0.0;
    float skinSmall = 1.0 - skinOwn.y;
    if (skinEye.w > 1.5) {
      // Nearly all pupil, and a ring of amber round it.
      float skinFar = skinEye.z > 0.0 ? length(skinEye.xy) : 1.0;
      float skinFibre = 0.7 + 0.6 * skinNoise(vec3(normalize(skinEye.xy + 0.001) * 9.0, 1.0));
      vec3 skinIris = mix(vec3(0.85, 0.42, 0.08), vec3(0.24, 0.1, 0.05), smoothstep(0.76, 0.94, skinFar)) * skinFibre;
      diffuseColor.rgb = mix(vec3(0.006, 0.006, 0.011), skinIris, smoothstep(0.66, 0.73, skinFar));
      diffuseColor.rgb *= 1.0 - 0.9 * smoothstep(0.88, 0.96, skinFar);
    } else {
      // A hatchling has the colour of sand, and grows out of it from its nose back.
      float skinSand = smoothstep(0.0, 0.75, skinSmall) * (skinEye.w > 1.5 ? 0.0 : 1.0);
      float skinHeld = dot(diffuseColor.rgb, vec3(0.3, 0.5, 0.2));
      diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.8, 0.46, 0.27), vec3(1.0, 0.9, 0.74), smoothstep(0.02, 0.5, skinHeld)), 0.8 * skinSand);
      if (skinEye.w > 0.5) {
        // Shut, it smiles.
        float skinLash = abs(skinEye.y - 0.22 + 0.75 * skinEye.x * skinEye.x);
        diffuseColor.rgb *= 1.0 - 0.9 * smoothstep(0.085, 0.04, skinLash) * smoothstep(0.78, 0.68, abs(skinEye.x)) * step(0.0, skinEye.z);
      } else if (skinEye.w < -0.5) {
        float skinWide = abs(skinPoint.x);
        if (skinPoint.z > 1.45) {
          float skinSmile = abs(skinPoint.y + 0.155 - 0.62 * skinWide * skinWide);
          float skinHole = length((vec2(skinWide, skinPoint.y) - vec2(0.045, -0.03)) * vec2(1.0, 1.5));
          float skinInk = smoothstep(0.012, 0.005, skinSmile) * smoothstep(0.24, 0.2, skinWide)
            + smoothstep(0.02, 0.011, skinHole) * step(1.8, skinPoint.z);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.05, 0.035, 0.05), 0.85 * min(1.0, skinInk));
        }
        // Small ones have warm cheeks.
        float skinCheek = length((vec2(skinPoint.z - 1.5, skinPoint.y + 0.2)) * vec2(1.0, 1.35));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0, 0.42, 0.32), 0.4 * skinSmall * smoothstep(0.24, 0.04, skinCheek) * smoothstep(0.2, 0.4, skinWide));
        // Freckles all over its back that no other one has, large ones along its flanks and small ones on its brow.
        float skinRow = smoothstep(-0.12, 0.08, skinPoint.y) * smoothstep(1.92, 1.6, skinPoint.z);
        for (int i = 0; i < 2; i++) {
          float skinGrain = i == 0 ? 3.6 : 8.5;
          vec2 skinAt = vec2(skinPoint.z + 0.05 * sin(skinPoint.y * 9.0), atan(skinPoint.y + 0.3, skinPoint.x) * 0.72) * skinGrain;
          vec3 skinCell = vec3(floor(skinAt), 7.0 + floor(skinOwn.x * 97.0 + 0.5) + float(i));
          float skinPick = skinHash(skinCell);
          vec2 skinOff = fract(skinAt) - 0.3 - 0.4 * fract(skinPick * vec2(17.0, 43.0));
          float skinBig = 0.1 + 0.2 * fract(skinPick * 91.0);
          skinDots = max(skinDots, step(i == 0 ? 0.45 : 0.6, skinPick) * smoothstep(skinBig, skinBig * 0.62, length(skinOff)));
        }
        skinDots *= skinRow;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0, 0.44, 0.19), 0.85 * skinDots);
      }
    }
  `,
  shine: /* glsl */ `
    vec3 skinView = normalize(vViewPosition);
    if (skinEye.w > 1.5) {
      float skinGlint = smoothstep(0.985, 0.993, dot(normal, normalize(skinView + normalize(vec3(-0.45, 0.85, 0.6)))));
      float skinSoft = pow(max(0.0, dot(normal, normalize(skinView + normalize(vec3(0.6, -0.5, 0.5))))), 30.0);
      gl_FragColor.rgb += vec3(0.8, 0.9, 0.95) * (0.85 * skinGlint + 0.07 * skinSoft);
      skinShine = 0.0;
    } else {
      // Water turns everything its own colour. This animal is seen from so near that its own is left.
      vec3 skinCast = gl_FragColor.rgb / max(diffuseColor.rgb, 0.03);
      gl_FragColor.rgb = 1.15 * mix(gl_FragColor.rgb, diffuseColor.rgb * dot(skinCast, vec3(0.15, 0.6, 0.25)), 0.5);
      // Its freckles light up on the beat of its heart, one after another from its nose back.
      skinShine *= skinEye.w < -0.5 ? skinDots * skinOwn.z : 0.25 * skinOwn.z;
      gl_FragColor.rgb *= 1.0 + 0.45 * pow(1.0 - abs(dot(normal, skinView)), 2.5);
    }
  `,
};

export const piggybackLook: Look = {
  name: 'sea-piggyback',
  body: piggyback,
  material: thin,
  hide: { name: 'piggyback', frame: flight, marks: 5, depth: 0.14, glow: 0xffa468 },
};

/** Everything that tells how one of them holds itself now. */
export interface Carriage {
  readonly position: Vec3;
  readonly nose: Vec3;
  readonly roll: number;
  readonly beat: number;
  readonly bend: number;
  readonly rise: number;
  readonly push: number;
}

/**
 * Where a point of its trunk at rest is now. `x`, `y` and `z` are in the metres that it has at that
 * size. This does what the graphics card does, so that a hand on its back stays there
 * (`piggyback-body.test.ts`): change them together.
 */
export function placeOn(
  { position: p, nose: n, roll, beat, bend, rise, push }: Carriage,
  size: number,
  [px, py, pz]: Vec3,
  out: Point,
): Point {
  const [x, y, z] = [px / size, py / size, pz / size];
  const { length, swing, waves, head } = SWIM;
  const s = min(1, max(0, (NOSE - z) / length));
  const works = max(0, push);
  const wide = swing * (0.12 + works) * (head * (1 - s) * (1 - s) + s * s);
  const wider = swing * (0.12 + works) * 2 * (s - head * (1 - s));
  const phase = beat - s * waves;
  const from = s - 0.35;
  const [tx, ty] = [bend * length, rise * length];
  const [ox, oy] = [0.5 * tx * from * from, wide * sin(phase) + 0.5 * ty * from * from];
  const [sx, sy] = [tx * from, wider * sin(phase) - waves * wide * cos(phase) + ty * from];
  // The three ways of that slice of it, as `skinLay` has them.
  const long = hypot(sx, sy, length);
  const f = [-sx / long, -sy / long, length / long] as const;
  const across = hypot(f[2], f[0]);
  const side = [f[2] / across, 0, -f[0] / across] as const;
  const top = [
    f[1] * side[2] - f[2] * side[1],
    f[2] * side[0] - f[0] * side[2],
    f[0] * side[1] - f[1] * side[0],
  ] as const;
  const ahead = z - (NOSE - s * length);
  const local = [
    size * (ox + side[0] * x + top[0] * y + f[0] * ahead),
    size * (oy + side[1] * x + top[1] * y + f[1] * ahead),
    size * (NOSE - s * length + side[2] * x + top[2] * y + f[2] * ahead),
  ] as const;
  // And of all of it in the world, as `pose` has them.
  const flat = max(1e-4, hypot(n[0], n[2]));
  const [rx, rz] = [n[2] / flat, -n[0] / flat];
  const [ux, uy, uz] = [(-n[0] * n[1]) / flat, flat, (-n[2] * n[1]) / flat];
  const [c, d] = [cos(roll), sin(roll)];
  const [lx, ly, lz] = local;
  out[0] = p[0] + (rx * c + ux * d) * lx + (ux * c - rx * d) * ly + n[0] * lz;
  out[1] = p[1] + uy * d * lx + uy * c * ly + n[1] * lz;
  out[2] = p[2] + (rz * c + uz * d) * lx + (uz * c - rz * d) * ly + n[2] * lz;
  return out;
}

/** Where a hand lies on its head that has gone `along` of the way back to its neck, on its body at rest. */
export function crownAt(grown: number, along: number): Triple {
  const size = sizeAt(grown);
  const [a, b] = [aged(CROWN, grown), aged(NECK, grown)];
  return [0, size * mix(a[1], b[1], along), size * mix(a[2], b[2], along)];
}
/** The end of its nose, and where it is carried on somebody's palms: the middle of its belly. */
export const noseAt = (grown: number): Triple => [0, -0.1 * sizeAt(grown), NOSE * sizeAt(grown)];

/** Balls that cover it, for whoever points the scanner at any part of it: along, up and half as wide. */
export const parts = [
  [1.45, 0, 0.45],
  [0.4, -0.05, 0.62],
  [-0.6, -0.05, 0.6],
  [-1.8, 0, 0.45],
] as const;

/** A heartbeat after so many seconds, from 0 to 1: one thump, and a softer one right behind it. */
export const thump = (t: number): number =>
  exp(-(((t % 1) - 0.12) ** 2) / 0.004) + 0.55 * exp(-(((t % 1) - 0.36) ** 2) / 0.005);
