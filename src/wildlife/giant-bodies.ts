import type { BufferGeometry } from 'three';
import type { CreatureHabit } from '../contracts';
import { bump, dye, Flesh, flowing, soft, type Ring } from './flesh';
import type { Look } from './herd';
import { follow, hide, JOINTS, wings, type Frame } from './skin';

/** The ways of living that belong to whatever is large or dangerous in the older regions. */
export type GiantHabit = Extract<
  CreatureHabit,
  'walks_shelf' | 'soars_under' | 'haunts_walls' | 'rears_up' | 'breathes_slowly'
>;

type Triple = readonly [number, number, number];
const { abs, cos, exp, max, min, PI, sign, sin, sqrt } = Math;
const TURN = PI * 2;
const ring = (z: number, half: number, low: number, high: number, square = 2): Ring => ({
  ...{ z, half, low, high, square },
});
/** 1 along the limb, and round at the end of it. */
const rounded = (u: number, from: number) => sqrt(max(0, 1 - max(0, (u - from) / (1 - from)) ** 2));
/** Three seconds of any pattern that never quite comes back. */
const patchy = (a: number, b: number) =>
  0.5 + 0.25 * (sin(a * 1.7 + 1.3 * sin(b * 1.1)) + sin(b * 2.3 + a * 0.6 + 2));

/** Half as wide as it is, the lowest it goes and the highest, at `z`. */
function girthOf(rings: readonly Ring[], z: number): readonly [number, number, number] {
  let i = 1;
  while (i < rings.length - 1 && (rings[i]?.z ?? 0) > z) i++;
  const [a, b] = [rings[i - 1], rings[i]];
  if (!a || !b) return [0, 0, 0];
  const t = min(1, max(0, (a.z - z) / max(1e-6, a.z - b.z)));
  const at = (k: 'half' | 'low' | 'high') => a[k] + (b[k] - a[k]) * t;
  return [at('half'), at('low'), at('high')];
}

// -------------------------------------------------------------------------------- The hoopback

export const LEGS = 6;
/** How high its middle is carried, and how far out it puts its feet. */
export const TALL = 3.5;
export const SPLAY = 4.5;
/** Where its legs come out: how far to the side, how far down, and how far along for each pair. */
export const HIP = { out: [1.55, 1.5, 1.1], down: -0.45, along: [3.1, 0.7, -1.7] } as const;
const LONG = 12.6;
const HOOPS = 15;
/** How far along its body the front end is. */
const FRONT = 6.1;
const FEELER = 10;

/** The same outline as the case that one of them left behind, half as big again. */
const hoopy = (t: number) =>
  2.36 *
  sin(min(1, t * 3.1 + 0.42) * PI * 0.5) *
  (1 - 0.93 * t ** 2.1) *
  sqrt(1 - max(0, 1 - t / 0.07) ** 2.2);
/** Its back stands up like a bow. */
const bowed = (t: number) => 0.95 * sin(min(1, t * 1.15) * PI) - 0.9 * soft(t, 0.72, 1);

const walk: Frame = {
  fogScale: 0.72,
  head: /* glsl */ `
    uniform vec3 skinFeet[${String(LEGS)}];
    uniform float skinBeat, skinSeam, skinSweep;
  `,
  normal: /* glsl */ `
    skinLight = skinSeam;
    vec3 skinMid = vec3(0.0), skinSide = vec3(1.0, 0.0, 0.0), skinTop = vec3(0.0, 1.0, 0.0);
    bool skinLeg = limb.y > 0.5 && limb.y < 6.5;
    if (skinLeg) {
      int skinI = int(limb.y - 0.5);
      float skinLeft = mod(limb.y, 2.0) < 0.5 ? -1.0 : 1.0;
      float skinRow = floor((limb.y - 0.5) * 0.5);
      vec3 skinOut = vec3(skinLeft, 0.0, 0.0);
      vec3 skinRows = vec3(1.0 - step(0.5, skinRow), step(0.5, skinRow) * (1.0 - step(1.5, skinRow)), step(1.5, skinRow));
      vec3 skinHip = vec3(skinLeft * dot(skinRows, vec3(${HIP.out.map((v) => v.toFixed(2)).join()})), ${HIP.down.toFixed(2)},
        dot(skinRows, vec3(${HIP.along.map((v) => v.toFixed(2)).join()})));
      vec3 skinFoot = skinFeet[skinI];
      float t = limb.x, u = 1.0 - t;
      float skinFar = length(skinFoot - skinHip);
      // Up and out to a knee that is higher than its back, and straight down from there.
      vec3 p1 = skinHip + skinOut * 2.1 + vec3(0.0, max(0.8, 5.6 - 0.55 * skinFar), 0.0);
      vec3 p2 = skinFoot + skinOut * 0.55 + vec3(0.0, 0.8 * skinFar, 0.0);
      skinMid = u * u * u * skinHip + 3.0 * u * u * t * p1 + 3.0 * u * t * t * p2 + t * t * t * skinFoot;
      vec3 skinWay = normalize(3.0 * u * u * (p1 - skinHip) + 6.0 * u * t * (p2 - p1) + 3.0 * t * t * (skinFoot - p2) + 1e-5);
      skinSide = normalize(cross(skinWay, vec3(0.0, 0.0, -skinLeft)));
      skinTop = cross(skinSide, skinWay);
      objectNormal = normalize(skinSide * position.x + skinTop * position.y);
    }
  `,
  position: /* glsl */ `
    if (skinLeg) transformed = skinMid + skinSide * position.x + skinTop * position.y;
    else if (limb.y > ${(FEELER - 0.5).toFixed(1)}) {
      // They comb the bed in front of it, one after another.
      float skinComb = skinBeat * 0.8 - limb.y * 0.9;
      transformed.z += limb.x * limb.x * (0.9 * skinSweep * sin(skinComb) + 0.12 * sin(skinTime * 0.7 + limb.y));
      transformed.x += limb.x * 0.25 * cos(skinComb * 0.7);
      transformed.y += limb.x * limb.x * 0.35 * max(0.0, cos(skinComb)) * skinSweep;
    }
  `,
  tone: /* glsl */ `
    // Growth in the hollows between the hoops, and worn bright where they rub.
    float skinHoop = abs(fract((${FRONT.toFixed(1)} - skinPoint.z) * ${(HOOPS / LONG).toFixed(5)}) - 0.5) * 2.0;
    float skinMoss = smoothstep(0.45, 0.75, skinNoise(skinPoint * vec3(1.6, 1.6, 0.9) + 3.0))
      * smoothstep(0.1, 1.3, skinPoint.y) * (1.0 - smoothstep(0.45, 0.8, skinHoop));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.11, 0.17, 0.09), 0.75 * skinMoss);
    diffuseColor.rgb *= 1.0 - 0.45 * smoothstep(0.5, 0.35, skinHoop) * smoothstep(0.2, 0.36, skinHoop);
  `,
};

/** Twelve metres of hoops on six legs. Something its size once left a case in a dry cave. */
function hoopback(): BufferGeometry {
  /** Half the angle of the seam. */
  const seam = 0.085;
  const flesh = new Flesh().patch(
    150,
    44,
    (u, v) => {
      const a = v * TURN - PI / 2;
      const hoop = (soft(u, 0.035, 0.09) * max(0, abs(((u * HOOPS) % 1) - 0.5) * 2 - 0.4)) / 0.6;
      const deep = exp(-(((a - PI / 2) / seam) ** 2));
      const wide = hoopy(u) * (1 + 0.075 * soft(hoop, 0, 1)) + 0.004;
      const out = wide * (1 - 0.055 * deep);
      const [x, y] = [cos(a) * out, sin(a) * out * (sin(a) > 0 ? 1.02 : 0.72)];
      return [x, y + bowed(u) - 0.3, FRONT - u * LONG];
    },
    (u, v) => {
      const a = v * TURN - PI / 2;
      const hoop = abs(((u * HOOPS) % 1) - 0.5) * 2;
      const mask = 1 - soft(u, 0.03, 0.055);
      const shell = dye(dye(0xb99f72, 0x6d4f33, soft(hoop, 0.35, 0.6)), 0x8f7650, mask);
      const worn = dye(shell, 0xd8c79c, 0.55 * bump(hoop, 1, 0.16) * soft(sin(a), 0, 0.7));
      const belly = dye(worn, 0xe1d3ae, soft(-sin(a), 0.2, 0.8));
      const old = dye(belly, 0x57503a, 0.35 * patchy(u * 14, a * 2));
      // New skin shows along the whole length of the seam, as if it could open again.
      const open = exp(-(((a - PI / 2) / (seam * 0.8)) ** 2)) * soft(u, 0.03, 0.1);
      return [dye(dye(old, 0xf3d9c0, open), 0x1d1710, soft(0.012 - u, 0, 0.006)), open * 0.9];
    },
    { closed: true },
  );
  // A brush of feelers under its front end, long enough to reach the ground.
  flesh.grows(0.25);
  for (let i = 0; i < 16; i++) {
    const a = (i / 15 - 0.5) * 2;
    const row = i % 2;
    const [x, z] = [a * 1.35, FRONT - 0.55 - 0.5 * a * a - row * 0.45];
    const drop = 2.75 + 0.3 * sin(i * 2.6);
    flesh.tube(
      Array.from({ length: 11 }, (_, k): Triple => {
        const t = k / 10;
        return [x * (1 + 0.35 * t), -0.75 - drop * t, z + 0.75 * sin(t * PI * 0.6)];
      }),
      (t) => 0.1 * (1 - 0.75 * t) * (1 + 0.12 * sin(t * 60)),
      ...([6, FEELER + i * 0.7] as const),
      (t) => [dye(0xa98d63, 0xefd7b0, soft(t, 0.3, 1)), 0.25 * soft(t, 0.8, 1)],
    );
  }
  // Two rows of small eyes, that only tell light from dark.
  flesh.grows(0);
  for (const side of [-1, 1])
    for (let i = 0; i < 4; i++) {
      const t = 0.045 + 0.022 * i;
      const a = 0.42 + 0.1 * i;
      const at: Triple = [
        side * cos(a) * hoopy(t) * 0.99,
        sin(a) * hoopy(t) * 0.99 + bowed(t) - 0.3,
        FRONT - t * LONG,
      ];
      flesh.knob(at, [0.11, 0.11, 0.11], 0x14110d, 0x2b2620, 0, 8);
    }
  // Three plates that lie over each other, at its end.
  flesh.grows(0.2);
  for (const [i, side] of [-1, 0, 1].entries())
    flesh.blade(
      9,
      (u) => {
        const wide = 0.42 * (0.4 + 0.6 * sin(min(1, u * 1.4 + 0.2) * PI * 0.5)) * rounded(u, 0.6);
        const y = -1.12 - 0.25 * u + 0.1 * (i === 1 ? 1 : 0);
        const x = side * (0.15 + 0.95 * u);
        const z = -6.1 - 1.7 * u + abs(side) * 0.35;
        return [[x + wide, y, z + side * wide * 0.5], [x - wide, y, z - side * wide * 0.5], 0.07];
      },
      (u) => [dye(0x8d7148, 0xd9c193, soft(u, 0.5, 1))],
      () => [0, 0],
      10,
    );
  flesh.grows(0);
  for (let i = 1; i <= LEGS; i++)
    flesh.leg(
      ...([i, 12, 34] as const),
      // Thick at the hip and at both joints, and a pad to stand on.
      (t) =>
        0.4 * (1 - 0.62 * t) +
        0.09 * bump(t, 0.36, 0.05) +
        0.07 * bump(t, 0.7, 0.04) +
        0.42 * bump(t, 1.02, 0.05),
      (t) => {
        const band = 0.5 + 0.5 * sin(t * 70);
        const shin = dye(0x7a5b39, 0xc4a878, 0.3 + 0.35 * band);
        return [dye(shin, 0x3d3324, soft(t, 0.86, 1))];
      },
    );
  return flesh.build();
}

// -------------------------------------------------------------------------------- The overcast

/** Half its width. */
export const WING = 11;

const soar: Frame = {
  fogScale: 0.55,
  head: `attribute vec3 live; varying float skinUnder, skinNight;\n${wings}`,
  normal: /* glsl */ `
    skinLight = live.y;
    skinNight = live.y;
    skinUnder = objectNormal.y;
    // One slow stroke goes from its middle out to both tips, down faster than up.
    vec3 skinSpread = position;
    if (limb.y < 0.5) {
      float skinArm = abs(position.x) / ${WING.toFixed(1)};
      skinSpread = skinWing(position, vec2(0.0), skinArm, 0.13 * skinDown(live.x).x - 0.04 * live.z,
        0.44 * skinDown(live.x - 1.5).x - 0.06 * live.z);
      skinSpread.z += 0.9 * skinArm * skinArm * (0.35 - skinDown(live.x - 1.5).y);
      objectNormal = skinWinged(objectNormal);
    }
  `,
  position: /* glsl */ `
    if (limb.y < 0.5) transformed = skinSpread;
    else if (limb.y < 1.5) {
      transformed.x += limb.x * limb.x * 1.1 * sin(live.x * 0.6 - limb.x * 3.0);
      transformed.y += limb.x * limb.x * 0.9 * sin(live.x * 0.5 - limb.x * 2.5 + 1.0);
    } else {
      // The two lobes at its mouth uncurl while it feeds.
      transformed.y -= limb.x * (0.55 * live.z + 0.08 * sin(live.x * 1.3));
    }
  `,
  shared: 'varying float skinUnder, skinNight;',
  tone: /* glsl */ `
    // Five gill slits on each side, underneath.
    float skinSlit = abs(fract((skinPoint.z + 0.35 * abs(skinPoint.x)) * 1.7) - 0.5) * 2.0;
    float skinGills = step(skinUnder, -0.3) * smoothstep(1.1, 1.35, abs(skinPoint.x)) * smoothstep(2.35, 2.1, abs(skinPoint.x))
      * smoothstep(-2.0, -1.8, skinPoint.z) * smoothstep(1.15, 0.95, skinPoint.z);
    diffuseColor.rgb *= 1.0 - 0.75 * skinGills * smoothstep(0.35, 0.12, skinSlit);
  `,
  shine: /* glsl */ `
    // Its belly is a night sky. No two of them have the same one, and by day there is hardly any of it.
    vec2 skinCell = skinPoint.xz * 1.15;
    float skinPick = skinHash(vec3(floor(skinCell), 9.0));
    float skinStar = length(fract(skinCell) - 0.2 - 0.6 * fract(skinPick * vec2(17.0, 43.0)));
    float skinTwinkle = 0.65 + 0.35 * sin(skinPick * 80.0 + skinPoint.x);
    skinShine += smoothstep(0.1, -0.5, skinUnder) * step(0.42, skinPick) * skinTwinkle * skinNight
      * (smoothstep(0.075, 0.02, skinStar) * (0.5 + 1.6 * step(0.86, skinPick)) + 0.12 * exp(-26.0 * skinStar * skinStar));
  `,
};

/** Twenty-two metres from tip to tip, and most of that is wing. */
function overcast(): BufferGeometry {
  const lead = (a: number) => 3.1 - 1.1 * a ** 1.2 - 5.6 * a ** 3.1;
  const trail = (a: number) => -3.3 + 1.15 * soft(a, 0.05, 0.4) - 2.6 * a ** 2.4;
  const thick = (a: number) => 0.95 * exp(-((a / 0.17) ** 2)) + 0.4 * (1 - a) ** 1.3 + 0.025;
  const flesh = new Flesh().patch(
    132,
    30,
    (u, v) => {
      // Points lie closer together where it is thick.
      const s = (u - 0.5) * 2;
      const x = sign(s) * abs(s) ** 1.15;
      const a = abs(x);
      const [front, back] = [lead(a), trail(a)];
      const [c, d] = [cos(v * TURN), sin(v * TURN)];
      const half = ((front - back) / 2) * (0.03 + 0.97 * rounded(a, 0.9));
      // Round in front, and thin behind.
      const depth = thick(a) * sign(d) * abs(d) ** 0.9 * (0.5 + 0.5 * soft(c, -1, 0.2));
      const y = depth * (d < 0 ? 0.62 : 1) - 0.25 * a;
      return [x * WING, y, (front + back) / 2 + half * c];
    },
    (u, v) => {
      const s = (u - 0.5) * 2;
      const a = abs(s) ** 1.15;
      const [c, d] = [cos(v * TURN), sin(v * TURN)];
      const x = s * WING;
      const cloud = patchy(x * 0.55, c * 3 + a * 4);
      const top = dye(0x2c3d49, 0x4b6170, cloud);
      // Pale hooks over its shoulders, and a pale edge behind.
      const hook = bump(a, 0.2, 0.09) * soft(c, 0.1, 0.75) * (1 - soft(c, 0.88, 1));
      const over = dye(dye(top, 0xc9d6d6, 0.8 * hook), 0x9fb1b6, 0.6 * soft(-c, 0.82, 1));
      const under = dye(
        0xd9e0dc,
        0x6b7f8a,
        soft(a, 0.45, 1) * 0.8 + 0.2 * cloud * soft(a, 0.1, 0.4),
      );
      const mouth = bump(a, 0, 0.13) * soft(c, 0.955, 0.985);
      return [dye(dye(under, over, soft(d, -0.12, 0.12)), 0x10161a, mouth), 0];
    },
    { closed: true },
  );
  flesh.grows(0.3);
  for (const side of [-1, 1])
    flesh.blade(
      12,
      (u) => {
        const x = side * (1.45 - 0.3 * u);
        const wide = 0.42 * rounded(u, 0.5);
        const y = -0.05 - 0.4 * u * u;
        return [
          [x + side * wide * 0.5, y + wide * 0.7, 2.7 + 1.7 * u],
          [x - side * wide * 0.4, y - wide * 0.7, 2.7 + 1.7 * u],
          0.12 * (1 - 0.5 * u),
        ];
      },
      (u) => [dye(0x3d515e, 0x9fb1b6, soft(u, 0.6, 1))],
      (u) => [u, 2],
      10,
    );
  flesh.grows(0.5).tube(
    Array.from({ length: 26 }, (_, k): Triple => [0, 0.12 - 0.1 * (k / 25), -2.9 - 9 * (k / 25)]),
    (t) => 0.2 * (1 - t) ** 0.8 + 0.02,
    ...([8, 1] as const),
    (t) => [dye(0x33454f, 0x8fa3aa, soft(t, 0.75, 1))],
  );
  flesh.grows(0);
  for (const side of [-1, 1])
    flesh.knob([side * 1.95, 0.02, 2.55], [0.2, 0.2, 0.26], 0x0b0e11, 0x1d2830, 0, 12);
  return flesh.build();
}

// ----------------------------------------------------------------------------------- The stoop

/** Metres between two joints of it. */
export const REACH = 1.2;
const JAW = 30;
const FIN = 1;

const hunt: Frame = {
  fogScale: 0.7,
  head: /* glsl */ `
    ${follow(REACH, JOINTS).head}
    uniform float skinBeat, skinPush, skinFold, skinGape;
  `,
  normal: /* glsl */ `
    ${follow(REACH, JOINTS).place}
    skinSide = normalize(cross(vec3(0.0, 1.0, 0.0), skinFore) + vec3(1e-4, 0.0, 0.0));
    skinTop = cross(skinFore, skinSide);
    float skinOpen = limb.y > ${(JAW - 0.5).toFixed(1)} ? 0.62 * skinGape : 0.0;
    float skinCs = cos(skinOpen), skinSn = sin(skinOpen);
    if (skinOpen > 0.0) objectNormal.yz = vec2(objectNormal.y * skinCs - objectNormal.z * skinSn, objectNormal.y * skinSn + objectNormal.z * skinCs);
    objectNormal = skinSide * objectNormal.x + skinTop * objectNormal.y + skinFore * objectNormal.z;
  `,
  position: /* glsl */ `
    if (skinOpen > 0.0) {
      vec2 skinHinge = vec2(-0.08, -2.05);
      vec2 skinArm = transformed.yz - skinHinge;
      transformed.yz = skinHinge + vec2(skinArm.x * skinCs - skinArm.y * skinSn, skinArm.x * skinSn + skinArm.y * skinCs);
    } else if (limb.y > 0.5) {
      // Spread to turn on, and laid back along its sides to fall on something.
      float skinTuck = 1.05 * skinFold * limb.x;
      vec2 skinRoot = vec2(sign(position.x) * 0.55, -3.6 - 5.4 * step(1.5, limb.y));
      vec2 skinArm = transformed.xz - skinRoot;
      float skinTurn = sign(position.x) * skinTuck;
      transformed.xz = skinRoot + vec2(skinArm.x * cos(skinTurn) + skinArm.y * sin(skinTurn),
        skinArm.y * cos(skinTurn) - skinArm.x * sin(skinTurn));
      transformed.y += limb.x * limb.x * 0.4 * sin(skinBeat * 0.5 - limb.y) * (1.0 - skinFold);
    }
    float skinBack = max(0.0, -position.z);
    transformed.x += (0.02 + 0.1 * skinPush) * max(0.0, skinBack - 3.0) * sin(skinBeat - skinBack * 0.5);
    transformed = skinMid + skinSide * transformed.x + skinTop * transformed.y
      + skinFore * (max(0.0, position.z) + transformed.z - position.z);
  `,
  shared: 'uniform float skinRun, skinAnger;',
  shine: /* glsl */ `
    // Nine lamps along each flank. They go from the tail to the head, faster and faster.
    float skinN = -skinPoint.z / 1.22 - 0.35;
    float skinLamp = length(vec2((fract(skinN) - 0.5) * 1.22, (skinPoint.y - 0.1) * 1.5));
    float skinOrder = fract(skinRun + floor(skinN) / 9.0);
    float skinOn = 0.25 + skinAnger * (0.5 + 3.2 * smoothstep(0.32, 0.0, skinOrder));
    float skinFlank = smoothstep(0.12, 0.3, abs(skinPoint.x)) * step(1.6, skinN) * step(skinN, 10.6);
    skinShine += skinFlank * skinOn * (smoothstep(0.17, 0.08, skinLamp) + 0.25 * exp(-9.0 * skinLamp * skinLamp));
  `,
};

/** Fifteen metres long, and as narrow as something that size can be. */
function stoop(): BufferGeometry {
  const rings = flowing(
    [
      ring(0, 0.05, 0.02, 0.1),
      ring(-0.12, 0.26, -0.03, 0.2, 2.4),
      ring(-0.7, 0.5, -0.06, 0.4, 2.5),
      ring(-1.6, 0.66, -0.12, 0.62, 2.4),
      ring(-2.6, 0.72, -0.55, 0.8, 2.2),
      ring(-3.8, 0.78, -0.78, 0.92),
      ring(-5.4, 0.76, -0.8, 0.9),
      ring(-7.2, 0.62, -0.66, 0.74),
      ring(-9, 0.45, -0.48, 0.56),
      ring(-11, 0.29, -0.31, 0.38),
      ring(-13, 0.16, -0.18, 0.22),
      ring(-14.6, 0.07, -0.1, 0.12),
      ring(-15.3, 0.03, -0.04, 0.05),
    ],
    0.2,
  );
  const coat = (y: number, z: number, around: number) => {
    const back = dye(0x26343f, 0x121a22, patchy(z * 1.4, y * 3));
    const flank = dye(back, 0x586b74, bump(around, -0.05, 0.28) * 0.55);
    return dye(flank, 0xaeb7b2, soft(-around, 0.35, 0.85) * 0.85);
  };
  const flesh = new Flesh().loft(rings, 26, (_x, y, z, around) => {
    // The roof of its mouth is dark, and shows when it opens.
    const roof = soft(-around, 0.4, 0.8) * soft(z, -2.1, -1.8);
    return [dye(coat(y, z, around), 0x4a2024, roof)];
  });
  // Its lower jaw, with a hinge of its own.
  flesh
    .grows(0)
    .loft(
      flowing(
        [
          ring(-0.05, 0.04, -0.12, -0.06),
          ring(-0.2, 0.22, -0.2, -0.05, 2.4),
          ring(-0.8, 0.42, -0.34, -0.07, 2.5),
          ring(-1.6, 0.58, -0.52, -0.1, 2.4),
          ring(-2.4, 0.6, -0.66, -0.12, 2.2),
          ring(-3, 0.45, -0.6, -0.2),
        ],
        0.16,
      ),
      22,
      (_x, y, z, around) => [dye(coat(y, z, min(around, -0.1)), 0x5a2629, soft(around, 0.45, 0.8))],
      [0, JAW],
    );
  // Long thin teeth, that cross in front.
  for (const side of [-1, 1])
    for (let i = 0; i < 7; i++) {
      const z = -0.18 - 0.2 * i;
      const x = side * (0.24 + 0.05 * i) * (i ? 1 : 0.6);
      const long = [0.34, 0.5, 0.3, 0.4, 0.26, 0.3, 0.2][i] ?? 0.3;
      flesh.tube(
        [
          [x, 0.02, z],
          [x * 1.12, -long * 0.6, z + 0.05],
          [x * 1.08, -long, z + 0.14],
        ],
        (t) => 0.034 * (1 - t) + 0.004,
        ...([5, 0] as const),
        () => [0xe8e4d2],
      );
      flesh.tube(
        [
          [x * 0.92, -0.12, z - 0.1],
          [x * 1.06, long * 0.3 - 0.1, z - 0.06],
          [x * 1.04, long * 0.55 - 0.1, z + 0.02],
        ],
        (t) => 0.03 * (1 - t) + 0.004,
        ...([5, JAW] as const),
        () => [0xe8e4d2],
      );
    }
  flesh.grows(0.35);
  for (const [n, z, long, wide] of [
    [1, -3.2, 3.4, 1.15],
    [2, -8.7, 1.5, 0.6],
  ] as const)
    for (const side of [-1, 1])
      flesh.blade(
        16,
        (u) => {
          const x = side * (0.42 + long * u);
          const lead = z - 1.9 * u ** 1.35 * (long / 3.4);
          const chord = wide * (0.12 + 0.88 * rounded(u, 0.15) * (1 - 0.35 * u));
          return [
            [x, -0.25 - 0.3 * u, lead],
            [x, -0.25 - 0.3 * u, lead - chord],
            0.09 * (1 - 0.8 * u),
          ];
        },
        (u, c) => [dye(dye(0x1b252e, 0x4d5f68, soft(c, 0.3, 1)), 0xa7b2ae, soft(u, 0.86, 1))],
        (u) => [max(0.001, u), n * FIN],
        12,
      );
  // A low ridge down its back, and a tail like a sickle.
  flesh.blade(
    26,
    (u) => {
      const z = -4.2 - 7.4 * u;
      const [, , high] = girthOf(rings, z);
      const up = 0.5 * sin(PI * u ** 0.7) * (0.75 + 0.25 * sin(u * 40));
      return [[0, high + up, z - 0.4], [0, high - 0.12, z], 0.05];
    },
    (_u, c) => [dye(0x4d5f68, 0x18212a, c)],
    () => [0, 0],
    6,
  );
  for (const up of [1, -1])
    flesh.blade(
      12,
      (u) => {
        const y = up * 1.7 * u;
        const lead = -14.3 - 1.5 * u ** 1.3;
        return [
          [0, y, lead],
          [0, y, lead - 0.62 * (0.1 + 0.9 * (1 - u) ** 0.8)],
          0.055 * (1 - 0.7 * u),
        ];
      },
      (u, c) => [dye(dye(0x1b252e, 0x4d5f68, c), 0xa7b2ae, soft(u, 0.85, 1))],
      () => [0, 0],
      8,
    );
  return flesh.eye([0.53, 0.33, -1.25], 0.1, 0x141b21, 0xc79a3e, 0.3).build();
}

// ------------------------------------------------------------------------------- The cleftjaw

/** How much of it can come out of the ground, and how high it carries its head. */
export const NECK = 3.5;
export const HEAD_UP = 1.35;

/** `live` is its beat, how far out it is, and how wide its mouth stands. */
const rear: Frame = {
  fogScale: 0.85,
  head: 'attribute vec3 live;',
  normal: /* glsl */ `
    skinLight = 0.15 + 1.5 * live.z;
    float skinOpen = limb.y > ${(JAW - 0.5).toFixed(1)} ? 0.85 * live.z : 0.0;
    float skinCs = cos(skinOpen), skinSn = sin(skinOpen);
    vec3 skinN = objectNormal;
    vec3 skinP = position;
    if (skinOpen > 0.0) {
      skinN.yz = vec2(skinN.y * skinCs - skinN.z * skinSn, skinN.y * skinSn + skinN.z * skinCs);
      vec2 skinArm = skinP.yz - vec2(-0.02, 2.78);
      skinP.yz = vec2(-0.02, 2.78) + vec2(skinArm.x * skinCs - skinArm.y * skinSn, skinArm.x * skinSn + skinArm.y * skinCs);
    }
    if (limb.x > 0.0) skinP.xy *= 1.0 + limb.x * 0.5 * live.z;
    // Straight up out of its hole, and then over to look level.
    float skinS = skinP.z - (1.0 - live.y) * ${NECK.toFixed(1)};
    float skinR = mix(0.62, 1.15, clamp(live.y, 0.0, 1.0)) * ${((HEAD_UP * 2) / 2.3).toFixed(3)};
    float skinA = clamp(skinS / skinR, 0.0, 1.5708);
    float skinC2 = cos(skinA), skinS2 = sin(skinA);
    objectNormal = vec3(skinN.x, skinN.y * skinS2 + skinN.z * skinC2, skinN.z * skinS2 - skinN.y * skinC2);
  `,
  position: /* glsl */ `
    float skinRest = max(0.0, skinS - skinR * 1.5708);
    float skinSway = smoothstep(0.0, 2.2, skinS);
    transformed = vec3(skinP.x,
      min(skinS, 0.0) + skinR * skinS2 + skinP.y * skinS2,
      skinR * (1.0 - skinC2) + skinRest - skinP.y * skinC2);
    transformed.x += skinSway * 0.16 * sin(live.x - skinS * 0.8);
    transformed.y += skinSway * 0.07 * sin(live.x * 0.7 - skinS);
  `,
};

/** All jaw at one end. The other end nobody has seen. */
function cleftjaw(): BufferGeometry {
  const rings = flowing(
    [
      ring(3.5, 0.03, 0.05, 0.1),
      ring(3.44, 0.12, 0, 0.16, 2.5),
      ring(3.2, 0.2, -0.02, 0.24, 2.5),
      ring(2.85, 0.27, -0.03, 0.33, 2.3),
      ring(2.5, 0.29, -0.24, 0.35),
      ring(2.1, 0.25, -0.26, 0.3),
      ring(1.4, 0.23, -0.24, 0.27),
      ring(0.6, 0.24, -0.25, 0.27),
      ring(-0.4, 0.23, -0.24, 0.26),
      ring(-1.5, 0.21, -0.22, 0.23),
    ],
    0.075,
  );
  const coat = (y: number, z: number, around: number) => {
    const spots = patchy(z * 9, y * 14 + around * 3);
    const skin = dye(0x7a4a35, 0x3a2a2a, soft(spots, 0.45, 0.62));
    return dye(skin, 0xd8b58c, soft(-around, 0.45, 0.95) * 0.8);
  };
  const flesh = new Flesh().loft(rings, 20, (_x, y, z, around) => {
    const roof = soft(-around, 0.4, 0.8) * soft(z, 2.75, 2.9);
    return [dye(coat(y, z, around), 0xe8823c, roof), 0.8 * roof];
  });
  flesh
    .grows(0)
    .loft(
      flowing(
        [
          ring(3.4, 0.04, -0.07, -0.03),
          ring(3.32, 0.13, -0.1, -0.03, 2.5),
          ring(3.05, 0.2, -0.16, -0.035, 2.5),
          ring(2.7, 0.26, -0.22, -0.05, 2.3),
          ring(2.4, 0.2, -0.22, -0.08),
        ],
        0.07,
      ),
      18,
      (_x, y, z, around) => [
        dye(coat(y, z, min(around, -0.1)), 0xe8823c, soft(around, 0.4, 0.75)),
        0.8 * soft(around, 0.4, 0.75),
      ],
      [0, JAW],
    );
  for (const side of [-1, 1])
    for (let i = 0; i < 6; i++) {
      const z = 3.38 - 0.1 * i;
      const x = side * (0.09 + 0.028 * i);
      const long = i % 2 ? 0.09 : 0.15;
      for (const [down, beat] of [
        [1, 0],
        [-1, JAW],
      ] as const)
        flesh.tube(
          [
            [x, down > 0 ? 0.01 : -0.05, z - (down > 0 ? 0 : 0.05)],
            [x * 1.08, -0.02 - down * long * 0.6, z - (down > 0 ? 0 : 0.05)],
            [x, -0.02 - down * long, z - 0.05],
          ],
          (t) => 0.014 * (1 - t) + 0.002,
          ...([5, beat] as const),
          () => [0xf0ead6],
        );
    }
  // A frill behind its head, that stands out when the mouth does.
  flesh.grows(0.12);
  for (let i = 0; i < 11; i++) {
    const a = -0.5 + (i / 10) * (PI + 1);
    const [c, s] = [cos(a), sin(a)];
    flesh.blade(
      7,
      (u) => {
        const r = 0.24 + 0.3 * u;
        const wide = 0.075 * rounded(u, 0.4) * (0.6 + 0.4 * u);
        const z = 2.28 - 0.34 * u;
        return [
          [c * r - s * wide, s * r + c * wide, z],
          [c * r + s * wide, s * r - c * wide, z],
          0.016,
        ];
      },
      (u) => [dye(0x5c3a30, 0xf0a458, soft(u, 0.35, 1)), 0.35 * soft(u, 0.6, 1)],
      (u) => [max(0.001, u), 0],
      8,
    );
  }
  return flesh.eye([0.235, 0.21, 2.98], 0.045, 0x3a2a2a, 0xf4d27a, 0.3).build();
}

/** Stones round the mouth of its hole, and what is left of its meals. */
function burrow(): BufferGeometry {
  // A low bank, thrown up and slumped again, that goes on under the bed on both of its sides.
  const bank = (a: number) => 0.62 + 0.05 * sin(2 * a + 0.8) + 0.035 * sin(5 * a);
  const heap = (a: number) => 0.13 + 0.035 * sin(3 * a + 2) + 0.025 * sin(4 * a + 0.4);
  const high = (r: number, a: number): number => {
    const off = r - bank(a);
    const slope = off < 0 ? exp(-((off / 0.13) ** 2)) : exp(-((off / 0.26) ** 2));
    const lumps = 0.018 * sin(r * 21 + 3 * sin(a * 3)) * sin(a * 13 + r * 7);
    return (
      heap(a) * slope +
      lumps * soft(slope, 0.05, 0.5) -
      0.05 +
      // The bed goes on through the hole, so the dark in there lies just over it.
      0.09 * soft(off, -0.1, -0.24) -
      0.3 * soft(r, 0.98, 1.24)
    );
  };
  const flesh = new Flesh().patch(
    24,
    56,
    (u, v) => {
      const a = v * TURN;
      const r = 0.02 + 1.2 * u;
      return [sin(a) * r, high(r, a), cos(a) * r];
    },
    (u, v) => {
      const a = v * TURN;
      const r = 0.02 + 1.2 * u;
      const wet = soft(r, bank(a) + 0.02, bank(a) - 0.16);
      const grit = 0.5 + 0.5 * sin(r * 47 + 2 * sin(a * 9)) * sin(a * 31);
      const deep = soft(r, bank(a) - 0.1, bank(a) - 0.24);
      return [dye(dye(dye(0x7b7263, 0x9a8f7a, grit * 0.6), 0x2e2a28, 0.85 * wet), 0x050506, deep)];
    },
    { closed: true },
  );
  flesh.grows(0.03);
  /** A stone that the sea has rounded. The bank lies up against the foot of it. */
  const stone = (a: number, r: number, size: number, own: number) => {
    const [x, y, z] = [sin(a) * r, high(r, a) + size * 0.16, cos(a) * r];
    const turn = own * 2.4;
    const [c, s] = [cos(turn), sin(turn)];
    flesh.patch(
      9,
      14,
      (u, v) => {
        const [off, round] = [u * PI, -v * TURN];
        const lump =
          1 +
          0.1 * sin(2 * round + own) * sin(off) +
          0.07 * sin(3 * round - own * 2) * sin(off) ** 2 +
          0.08 * cos(2 * off + own);
        const p = cos(round) * sin(off) * lump * size * 1.25;
        const q = sin(round) * sin(off) * lump * size * 0.92;
        return [x + p * c - q * s, y + cos(off) * lump * size * 0.68, z + p * s + q * c];
      },
      (u) => [
        dye(
          dye(0x57514a, [0x7d766a, 0x6c6a66, 0x857560][Math.round(own) % 3] ?? 0x7d766a, 1 - u),
          0xa39b88,
          0.4 * soft(u, 0.4, 0.05),
        ),
      ],
      { closed: true },
    );
  };
  for (let i = 0; i < 17; i++) {
    // The big ones lie apart, and the small ones have gathered against them.
    const big = i % 4 === 0;
    const a = i * 1.507 + 0.22 * sin(i * 5.1);
    const r = bank(a) + (big ? 0.03 : -0.02 + 0.3 * ((i * 0.618) % 1));
    stone(a, r, big ? 0.115 + 0.035 * sin(i * 2.3) : 0.035 + 0.03 * abs(sin(i * 3.3)), i + 0.5);
  }
  // Half shells, dropped where they were emptied. Each is a shallow bowl with ribs.
  for (let i = 0; i < 7; i++) {
    const a = i * 2.399 + 0.9;
    const r = bank(a) + 0.02 + 0.3 * ((i * 0.38) % 1);
    const size = 0.05 + 0.026 * abs(sin(i * 4.3));
    const [x, y, z] = [sin(a) * r, high(r, a), cos(a) * r];
    const [tip, turn] = [0.5 * sin(i * 3.7), i * 1.9];
    flesh.patch(
      8,
      22,
      (u, v) => {
        const round = -v * TURN;
        // Over the outside from the top to the lip, and back in under it.
        const out = u < 0.7 ? sin((u / 0.7) * PI * 0.5) : 1 - 0.55 * ((u - 0.7) / 0.3);
        const up = u < 0.7 ? cos((u / 0.7) * PI * 0.5) ** 0.8 : 0.12 * ((u - 0.7) / 0.3);
        const rib = 1 + 0.045 * cos(round * 11) * soft(out, 0.3, 1);
        const p = cos(round) * out * rib * size;
        const q = (sin(round) * out * rib * 0.82 - 0.24 * (1 - out)) * size;
        const h = up * size * 0.5;
        return [
          x + p * cos(turn) - q * sin(turn),
          y + h + tip * p * 0.6 + size * 0.05,
          z + p * sin(turn) + q * cos(turn),
        ];
      },
      (u, v) => {
        const years = 0.5 + 0.5 * sin(u * 38);
        const rib = 0.5 + 0.5 * cos(v * TURN * 11);
        return [dye(dye(0xcdbd9f, 0xa58d78, 0.7 * years), 0xece2cc, 0.6 * rib)];
      },
      { closed: true },
    );
  }
  return flesh.build();
}

// ------------------------------------------------------------------------------- The underhill

/** Metres between two joints of it. */
export const LINK = 1.4;
const FLIPPER = 1;
const GROWTH = 20;

const rest: Frame = {
  fogScale: 0.62,
  head: /* glsl */ `
    ${follow(LINK, JOINTS).head}
    ${wings}
    uniform float skinBeat, skinBreath, skinWake;
  `,
  normal: /* glsl */ `
    ${follow(LINK, JOINTS).place}
    skinSide = normalize(cross(vec3(0.0, 1.0, 0.0), skinFore) + vec3(1e-4, 0.0, 0.0));
    skinTop = cross(skinFore, skinSide);
    objectNormal = skinSide * objectNormal.x + skinTop * objectNormal.y + skinFore * objectNormal.z;
    skinLight = 0.35 + 0.9 * skinBreath;
  `,
  position: /* glsl */ `
    // All of it swells, and most of all in the middle.
    float skinBack = -position.z;
    float skinLung = exp(-pow((skinBack - 6.5) / 4.6, 2.0)) * skinBreath;
    transformed.x *= 1.0 + 0.07 * skinLung;
    transformed.y *= 1.0 + (transformed.y > 0.0 ? 0.2 : 0.04) * skinLung;
    if (limb.y > ${(GROWTH - 0.5).toFixed(1)}) {
      transformed.x += limb.x * 0.16 * sin(skinTime * 0.5 + limb.y * 1.7) + limb.x * 0.1 * sin(skinBeat);
      transformed.z += limb.x * 0.12 * cos(skinTime * 0.43 + limb.y);
    } else if (limb.x > 0.0) {
      // Down and back, and up again more slowly.
      vec2 skinOar = skinDown(skinBeat * 0.9 - limb.y - 0.5 * limb.x);
      transformed.y += skinWake * limb.x * limb.x * 1.25 * skinOar.x - (1.0 - skinWake) * 0.12 * limb.x;
      transformed.z += skinWake * limb.x * (0.9 * skinOar.y - 0.45) - (1.0 - skinWake) * 0.9 * limb.x * limb.x;
    }
    transformed.y += skinWake * 0.45 * smoothstep(9.0, 18.0, skinBack) * sin(skinBeat * 0.9 - skinBack * 0.25);
    transformed = skinMid + skinSide * transformed.x + skinTop * transformed.y
      + skinFore * (max(0.0, position.z) + transformed.z - position.z);
  `,
  tone: /* glsl */ `
    // What has settled on it in a very long time.
    float skinSilt = smoothstep(0.3, 1.1, skinPoint.y) * smoothstep(0.38, 0.66, skinNoise(skinPoint * 0.9 + 5.0));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.2, 0.19, 0.17), 0.7 * skinSilt);
    float skinFold = abs(fract(skinPoint.z * 1.6 + 0.2 * sin(skinPoint.y * 3.0)) - 0.5) * 2.0;
    diffuseColor.rgb *= 1.0 - 0.35 * smoothstep(0.25, 0.05, skinFold) * smoothstep(0.7, -0.3, skinPoint.y);
  `,
};

/** Eighteen metres, and shaped like a hill for as long as it lies there. */
function underhill(): BufferGeometry {
  const rings = flowing(
    [
      ring(0, 0.3, -0.35, 0),
      ring(-0.2, 0.95, -0.6, 0.25, 2.6),
      ring(-1, 1.5, -0.82, 0.68, 2.6),
      ring(-2.2, 1.75, -0.95, 1.05, 2.4),
      ring(-3.4, 1.95, -1.0, 1.4, 2.3),
      ring(-5, 2.65, -1.05, 1.95, 2.2),
      ring(-7, 3.05, -1.05, 2.3, 2.1),
      ring(-9, 2.85, -1.0, 2.15, 2.1),
      ring(-11, 2.2, -0.9, 1.65),
      ring(-13, 1.4, -0.7, 1.05),
      ring(-15, 0.75, -0.45, 0.6),
      ring(-16.8, 0.42, -0.25, 0.32),
      ring(-17.6, 0.2, -0.12, 0.16),
    ],
    0.32,
  );
  const flesh = new Flesh().loft(rings, 36, (x, y, z, around) => {
    const hide = dye(0x8d8a86, 0x5c5f66, patchy(z * 0.8, x * 0.9 + y));
    const back = dye(hide, 0x474a46, soft(around, 0.1, 0.75));
    const belly = dye(back, 0xd6cfc4, soft(-around, 0.25, 0.8) * 0.85);
    // A wide mouth that nobody has seen open.
    const lips = bump(y, -0.28 + 0.03 * z, 0.05) * soft(z, -2.2, -1.7);
    return [dye(belly, 0x1f1d1f, 0.85 * lips)];
  });
  flesh.grows(0.6);
  for (const [n, z, long, wide] of [
    [0, -4.6, 3.3, 2.1],
    [1.6, -10.4, 2.1, 1.5],
  ] as const)
    for (const side of [-1, 1]) {
      const [half] = girthOf(rings, z);
      flesh.blade(
        18,
        (u) => {
          const x = side * (half * 0.8 + long * u);
          const y = -0.6 - 0.22 * u;
          const chord = wide * (0.1 + 0.9 * rounded(u, 0.45)) * (1 + 0.3 * exp(-u / 0.1));
          const lead = z + chord * 0.45 - 0.8 * u;
          return [
            [x, y, lead],
            [x, y, lead - chord],
            0.3 * (1 - 0.72 * u) * (0.2 + 0.8 * rounded(u, 0.6)),
          ];
        },
        (u, c) => [dye(dye(0x666869, 0x8d8a86, soft(c, 0.4, 1)), 0xc9c1b4, soft(u, 0.75, 1) * 0.7)],
        (u) => [max(0.001, u), n + FLIPPER],
        14,
      );
    }
  // Its tail is one broad level paddle.
  flesh.patch(
    16,
    24,
    (u, v) => {
      const z = -15.9 - 2.5 * u;
      const wide = 0.45 + 1.75 * sin(PI * min(1, u * 0.86 + 0.08)) ** 0.8 * rounded(u, 0.75);
      const [c, s] = [cos(v * TURN), sin(v * TURN)];
      return [c * wide * (u > 0.999 ? 0.02 : 1), s * (0.26 * (1 - u) + 0.05), z];
    },
    (u, v) => [dye(0x5c5f66, 0xa8a29a, soft(abs(cos(v * TURN)), 0.8, 1) * 0.6 + 0.3 * u)],
    { closed: true },
  );
  // Caps and threads from the shore of the lake grow on it, as they would on any stone.
  flesh.grows(0.1);
  for (let i = 0; i < 46; i++) {
    const z = -2.6 - 10.6 * ((i * 0.618034) % 1);
    const [half, low, high] = girthOf(rings, z);
    const lean = sin(i * 7.13) * 0.72;
    const up = sqrt(1 - lean * lean);
    const [x, y] = [lean * half, (low + high) / 2 + ((high - low) / 2) * up];
    const size = 0.16 + 0.42 * abs(sin(i * 3.7)) ** 2.5;
    if (i % 3 === 0) {
      const tall = size * 2.4;
      flesh.tube(
        [0, 0.2, 0.4, 0.58, 0.7, 0.8, 0.9, 0.97, 1].map((t): Triple => [
          x + lean * tall * 0.4 * t,
          y - 0.06 + tall * t,
          z + 0.12 * sin(t * 3 + i),
        ]),
        (t) => (0.026 + 0.075 * bump(t, 0.84, 0.13)) * (0.7 + size),
        ...([6, GROWTH + (i % 7)] as const),
        (t) => [dye(0x77706a, 0x9fe6dc, soft(t, 0.55, 0.9)), 1.1 * soft(t, 0.6, 0.95)],
      );
    } else
      flesh.knob(
        [x, y - size * 0.1, z],
        [size * 1.5, size * 0.55, size * 1.35],
        ...([0x4e4a45, [0x8b8378, 0x6d7a70, 0x9a8f7c][i % 3] ?? 0x8b8378, 0, 9] as const),
      );
  }
  return flesh.eye([1.42, 0.2, -1.5], 0.09, 0x4a4b4e, 0x0d0e10, 0).build();
}

// ------------------------------------------------------------------------------------ All five

export const giantLooks: Readonly<Record<GiantHabit, Look>> = {
  walks_shelf: {
    name: 'giant-hoopback',
    body: hoopback,
    hide: { name: 'hoopback', frame: walk, marks: 1.6, depth: 0.32, glow: 0xffcf9a },
    material: () => hide(0.66),
  },
  soars_under: {
    name: 'giant-overcast',
    body: overcast,
    hide: { name: 'overcast', frame: soar, marks: 1.1, depth: 0.28, glow: 0xbfe0ff },
    material: () => hide(0.6),
  },
  haunts_walls: {
    name: 'giant-stoop',
    body: stoop,
    hide: { name: 'stoop', frame: hunt, marks: 3.2, depth: 0.35, glow: 0xff7a4a },
    material: () => hide(0.45),
  },
  rears_up: {
    name: 'giant-cleftjaw',
    body: cleftjaw,
    hide: { name: 'cleftjaw', frame: rear, marks: 9, depth: 0.4, glow: 0xff9440 },
    material: () => hide(0.5),
  },
  breathes_slowly: {
    name: 'giant-underhill',
    body: underhill,
    hide: { name: 'underhill', frame: rest, marks: 1.3, depth: 0.42, glow: 0x9fe6dc },
    material: () => hide(0.75),
  },
};

export const burrowLook: Look = {
  name: 'giant-burrow',
  body: burrow,
  hide: {
    name: 'burrow',
    frame: { head: '', normal: '', position: '' },
    // As on the smaller ones, which it has always taken its skin from.
    ...{ marks: 40, depth: 0.12, glow: 0xffffff },
  },
  material: () => hide(0.9),
};
