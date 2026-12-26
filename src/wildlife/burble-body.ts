import type { BufferGeometry } from 'three';
import { thin } from './deep-bodies';
import { bump, dye, Flesh, flowing, soft, type Ring } from './flesh';
import type { Look } from './herd';
import { spine, wings, type Frame } from './skin';

type Triple = readonly [number, number, number];
const { cos, max, PI, sin, sqrt } = Math;
const TURN = PI * 2;
const ring = (z: number, half: number, low: number, high: number, square = 2): Ring => ({
  ...{ z, half, low, high, square },
});

/** 1 along something, and round at the end of it. */
const end = (u: number, from: number) => sqrt(max(0, 1 - max(0, (u - from) / (1 - from)) ** 2));

/** In `limb.y`, what each part of it is. All but the first two belong to its head. */
const [FLIPPER, TAIL, PLUME, TUFT, LID, EYE] = [1, 2, 3, 4, 5, 6] as const;

/** Where its parts are rooted on the left, in metres. The right is the mirror of it. */
const SHOULDER: Triple = [0.1, -0.066, 0.05];
const BROW: Triple = [0.066, 0.122, 0.08];
const NAPE: Triple = [0.1, 0.085, 0.02];
const SOCKET: Triple = [0.072, 0.02, 0.218];
const BALL = 0.052;
/** The way that the left eye looks. */
const LOOKS: Triple = [0.43, 0.08, 0.9];

/** Top of its head, where a hand is laid: metres along its nose and up from its middle. */
export const CROWN = { along: 0.13, up: 0.142 } as const;
/** Where a hand gets to that strokes it from there. */
export const BACK = { along: -0.03, up: 0.118 } as const;

const vec = (v: Triple) => `vec3(${v.map((n) => n.toFixed(4)).join(', ')})`;
const is = (part: number) => `abs(limb.y - ${part.toFixed(1)}) < 0.5`;

/**
 * `live` is its stroke, the light in its freckles, and how much of that runs along it. `mien` is how
 * far its eyes are shut, how its plumes stand from -1, laid back, to 1, and where its flippers are:
 * 0 is out in the water, 1 is held together under its chin and 2 is over its eyes. `face` is how far
 * its head is turned to its left, up, and over to one side, in radians.
 */
const paddle: Frame = {
  fogScale: 0.75,
  head: /* glsl */ `
    attribute vec3 live, move, mien, face;
    varying vec4 skinEye;
    ${spine}
    ${wings}
    // Turns something that was made lying along +x to lie along \`way\`, with its front edge \`edge\`.
    mat3 skinAim(vec3 way, vec3 edge) {
      vec3 x = normalize(way);
      vec3 z = normalize(edge - x * dot(edge, x));
      return mat3(x, cross(z, x), z);
    }
    mat3 skinNod(vec3 by) {
      vec3 c = cos(by), s = sin(by);
      mat3 yaw = mat3(c.x, 0.0, -s.x, 0.0, 1.0, 0.0, s.x, 0.0, c.x);
      mat3 pitch = mat3(1.0, 0.0, 0.0, 0.0, c.y, -s.y, 0.0, s.y, c.y);
      mat3 tilt = mat3(c.z, s.z, 0.0, -s.z, c.z, 0.0, 0.0, 0.0, 1.0);
      return yaw * pitch * tilt;
    }
  `,
  normal: /* glsl */ `
    skinLight = live.y + live.z * (0.5 + 0.5 * sin(skinTime * 5.0 + position.z * 20.0));
    skinEye = vec4(clamp(mien.x, 0.0, 1.0), 0.0, 0.0, limb.y < 0.5 ? -1.0 : 0.0);
    float skinSide = position.x < 0.0 ? -1.0 : 1.0;
    vec3 skinFlip = vec3(skinSide, 1.0, 1.0);
    vec3 skinOpen = position;
    float skinHead = smoothstep(-0.09, 0.13, position.z);
    float skinFrom = position.z;
    if (${is(FLIPPER)}) {
      // Short round paddles. They row in turn with the tail, or do whatever hands do.
      float skinHard = 0.35 + 0.65 * min(1.0, move.z);
      vec2 skinOar = skinDown(live.x - 0.7 * limb.x);
      float skinChin = clamp(mien.z, 0.0, 1.0), skinHide = clamp(mien.z - 1.0, 0.0, 1.0);
      vec3 skinWay = vec3(1.0, -0.42 + 0.5 * skinHard * skinOar.x - 0.3 * skinSide * move.x, -0.5 - 0.4 * skinHard * skinOar.y);
      vec3 skinEdge = vec3(0.35, 0.3 * skinOar.y, 1.0);
      float skinKnead = 0.05 * sin(live.x * 1.3 + skinSide * 1.2);
      skinWay = mix(normalize(skinWay), normalize(vec3(-0.46, -0.72 + skinKnead, 0.3)), skinChin);
      skinEdge = mix(skinEdge, vec3(0.6, 0.1, 0.9), skinChin);
      skinWay = mix(skinWay, normalize(vec3(-0.16, 0.42, 0.88)), skinHide);
      skinEdge = mix(skinEdge, vec3(-0.1, 0.9, -0.42), skinHide);
      mat3 skinTo = skinAim(skinWay, skinEdge);
      vec3 skinRoot = ${vec(SHOULDER)};
      vec3 skinArm = (position * skinFlip - skinRoot) * (1.0 + 0.25 * skinHide);
      skinRoot = mix(mix(skinRoot, vec3(0.105, -0.1, -0.03), skinChin), vec3(0.186, -0.045, 0.14), skinHide);
      // Soft all the way: the end of it comes after the rest, and closes round what it holds.
      skinArm.y += limb.x * limb.x * (0.03 * skinHard * skinOar.y * (1.0 - skinChin) - 0.1 * skinHide);
      skinOpen = (skinRoot + skinTo * skinArm) * skinFlip;
      objectNormal = (skinTo * (objectNormal * skinFlip)) * skinFlip;
      skinHead = skinHide * limb.x;
      skinFrom = skinRoot.z;
    } else if (${is(PLUME)} || ${is(TUFT)}) {
      bool skinBig = ${is(PLUME)};
      vec3 skinRoot = skinBig ? ${vec(BROW)} : ${vec(NAPE)};
      float skinPerk = clamp(0.5 + 0.5 * mien.y - 0.45 * max(0.0, move.z - 0.35), 0.0, 1.0);
      float skinSway = 0.07 * sin(skinTime * 1.9 + skinSide - 1.6 * limb.x) * limb.x + 0.12 * limb.x * sin(live.x - 1.5 * limb.x) * move.z;
      // The ends are the last to come up, and the last to lie down.
      float skinUp = clamp(skinPerk * (1.5 - 0.5 * limb.x), 0.0, 1.0);
      vec3 skinWay = mix(skinBig ? vec3(0.62, 0.1, -0.85) : vec3(0.75, -0.25, -0.75),
        skinBig ? vec3(0.5, 1.0, 0.12) : vec3(1.0, 0.6, -0.15), skinUp);
      skinWay.xy += skinSway;
      mat3 skinTo = skinAim(skinWay, mix(vec3(0.5, 0.0, 0.8), vec3(-0.35, 0.0, 1.0), skinUp));
      skinOpen = (skinRoot + skinTo * (position * skinFlip - skinRoot)) * skinFlip;
      objectNormal = (skinTo * (objectNormal * skinFlip)) * skinFlip;
      skinHead = 1.0;
      skinFrom = 0.15;
    } else if (${is(LID)} || ${is(EYE)}) {
      vec3 skinOut = normalize(${vec(LOOKS)}) * skinFlip;
      vec3 skinAcross = normalize(vec3(skinOut.z, 0.0, -skinOut.x));
      vec3 skinOver = cross(skinOut, skinAcross);
      vec3 skinRoot = ${vec(SOCKET)} * skinFlip;
      vec3 skinBall = position - skinRoot;
      skinEye = vec4(vec3(dot(skinBall, skinAcross), dot(skinBall, skinOver), dot(skinBall, skinOut)) / ${BALL.toFixed(4)}, ${is(EYE)} ? 2.0 : 1.0);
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
      skinFrom = 0.15;
    }
    if (skinHead > 0.0) {
      vec3 skinNeck = vec3(0.0, -0.01, 0.03);
      mat3 skinBy = skinNod(face * skinHead);
      skinOpen = skinNeck + skinBy * (skinOpen - skinNeck);
      objectNormal = skinBy * objectNormal;
    }
    // Its tail goes up and down, and is the only part that works hard.
    skinSwim(clamp((0.29 - skinFrom) / 0.92, 0.0, 1.0), 0.29, 0.92, 0.24, 2.0, 0.05, live.x, move, vec2(0.0, 1.0));
    objectNormal = skinTurned(objectNormal);
  `,
  position: /* glsl */ `
    transformed = skinOpen;
    // It breathes, and is a little wider for it.
    if (limb.y < 0.5) transformed.xy *= 1.0 + 0.022 * sin(skinTime * 1.7) * exp(-pow((position.z + 0.12) / 0.13, 2.0));
    if (${is(TAIL)}) transformed.y += 0.06 * limb.x * limb.x * sin(live.x - 2.6) * move.z;
    transformed = skinMid + skinTurned(transformed - vec3(0.0, 0.0, skinMid.z));
  `,
  shared: 'varying vec4 skinEye;',
  tone: /* glsl */ `
    float skinDots = 0.0;
    if (skinEye.w > 1.5) {
      // Nearly all pupil, and a thin ring of colour round it.
      float skinFar = skinEye.z > 0.0 ? length(skinEye.xy) : 1.0;
      float skinFibre = 0.75 + 0.5 * skinNoise(vec3(normalize(skinEye.xy + 0.001) * 9.0, 1.0));
      vec3 skinIris = mix(vec3(0.62, 0.3, 0.07), vec3(0.2, 0.16, 0.08), smoothstep(0.78, 0.94, skinFar)) * skinFibre;
      diffuseColor.rgb = mix(vec3(0.006, 0.007, 0.01), skinIris, smoothstep(0.75, 0.82, skinFar));
      diffuseColor.rgb *= 1.0 - 0.9 * smoothstep(0.86, 0.95, skinFar);
    } else if (skinEye.w > 0.5) {
      // Shut, it smiles.
      float skinLash = abs(skinEye.y - 0.22 + 0.75 * skinEye.x * skinEye.x);
      diffuseColor.rgb *= 1.0 - 0.9 * smoothstep(0.085, 0.04, skinLash) * smoothstep(0.78, 0.68, abs(skinEye.x)) * step(0.0, skinEye.z);
    } else if (skinEye.w < -0.5) {
      float skinWide = abs(skinPoint.x);
      // Its cheeks are always a little red, and more so while it is stroked.
      float skinBlush = 1.0 - smoothstep(0.1, 1.1, length((skinPoint - vec3(sign(skinPoint.x) * 0.09, -0.046, 0.232)) * vec3(15.0, 26.0, 19.0)));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.23, 0.17), skinBlush * (0.5 + 0.25 * skinEye.x));
      if (skinPoint.z > 0.24) {
        float skinSmile = abs(skinPoint.y + 0.041 - 6.5 * skinWide * skinWide);
        float skinHole = length((vec2(skinWide, skinPoint.y) - vec2(0.009, -0.013)) * vec2(1.0, 1.5));
        float skinInk = smoothstep(0.0032, 0.0012, skinSmile) * smoothstep(0.034, 0.027, skinWide)
          + smoothstep(0.0042, 0.0024, skinHole);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.05, 0.045, 0.05), 0.85 * min(1.0, skinInk));
      }
      // Freckles down each side of its back, and a few on its cheeks.
      float skinRow = smoothstep(-0.05, 0.0, skinPoint.y) * smoothstep(0.05, -0.02, skinPoint.z) * smoothstep(0.035, 0.07, skinWide);
      vec2 skinAt = vec2(skinPoint.z + 0.01 * sin(skinPoint.y * 60.0), skinPoint.y + 0.2 * skinPoint.z) * 30.0;
      float skinPick = skinHash(vec3(floor(skinAt), 7.0));
      vec2 skinOff = fract(skinAt) - 0.28 - 0.44 * fract(skinPick * vec2(17.0, 43.0));
      skinDots = skinRow * step(0.42, skinPick) * smoothstep(0.24, 0.1, length(skinOff));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.95, 0.83, 0.66), 0.8 * skinDots);
    }
  `,
  shine: /* glsl */ `
    vec3 skinView = normalize(vViewPosition);
    if (skinEye.w > 1.5) {
      // Something bright is always to be seen in a wet eye.
      float skinGlint = smoothstep(0.985, 0.993, dot(normal, normalize(skinView + normalize(vec3(-0.45, 0.85, 0.6)))));
      float skinSoft = pow(max(0.0, dot(normal, normalize(skinView + normalize(vec3(0.6, -0.5, 0.5))))), 30.0);
      gl_FragColor.rgb += vec3(0.8, 0.9, 0.95) * (0.85 * skinGlint + 0.07 * skinSoft);
      skinShine = 0.0;
    } else {
      // Water turns everything its own colour. This animal is seen from so near that its own is left.
      vec3 skinCast = gl_FragColor.rgb / max(diffuseColor.rgb, 0.03);
      gl_FragColor.rgb = 1.22 * mix(gl_FragColor.rgb, diffuseColor.rgb * dot(skinCast, vec3(0.15, 0.6, 0.25)), 0.55);
      if (skinEye.w < -0.5) skinShine *= skinDots;
      // Short velvet, which is brightest where it is seen from the side.
      gl_FragColor.rgb *= 1.0 + 0.55 * pow(1.0 - abs(dot(normal, skinView)), 2.5);
    }
  `,
};

/** Seventy centimetres of soft animal with a great deal of face. */
export function burble(): BufferGeometry {
  const rings = flowing(
    [
      ring(0.288, 0.02, -0.054, -0.006),
      ring(0.28, 0.056, -0.082, 0.026),
      ring(0.256, 0.094, -0.104, 0.068),
      ring(0.212, 0.126, -0.117, 0.112),
      ring(0.15, 0.143, -0.122, 0.142),
      ring(0.085, 0.14, -0.121, 0.143),
      ring(0.02, 0.127, -0.12, 0.122),
      ring(-0.05, 0.134, -0.133, 0.118),
      ring(-0.13, 0.138, -0.135, 0.118),
      ring(-0.21, 0.116, -0.11, 0.1),
      ring(-0.29, 0.076, -0.07, 0.068),
      ring(-0.37, 0.044, -0.036, 0.042),
      ring(-0.45, 0.024, -0.014, 0.02),
      ring(-0.5, 0.008, -0.005, 0.007),
    ],
    0.026,
  );
  const flesh = new Flesh().loft(rings, 34, (x, y, z, around) => {
    const back = dye(0x6d8f93, 0x3f5d68, soft(around, 0.1, 0.95));
    const side = dye(0xf3e8d2, back, soft(around + 0.16 * sin(z * 17), -0.45, 0.22));
    // Its face is pale up to the brow, with a dark blaze coming down between the eyes.
    const mask = soft(z, 0.17, 0.25) * (1 - 0.85 * bump(x, 0, 0.024) * soft(y, 0.02, 0.07));
    const face = dye(side, 0xf6ecd8, mask * (1 - soft(y, 0.06, 0.115)));
    return [face, 1];
  });
  flesh.grows(0);
  // Two round paddles.
  const [sx, sy, sz] = SHOULDER;
  for (const side of [-1, 1])
    flesh.blade(
      12,
      (u) => {
        const x = side * (sx + 0.185 * u);
        const wide = (0.036 + 0.038 * sin(PI * Math.min(1, 0.12 + 0.75 * u))) * end(u, 0.6);
        return [
          [x, sy, sz + wide],
          [x, sy, sz - wide * 1.05],
          0.017 * (1 - 0.55 * u) * end(u, 0.7),
        ];
      },
      (u) => [dye(0x5c7c82, 0x35505b, soft(u, 0.3, 1))],
      (u) => [u, FLIPPER],
      14,
    );
  flesh.grows(0.03);
  // A tail like a leaf, which lies flat.
  flesh.patch(
    18,
    22,
    (u, v) => {
      const a = v * TURN;
      const z = -0.36 - 0.27 * u;
      const wide = 0.034 + 0.088 * sin(PI * Math.min(1, u * 0.96) ** 0.8) ** 0.8;
      const half = wide * end(u, 0.78) + 0.0005;
      return [
        half * cos(a),
        0.002 + 0.024 * (1 - u) ** 0.8 * sin(a) * end(u, 0.9) + 0.002 * sin(a),
        z,
      ];
    },
    (u, v) => [dye(0x4a6872, 0xe79a86, soft(Math.abs(cos(v * TURN)), 0.55, 1) * soft(u, 0.1, 0.7))],
    { closed: true, limb: (u) => [u, TAIL] },
  );
  // Plumes on its brow, and a smaller one behind each. They say what it thinks.
  for (const side of [-1, 1])
    for (const [root, long, wide, part] of [
      [BROW, 0.15, 0.036, PLUME],
      [NAPE, 0.095, 0.026, TUFT],
    ] as const)
      flesh.patch(
        15,
        10,
        (u, v) => {
          const a = v * TURN;
          // Scalloped all along both edges.
          const comb = 1 + 0.16 * sin(u * 30) * soft(u, 0.15, 0.35);
          const half =
            (0.009 + wide * sin(PI * Math.min(1, u * 0.93) ** 0.85) * comb) * end(u, 0.8);
          const c = cos(a);
          return [
            side * (root[0] + long * u),
            root[1] + side * sin(a) * 0.0065 * (1 - 0.6 * u) - 0.55 * wide * c * c * sin(PI * u),
            root[2] + half * c,
          ];
        },
        (u, v) => [
          dye(
            dye(0x4a6872, 0xe8947f, soft(u, 0.15, 0.6)),
            0xffd9bd,
            soft(Math.abs(cos(v * TURN)), 0.6, 1) * soft(u, 0.3, 0.9),
          ),
          0.35 * soft(u, 0.5, 1),
        ],
        { closed: true, limb: (u) => [u, part] },
      );
  flesh.grows(0);
  for (const side of [-1, 1]) {
    const [ex, ey, ez] = SOCKET;
    const long = Math.hypot(...LOOKS);
    const [ox, oy, oz] = [(side * LOOKS[0]) / long, LOOKS[1] / long, LOOKS[2] / long];
    const flat = Math.hypot(ox, oz);
    const [ax, az] = [oz / flat, -ox / flat];
    const [ux, uy, uz] = [oy * az, oz * ax - ox * az, -oy * ax];
    const dome = (
      size: number,
      deep: number,
      part: number,
      steps: number,
      tint: (up: number) => number,
    ) =>
      flesh.patch(
        steps,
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
        (u, v) => [tint(sin(u * deep) * sin(v * TURN))],
        { closed: true, limb: () => [0, part] },
      );
    dome(BALL, PI * 0.62, EYE, 10, () => 0x0a0b0d);
    dome(BALL * 1.05, PI * 0.54, LID, 10, (up) => dye(0xe9dfc9, 0x587780, soft(up, -0.1, 0.75)));
  }
  return flesh.build();
}

export const burbleLook: Look = {
  name: 'open-burble',
  body: burble,
  material: thin,
  hide: { name: 'burble', frame: paddle, marks: 20, depth: 0.16, glow: 0xffc9a0 },
};
