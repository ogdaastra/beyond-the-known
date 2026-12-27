import type { BufferGeometry } from 'three';
import { thin } from './deep-bodies';
import { bump, dye, Flesh, flowing, soft, type Ring } from './flesh';
import type { Look } from './herd';
import { spine, wings, type Frame } from './skin';

type Triple = readonly [number, number, number];
const { abs, cos, max, min, PI, sin, sqrt } = Math;
const TURN = PI * 2;
const ring = (z: number, half: number, low: number, high: number, square = 2): Ring => ({
  ...{ z, half, low, high, square },
});

/** In `limb.y`, what each part of it is. */
const [STALK, FAN, SAIL, TAIL] = [1, 2, 3, 4] as const;

/** Where its left arm is rooted, in metres. The right is the mirror of it. */
export const SHOULDER: Triple = [0.031, -0.03, 0.052];
/** How long that arm is, and the fan at the end of it. */
const ARM = 0.058;
const RAYS = 7;
export const FAN_REACH = 0.125;
/** Half of the angle that the fan covers with its rays spread. */
const SPREAD = 1.12;
/** Which part of a fan lies on what it is put on, from its root out. */
const PAD = 0.55;

const vec = (v: Triple) => `vec3(${v.map((n) => n.toFixed(4)).join(', ')})`;
const is = (part: number) => `abs(limb.y - ${part.toFixed(1)}) < 0.5`;

/**
 * `live` is its stroke, its light, and how far the sail on its back stands up. `reach` is a place for
 * one of its fins to lie, in its own metres, and `palm` the way that faces, as long as the share of
 * the way there that the fin is, from 0 to 1. The fin on that side goes there, whatever the body does.
 */
const flutter: Frame = {
  fogScale: 0.75,
  head: /* glsl */ `
    attribute vec3 live, move, reach, palm;
    varying vec2 skinFin;
    ${spine}
    ${wings}
    // Turns something that was made lying along +x to lie along \`way\`, with its front edge \`edge\`.
    mat3 skinAim(vec3 way, vec3 edge) {
      vec3 x = normalize(way);
      vec3 z = normalize(edge - x * dot(edge, x));
      return mat3(x, cross(z, x), z);
    }
    // From where something is drawn back to where it is before the body bends.
    vec3 skinBack(vec3 v) { return vec3(dot(v, skinSide), dot(v, skinTop), dot(v, skinFore)); }
  `,
  normal: /* glsl */ `
    skinLight = live.y;
    skinFin = vec2(0.0);
    float skinSpread = 0.0;
    vec3 skinOpen = position;
    bool skinHand = ${is(STALK)} || ${is(FAN)};
    float skinFrom = skinHand ? ${SHOULDER[2].toFixed(3)} : position.z;
    skinSwim(clamp((0.15 - skinFrom) / 0.36, 0.0, 1.0), 0.15, 0.36, 0.075, 2.5, 0.12, live.x, move, vec2(1.0, 0.0));
    if (skinHand) {
      float skinWhich = position.x < 0.0 ? -1.0 : 1.0;
      vec3 skinFlip = vec3(skinWhich, 1.0, 1.0);
      vec3 skinRoot = ${vec(SHOULDER)};
      vec3 skinAt = position * skinFlip - skinRoot;
      // In the water they row in turn, small and quick, and are laid back at speed.
      float skinHard = 1.0 - 0.75 * min(1.0, move.z);
      vec2 skinOar = skinDown(live.x * 0.7 + 1.5 * skinWhich - 0.5);
      vec3 skinWay = normalize(vec3(0.8, -0.3 + 0.42 * skinHard * skinOar.x, -0.45 - 0.7 * move.z - 0.25 * skinHard * skinOar.y));
      vec3 skinEdge = vec3(0.4, 0.35 + 0.6 * skinHard * skinOar.y, 0.9);
      vec3 skinWrist = skinRoot + skinWay * ${ARM.toFixed(3)};
      vec3 skinTo = skinBack(reach - skinMid) + vec3(0.0, 0.0, skinMid.z);
      skinTo *= skinFlip;
      float skinPress = skinTo.x > 0.0 ? length(palm) : 0.0;
      skinSpread = mix(0.42, 1.0, skinPress);
      if (skinPress > 0.001) {
        vec3 skinFlat = normalize(skinBack(palm) * skinFlip);
        // Out from the shoulder along the glass, and a little up.
        vec3 skinAlong = skinTo - skinRoot;
        skinAlong = normalize(skinAlong - skinFlat * dot(skinAlong, skinFlat));
        vec3 skinUp = normalize(vec3(0.0, 1.0, 0.0) - skinFlat * skinFlat.y);
        skinAlong = normalize(skinAlong + 0.5 * skinUp);
        skinWrist = mix(skinWrist, skinTo - skinAlong * ${(PAD * FAN_REACH).toFixed(4)}, skinPress);
        skinWay = mix(skinWay, skinAlong, skinPress);
        skinEdge = mix(skinEdge, cross(skinAlong, skinFlat), skinPress);
      }
      mat3 skinTurn = skinAim(skinWay, skinEdge);
      if (${is(FAN)}) {
        vec3 skinRay = skinAt - vec3(${ARM.toFixed(3)}, 0.0, 0.0);
        float skinFar = length(skinRay.xz);
        float skinWide = atan(skinRay.z, skinRay.x) * skinSpread;
        // Loose it is a cup, and the ends of it come after the rest.
        float skinCup = (1.0 - skinPress) * limb.x * limb.x;
        skinRay = vec3(skinFar * cos(skinWide), skinRay.y - 0.03 * skinCup + 0.012 * skinCup * sin(live.x * 0.7 - 2.0 * limb.x + 3.0 * skinWide), skinFar * sin(skinWide));
        skinOpen = skinWrist + skinTurn * skinRay;
        skinFin = vec2(limb.x, skinPress);
        skinLight *= 1.0 + 0.7 * skinPress;
      } else {
        vec3 skinElbow = mix(skinRoot, skinWrist, 0.5) + vec3(0.012, -0.012, 0.0) * skinPress;
        // Loose, a little further than the wrist, so that no water shows between it and the fan.
        float t = mix(1.1, 0.95, skinPress) * limb.x;
        vec3 skinRun = mix(skinElbow - skinRoot, skinWrist - skinElbow, t);
        skinTurn = skinAim(skinRun, abs(skinRun.y) > 0.9 * length(skinRun) ? vec3(0.0, 0.0, 1.0) : vec3(0.0, 1.0, 0.0));
        skinOpen = mix(mix(skinRoot, skinElbow, t), mix(skinElbow, skinWrist, t), t) + skinTurn * vec3(0.0, skinAt.yz) * (1.0 - 0.3 * limb.x);
      }
      skinOpen *= skinFlip;
      objectNormal = (skinTurn * (objectNormal * skinFlip)) * skinFlip;
    } else if (${is(SAIL)}) {
      // Its sail goes down flat, and stands up at a fright.
      float skinStands = mix(0.3, 1.0, live.z);
      float skinHigh = limb.x * 0.075;
      skinOpen.y -= skinHigh * (1.0 - skinStands);
      skinOpen.z -= skinHigh * 0.8 * (1.0 - skinStands);
      skinOpen.x += 0.007 * limb.x * sin(skinTime * 4.0 + position.z * 40.0);
      skinFin = vec2(limb.x, 0.0);
    } else if (${is(TAIL)}) skinFin = vec2(limb.x, 0.0);
    objectNormal = skinTurned(objectNormal);
  `,
  position: /* glsl */ `
    transformed = skinOpen;
    // Its throat goes fast.
    if (limb.y < 0.5) transformed.xy *= 1.0 + 0.03 * sin(skinTime * 7.0) * exp(-pow((position.z - 0.06) / 0.035, 2.0)) * smoothstep(0.02, -0.03, position.y);
    transformed = skinMid + skinTurned(transformed - vec3(0.0, 0.0, skinMid.z));
  `,
  shared: 'varying vec2 skinFin;',
  tone: /* glsl */ `
    if (skinPoint.z > 0.135) {
      // A small mouth that turns down at the corners.
      float skinWide = abs(skinPoint.x);
      float skinLip = abs(skinPoint.y + 0.0075 + 22.0 * skinWide * skinWide);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.12, 0.05, 0.07), 0.85 * smoothstep(0.0022, 0.0008, skinLip) * smoothstep(0.016, 0.012, skinWide));
    }
  `,
  shine: /* glsl */ `
    // Seen from this near, water leaves it most of its own colour.
    vec3 skinCast = gl_FragColor.rgb / max(diffuseColor.rgb, 0.03);
    gl_FragColor.rgb = 1.15 * mix(gl_FragColor.rgb, diffuseColor.rgb * dot(skinCast, vec3(0.15, 0.6, 0.25)), 0.5);
    // Skin between the rays lets light through.
    gl_FragColor.rgb *= 1.0 + 0.5 * skinFin.x;
  `,
};

/** Thirty-five centimetres of worry: a deep body, eyes too large for it, and two fins like hands. */
function fret(): BufferGeometry {
  const rings = flowing(
    [
      ring(0.152, 0.01, -0.014, 0.006),
      ring(0.144, 0.026, -0.03, 0.02),
      ring(0.122, 0.041, -0.048, 0.041),
      ring(0.08, 0.05, -0.063, 0.06),
      ring(0.03, 0.049, -0.069, 0.069),
      ring(-0.03, 0.038, -0.058, 0.061),
      ring(-0.085, 0.021, -0.032, 0.038),
      ring(-0.125, 0.011, -0.018, 0.023),
      ring(-0.145, 0.007, -0.021, 0.026),
    ],
    0.014,
  );
  const flesh = new Flesh().loft(rings, 26, (_x, y, z, around) => {
    const back = dye(0xe88a52, 0xb4502f, soft(around, 0.15, 0.9));
    const side = dye(0xfbeacb, back, soft(around + 0.12 * sin(z * 46), -0.5, 0.05));
    // Two dark bars: one through its eyes, and one behind its shoulders. Pale lines keep them apart.
    const eye = bump(z - 0.12 * y, 0.092, 0.014);
    const bar = bump(z + 0.25 * y, -0.03, 0.017);
    const pale = max(bump(z - 0.12 * y, 0.064, 0.007), bump(z + 0.25 * y, 0.002, 0.006));
    const lined = dye(side, 0xfff6e2, 0.85 * pale * soft(around, -0.75, -0.3));
    return [
      dye(lined, 0x46233a, 0.9 * max(eye, bar) * soft(around, -0.8, -0.2)),
      0.1 + 0.25 * pale,
    ];
  });
  const [sx, sy, sz] = SHOULDER;
  flesh.grows(0.008);
  for (const side of [-1, 1])
    flesh.patch(
      5,
      10,
      (u, v) => {
        const a = v * TURN * side;
        const thick = 0.0115 - 0.003 * sin(u * PI);
        return [side * (sx + ARM * u), sy + thick * 0.7 * sin(a), sz + thick * cos(a)];
      },
      () => [0xe88a52, 0.05],
      { closed: true, limb: (u) => [u, STALK] },
    );
  flesh.grows(0);
  // Each of them is a fan of seven rays with skin between, longest in the middle.
  for (const side of [-1, 1])
    for (const face of [-1, 1])
      flesh.patch(
        9,
        RAYS * 6,
        (u, v) => {
          const a = (v * 2 - 1) * SPREAD * -face * side;
          const ray = 0.5 + 0.5 * cos((v * RAYS - 0.5) * TURN);
          const middle = 1 - 0.24 * (v * 2 - 1) ** 2;
          const far = FAN_REACH * middle * (0.84 + 0.16 * sqrt(ray));
          const r = 0.004 + (far - 0.004) * u;
          const thick =
            (0.0009 + 0.0036 * ray ** 2 * (1 - 0.6 * u) + 0.004 * (1 - u) ** 4) * (1 - u ** 8);
          return [side * (sx + ARM + r * cos(a)), sy + face * thick, sz + r * sin(a)];
        },
        (u, v) => {
          const ray = (0.5 + 0.5 * cos((v * RAYS - 0.5) * TURN)) ** 2;
          const skin = dye(0xf0a070, 0xffe6c0, soft(u, 0.1, 0.8));
          const tip = soft(u, 0.8, 1);
          return [
            dye(skin, 0xa8452c, ray * (0.85 - 0.5 * u)),
            0.1 + 0.3 * u * (1 - ray) + 0.75 * tip,
          ];
        },
        { limb: (u) => [u, FAN] },
      );
  // A sail all along its back, on short spines.
  const top = (z: number) => {
    const i = max(
      1,
      rings.findIndex((one) => one.z <= z),
    );
    const [a, b] = [rings[i - 1], rings[i]];
    if (!a || !b) return 0;
    return a.high + ((b.high - a.high) * (a.z - z)) / max(1e-6, a.z - b.z);
  };
  for (const face of [-1, 1])
    flesh.patch(
      5,
      36,
      (u, v) => {
        const z = 0.075 - 0.17 * (face > 0 ? v : 1 - v);
        const t = (0.075 - z) / 0.17;
        const spike = 0.5 + 0.5 * cos((t * 9 - 0.5) * TURN);
        const tall = 0.062 * sin(PI * min(1, 0.12 + t * 0.9)) ** 0.7 * (0.78 + 0.22 * spike);
        return [
          face * 0.0022 * (1 - 0.8 * u) * (0.5 + spike),
          top(z) - 0.006 + (tall + 0.006) * u,
          z - 0.03 * u,
        ];
      },
      (u, v) => {
        const t = face > 0 ? v : 1 - v;
        const spike = (0.5 + 0.5 * cos((t * 9 - 0.5) * TURN)) ** 2;
        return [
          dye(dye(0xe88a52, 0xffdcb0, u), 0x8f3a2a, 0.7 * spike),
          0.1 + 0.5 * soft(u, 0.75, 1),
        ];
      },
      { limb: (u) => [u, SAIL] },
    );
  for (const face of [-1, 1])
    flesh.patch(
      7,
      30,
      (u, v) => {
        const a = (v * 2 - 1) * face;
        const ray = 0.5 + 0.5 * cos((v * 5 - 0.5) * TURN);
        const far = 0.078 * (0.86 + 0.14 * abs(a)) * (0.9 + 0.1 * ray);
        return [
          face * (0.0065 * (1 - u) ** 2 + 0.0008 + 0.0016 * ray * (1 - u)) * (1 - u ** 8),
          0.002 + a * (0.022 + 0.05 * u ** 0.8),
          -0.138 - far * u * cos(a * 0.55),
        ];
      },
      (u, v) => {
        const ray = (0.5 + 0.5 * cos((v * 5 - 0.5) * TURN)) ** 2;
        return [
          dye(dye(0xe88a52, 0xffe6c0, soft(u, 0.1, 0.8)), 0xa8452c, ray * (0.7 - 0.4 * u)),
          0.1 + 0.55 * soft(u, 0.75, 1),
        ];
      },
      { limb: (u) => [u, TAIL] },
    );
  for (const side of [-1, 1])
    flesh.gaze(
      [side * 0.0385, 0.017, 0.098],
      [side * 0.86, 0.12, 0.5],
      0.0205,
      0xe88a52,
      0xf6c85a,
      { glow: 0.12, round: 18 },
    );
  return flesh.build();
}

export const fretLook: Look = {
  name: 'window-fret',
  body: fret,
  material: thin,
  hide: { name: 'fret', frame: flutter, marks: 55, depth: 0.12, glow: 0xffc890 },
};
