import { DoubleSide, Vector3, type BufferGeometry, type MeshStandardMaterial } from 'three';
import { girthAt, GIRTHS, LINKS, SHOULDER, SPACING, type Pose } from './elder-pose';
import { bump, dye, Flesh, flowing, rounded, soft, threaded } from './flesh';
import type { Point } from './round';
import { follow, hide, wings, type Frame, type Hide } from './skin';

type Triple = readonly [number, number, number];
const { abs, cos, max, min, PI, sign, sin, sqrt } = Math;

/** Lamps down each of its sides. The first is beside its eye. */
export const LAMPS = 16;
/** How far back the first of them is, and from each to the next. */
const [FIRST, NEXT] = [4.6, 1.86] as const;
/** Metres back from its lips to one of its lamps. */
export const lampAt = (i: number) => FIRST + NEXT * i;

/** In `limb.y`: a fore fin, a small hind one, and its tail. */
const [FORE, HIND, FLUKE] = [1, 2, 3] as const;
/** How far its fore fins reach from the shoulder. */
const REACH = 9.4;

const trunk = flowing(
  GIRTHS.map(([back, half, low, high]) => ({ z: -back, half, low, high, square: 2.2 })),
  0.62,
);

/** Both edges of its fore fin, so far out. The bones in it go by this as well. */
function finAt(u: number, side: number): readonly [lead: Triple, trail: Triple] {
  const root = Math.exp(-max(0, u - 0.08) / 0.1);
  const lead = SHOULDER[2] + 1.5 + 0.5 * root - 4.9 * u ** 1.55;
  const long = 3.3 * (1 - u) ** 0.5 * (1 - 0.32 * u) + 0.9 * root + 0.12;
  const x = side * (SHOULDER[0] + REACH * u);
  return [
    [x, SHOULDER[1], lead],
    [x, SHOULDER[1], lead - long],
  ];
}

/** Rows closer together towards the tip of a blade, so that it comes out round. */
const tipped = (v: number) => 1 - (1 - v) ** 1.8;

/** The old one, as it was: nose at z = 0, and all of it behind that. */
export function elder(): BufferGeometry {
  const steps = trunk.length - 1;
  const at = (u: number) => trunk[Math.round(u * steps)] ?? trunk[0];
  const line = (z: number, v: number): Triple => {
    const [half, low, high] = girthAt(-z);
    const turn = v * PI * 2;
    const [c, s] = [cos(turn), sin(turn)];
    // A keel down its back, in knuckles, lower and lower towards the tail.
    const keel = bump(turn, PI / 2, 0.17) * soft(-z, 15, 19) * (1 - soft(-z, 30, 35));
    const knuckle = 0.34 * keel * (0.55 + 0.45 * cos(z * 3.1)) * min(1, high);
    // Its brow stands out over its eyes, and its lips over its chin.
    const brow = 0.24 * bump(-z, 4.3, 1.3) * bump(abs(c), 0.86, 0.22) * soft(s, 0.1, 0.45);
    const y = (low + high) / 2 + ((high - low) / 2) * sign(s) * abs(s) ** 0.93;
    return [half * sign(c) * abs(c) ** 0.93 * (1 + brow), y + knuckle + 0.4 * brow, z];
  };
  const flesh = new Flesh().patch(
    steps,
    44,
    (u, v) => line(at(u)?.z ?? 0, v),
    (u, v) => {
      const z = at(u)?.z ?? 0;
      const up = sin(v * PI * 2);
      const wave = 0.14 * sin(z * 0.51) + 0.08 * sin(z * 1.27 + 2);
      // Dark over the back and pale under it, and gone white about the face with age.
      const back = dye(0x9fa8a4, 0x3c4a55, soft(up, -0.05 + wave, 0.55 + wave));
      const belly = dye(back, 0xd8d3c4, soft(-up, 0.1 - wave, 0.75));
      const face = 0.72 * soft(z, -6.4, -1.2) + 0.2 * soft(z, -11, -6);
      return [dye(belly, 0xdcdad0, face), 0];
    },
    { closed: true },
  );

  flesh.grows(0.9);
  for (const side of [1, -1])
    flesh.blade(
      30,
      (v) => {
        const u = tipped(v);
        const [lead, trail] = finAt(u, side);
        // Knuckles down the front of it, and a piece out of the back of one, a long time ago.
        const knob = 0.13 * max(0, sin(u * 34)) * soft(u, 0.12, 0.3) * (1 - soft(u, 0.86, 1));
        const torn = side < 0 ? 0.55 * bump(u, 0.58, 0.05) : 0;
        const [x, y, z] = trail;
        return [
          [lead[0], lead[1], lead[2] + knob],
          [x, y, z + torn * (lead[2] - z)],
          0.34 * (1 - u) ** 0.75 + 0.03,
        ];
      },
      (v, c) => {
        const u = tipped(v);
        const web = dye(0x46545e, 0xb4b8b0, soft(c, 0.1, 0.85) * 0.7 + 0.3 * soft(u, 0.6, 1));
        return [web, 0.7 * soft(c, 0.86, 1) * soft(u, 0.2, 0.5) * (1 - soft(u, 0.85, 0.96))];
      },
      (v) => [tipped(v), FORE],
      18,
    );
  // A small pair far back, and the wide flat tail.
  flesh.grows(0.4);
  for (const side of [1, -1])
    flesh.blade(
      9,
      (u) => {
        const [half] = girthAt(22.4);
        const x = side * (half * 0.7 + 2.3 * u);
        const lead = -21.6 - 1.7 * u ** 1.4;
        return [
          [x, -0.7 - 0.5 * u, lead],
          [x, -0.75 - 0.5 * u, lead - 1.5 * rounded(u, 0.3) - 0.05],
          0.14 * (1 - u) + 0.02,
        ];
      },
      (u, c) => [dye(0x46545e, 0xb4b8b0, soft(c, 0.3, 1)), 0.5 * soft(c, 0.86, 1) * u],
      (u) => [u, HIND],
      12,
    );
  for (const side of [1, -1])
    flesh.blade(
      22,
      (v) => {
        const u = tipped(v);
        const x = side * (0.12 + 4.5 * u);
        const lead = -32.9 - 2.9 * u ** 1.25 + 0.2 * sin(u * PI);
        const notch = 0.75 * bump(u, 0.02, 0.09);
        const long = (3.1 - 0.4 * u) * rounded(u, 0.12) ** 0.9 - notch * (1 - u) + 0.03;
        return [
          [x, 0.02, lead],
          [x, 0.02, lead - long * (1 + 0.05 * sin(u * 23))],
          0.2 * (1 - u) ** 0.8 + 0.02,
        ];
      },
      (u, c) => [
        dye(0x3f4d57, 0xc3c4b8, 0.8 * soft(c, 0.45, 1) + 0.2 * u),
        0.6 * soft(c, 0.88, 1) * soft(u, 0.1, 0.3) * (1 - soft(u, 0.8, 0.95)),
      ],
      (v) => [tipped(v), FLUKE],
      14,
    );

  // What has settled on its brow and its lips over all this time.
  flesh.grows(0);
  for (let i = 0; i < 46; i++) {
    const own = (n: number) => (((sin(i * 12.99 + n * 78.2) * 43758.5) % 1) + 1) % 1;
    const z = i < 30 ? -0.7 - 5.6 * own(1) : -7 - 13 * own(1);
    const v = 0.25 + (i < 30 ? 0.2 : 0.13) * (own(2) - 0.5) * 2;
    const [x, y] = line(z, v);
    const size = 0.07 + 0.13 * own(3) ** 2;
    const stone: Triple = [size, size * 0.62, size];
    flesh.knob([x, y - 0.02, z], stone, 0x8d8a78, 0xcac4b0, 0, 8, 0.24);
  }
  const [half] = girthAt(4.4);
  return flesh.eye([half * 0.955, -0.12, -4.05], 0.2, 0x5d6468, 0xb98a4a, 0.55).build();
}

/**
 * The same sums as `Pose.lay`. `fallFins` is how far its fins are raised, and `fallRot` how much of it
 * has gone, from 0 to 1. Its lamps go out from the last one forward: `fallLit` is how many still burn.
 */
const frame: Frame = {
  fogScale: 0.6,
  head: /* glsl */ `
    ${follow(SPACING, LINKS).head}
    ${wings}
    uniform vec3 fallSides[${String(LINKS)}];
    uniform vec4 fallFins;
    uniform float fallTail, fallBeat, fallLife, fallRot;
    varying float skinWeb;
  `,
  normal: /* glsl */ `
    ${follow(SPACING, LINKS).place}
    int skinLast = ${String(LINKS - 1)};
    vec3 skinFlank = mix(fallSides[clamp(skinI, 0, skinLast)], fallSides[clamp(skinI + 1, 0, skinLast)], skinT);
    skinTop = normalize(cross(skinFore, skinFlank));
    skinSide = cross(skinTop, skinFore);
    skinWeb = limb.x;
    skinLight = fallLife;
    vec3 skinOut = objectNormal;
    vec3 skinOpen = position;
    if (limb.x > 0.0 && limb.y < 1.5) {
      vec2 skinRaised = position.x > 0.0 ? fallFins.xy : fallFins.zw;
      skinOpen = skinWing(position, vec2(${SHOULDER[0].toFixed(3)}, ${SHOULDER[1].toFixed(3)}), limb.x, skinRaised.x, skinRaised.y);
      objectNormal = skinWinged(objectNormal);
    } else if (limb.y > 2.5) {
      skinOpen.y += limb.x * limb.x * fallTail;
    } else if (limb.y > 1.5) {
      skinOpen.y += limb.x * limb.x * 1.3 * fallFins.y;
    }
    objectNormal = skinSide * objectNormal.x + skinTop * objectNormal.y + skinFore * objectNormal.z;
  `,
  position: /* glsl */ `
    transformed = skinOpen;
    if (limb.y < 0.5) {
      // It breathes while it lives. Later it falls in between its ribs, and then down over them.
      float skinRib = 0.5 + 0.5 * cos((-position.z - 7.6) * ${((PI * 2) / 1.16).toFixed(4)});
      float skinChest = smoothstep(6.6, 8.4, -position.z) * smoothstep(21.6, 19.8, -position.z);
      float skinSunk = smoothstep(0.02, 0.4, fallRot);
      transformed += skinOut * (0.05 * fallLife * skinChest * sin(skinTime * 0.42)
        - skinSunk * (0.08 + skinChest * 0.2 * (1.0 - skinRib)) * smoothstep(0.3, 1.5, -position.z));
    }
    transformed = skinMid + skinSide * transformed.x + skinTop * transformed.y
      + skinFore * (max(0.0, position.z) + transformed.z - position.z);
  `,
  shared: 'varying float skinWeb; uniform float fallRot, fallLife, fallLit, fallWave, fallSong;',
  tone: /* glsl */ `
    float skinBack = -skinPoint.z;
    float skinNear = smoothstep(30.0, 5.0, length(vViewPosition));
    float skinBody = 1.0 - step(0.0001, skinWeb);
    if (fallRot > 0.0) {
      // It goes where it is thin first, and last of all over its head and along its back.
      float skinHold = 0.3 + 0.5 * skinMark + 0.24 * skinFine - 0.3 * smoothstep(0.1, 0.5, skinWeb)
        + skinBody * (0.12 * smoothstep(7.0, 3.0, skinBack) + 0.12 * smoothstep(0.6, 2.4, skinPoint.y)
          - 0.12 * smoothstep(20.0, 30.0, skinBack));
      float skinGone = fallRot * 1.16 - 0.06;
      if (skinHold < skinGone) discard;
      float skinEdge = smoothstep(0.16, 0.0, skinHold - skinGone);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.41, 0.36), 0.6 * smoothstep(0.0, 0.3, fallRot));
      diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.52, 0.36, 0.3), vec3(0.74, 0.7, 0.6), skinFine), 0.85 * skinEdge);
      if (!gl_FrontFacing) diffuseColor.rgb = vec3(0.2, 0.085, 0.07) * (0.6 + 0.7 * skinFine);
    }
    // Its throat is in long folds, that end under its chest.
    float skinFold = abs(fract(atan(skinPoint.x, -skinPoint.y) * 7.0) - 0.5) * 2.0;
    float skinThroat = skinBody * smoothstep(1.2, 2.2, skinBack) * smoothstep(17.0, 13.5, skinBack) * smoothstep(-0.7, -1.3, skinPoint.y);
    diffuseColor.rgb *= 1.0 - 0.5 * skinNear * skinThroat * smoothstep(0.74, 0.98, skinFold);
    // Its mouth goes far back, and up at the end.
    float skinJaw = skinPoint.y + 0.42 - 0.035 * skinBack * skinBack * smoothstep(1.5, 3.4, skinBack);
    float skinLips = skinBody * smoothstep(3.75, 3.4, skinBack);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.05, 0.05, 0.055), 0.9 * skinLips * smoothstep(0.075, 0.02, abs(skinJaw)));
    // Everything that it ever ran into is still written on it.
    float skinScar = smoothstep(0.035, 0.0, abs(skinNoise(vec3(skinPoint.y * 1.5 + skinPoint.z * 0.7, skinPoint.x, skinPoint.z * 0.25)) - 0.5))
      * smoothstep(0.42, 0.62, skinNoise(skinPoint * 0.4 + 5.0));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.8, 0.78, 0.73), 0.55 * skinScar * skinNear);
  `,
  shine: /* glsl */ `
    // One lamp behind another down each side of it, as large as a dinner plate and smaller to the tail.
    float skinRow = (-skinPoint.z - ${FIRST.toFixed(2)}) / ${NEXT.toFixed(2)};
    float skinLamp = clamp(floor(skinRow + 0.5), 0.0, ${(LAMPS - 1).toFixed(1)});
    float skinWide = mix(0.27, 0.1, skinLamp / ${(LAMPS - 1).toFixed(1)});
    float skinOff = length(vec2((skinRow - skinLamp) * ${NEXT.toFixed(2)}, skinPoint.y - 0.08)) / skinWide;
    float skinBurns = clamp(fallLit - skinLamp, 0.0, 1.0);
    float skinPass = 0.9 + 0.8 * fallLife + 2.2 * fallSong * exp(-pow((skinLamp - fallWave) / 1.6, 2.0));
    float skinDisc = smoothstep(1.0, 0.72, skinOff) * (1.0 - 0.75 * smoothstep(0.62, 0.45, abs(skinOff - 0.12)))
      + 0.9 * smoothstep(0.42, 0.2, skinOff) + 0.2 * exp(-0.55 * skinOff * skinOff);
    float skinFlank = step(skinWeb, 0.0001) * smoothstep(0.55, 0.8, abs(normalize(vec2(skinPoint.x, skinPoint.y)).x));
    skinShine = skinGlowing * (0.35 + 0.65 * fallLife) + skinDisc * skinFlank * skinBurns * skinPass;
  `,
};

export const elderHide: Omit<Hide, 'uniforms'> = {
  ...{ name: 'elder', frame, marks: 0.62, depth: 0.42, glow: 0xffc476 },
};
/** Its skin has two sides once there are holes in it. */
export function elderSkin(): MeshStandardMaterial {
  const material = hide(0.74);
  material.side = DoubleSide;
  return material;
}

/** Everything that the skin is told in every frame. */
export const elderLaid = () => ({
  skinSpine: { value: Array.from({ length: LINKS }, () => new Vector3()) },
  fallSides: { value: Array.from({ length: LINKS }, () => new Vector3(1, 0, 0)) },
  fallFins: { value: [0, 0, 0, 0] },
  fallTail: { value: 0 },
  fallBeat: { value: 0 },
  fallLife: { value: 1 },
  fallLit: { value: LAMPS },
  fallWave: { value: -9 },
  fallSong: { value: 0 },
  fallRot: { value: 0 },
});

/** Ribs on each side, how far back the first pair is, and from each to the next. */
export const RIBS = 12;
const [CAGE, GAP] = [7.6, 1.16] as const;

const BONE = 0xe2dac4;
const STAIN = 0x8f8a6c;
const DARK = 0x3d3a2c;

/** Where its backbone is, so far back. */
const spineAt = (back: number): number => {
  const [, low, high] = girthAt(back);
  return high * 0.7 + low * 0.02;
};

/** One rib from the backbone round and down to the bed, on one side. */
export function ribAt(i: number, side: number): Triple[] {
  const back = CAGE + i * GAP;
  const [half, low, high] = girthAt(back);
  const [mid, tall] = [(low + high) / 2, (high - low) / 2];
  const lean = 0.95 + 0.5 * sin(i * 2.1 + side);
  const line: Triple[] = [[side * 0.2, spineAt(back), -back]];
  for (let n = 0; n <= 7; n++) {
    const t = n / 7;
    const a = 1.12 - 2.42 * t;
    line.push([side * half * 0.9 * cos(a), mid + tall * 0.9 * sin(a), -back - lean * t ** 1.3]);
  }
  return line;
}

/**
 * What is inside of it, in the same place as the flesh round it. `fine` is for the eye. The other is
 * for whoever swims against it, and for whatever settles on it.
 */
export function elderBones(fine = true): BufferGeometry {
  const flesh = new Flesh();
  const round = (sides: number) => (fine ? sides : 5);
  const tube = (
    points: readonly Triple[],
    half: (t: number) => number,
    sides: number,
    limb = 0,
    stain = 0.3,
  ) =>
    flesh.tube(fine ? threaded(points, 3) : points, half, round(sides), limb, (t) => [
      dye(BONE, STAIN, stain * (0.5 + 0.5 * sin(t * 9 + (points[0]?.[2] ?? 0)))),
    ]);

  // Its backbone: one drum behind another, each with a waist, from the skull to where its tail was.
  const drums = 33;
  const [from, to] = [6.1, 35.2];
  const each = (to - from) / drums;
  const count = fine ? drums * 6 : 30;
  flesh.tube(
    Array.from({ length: count + 1 }, (_, n): Triple => {
      const back = from + ((to - from) * n) / count;
      return [0, spineAt(back), -back];
    }),
    (t) => {
      const back = from + (to - from) * t;
      const drum = fine ? abs(sin(((back - from) / each) * PI)) ** 0.4 : 1;
      return (0.34 - 0.27 * soft(back, 17, 35)) * (0.62 + 0.38 * drum);
    },
    ...[round(12), 0],
    (t) => {
      const drum = abs(sin(t * drums * PI)) ** 0.4;
      return [dye(DARK, BONE, 0.2 + 0.8 * drum)];
    },
  );
  for (let i = 0; i < drums - 3; i++) {
    const back = from + (i + 0.5) * each;
    const [, , high] = girthAt(back);
    const y = spineAt(back);
    const thick = 0.12 - 0.075 * soft(back, 16, 34);
    // What stood up out of each of them, with most of its muscle on it.
    tube(
      [
        [0, y + 0.1, -back],
        [0, y + (high - y) * 0.6, -back - 0.16],
        [0.03 * sin(i * 3), high * (0.97 + 0.04 * sin(i * 5)), -back - 0.4],
      ],
      (t) => thick * (1 - 0.35 * t),
      6,
    );
    if (back < 21) continue;
    for (const side of [1, -1])
      tube(
        [
          [side * 0.1, y, -back],
          [side * girthAt(back)[0] * 0.62, y - 0.08, -back - 0.12],
        ],
        (t) => thick * (1 - 0.4 * t),
        6,
      );
  }

  for (let i = 0; i < RIBS; i++)
    for (const side of [1, -1]) {
      // One of them came away and lies beside it, and one was broken off.
      if (i === 8 && side > 0) continue;
      const line = ribAt(i, side);
      const half = (t: number) => (0.105 + 0.07 * sin(min(1, t * 1.25) * PI)) * (1 - 0.3 * t ** 3);
      tube(i === 4 && side < 0 ? line.slice(0, 6) : line, half, 9);
    }
  const floor = girthAt(17)[1];
  tube(
    ribAt(8, 1).map(([x, y, z], n): Triple => [
      4.4 + 0.25 * y + 0.2 * x,
      floor + 0.22,
      z + 0.35 * n,
    ]),
    (t) => 0.1 + 0.06 * sin(t * PI),
    ...([9, 0, 0.7] as const),
  );

  // The blades of its shoulders, and its arms: one bone, two, and then four long fingers.
  for (const side of [1, -1]) {
    flesh.patch(
      fine ? 10 : 4,
      fine ? 14 : 6,
      (u, v) => {
        const turn = -v * PI * 2;
        const wide = 0.06 + 0.85 * sqrt(max(0, soft(u, -0.25, 0.7) - u ** 7));
        return [
          side * (2.95 + 0.25 * sin(u * PI)) + 0.075 * sin(turn),
          -1.0 + 2.5 * u,
          SHOULDER[2] - 0.2 - 0.5 * u + wide * cos(turn),
        ];
      },
      (u, v) => [dye(BONE, STAIN, 0.5 * soft(abs(cos(v * PI * 2)), 0.4, 1) + 0.2 * u)],
      { closed: true },
    );
    const inside = (u: number, chord: number): Triple => {
      const [lead, trail] = finAt(u, side);
      return [lead[0], lead[1], lead[2] + (trail[2] - lead[2]) * chord];
    };
    const arm = (points: readonly (readonly [u: number, c: number])[], thick: number) => {
      const [first, last] = [points[0]?.[0] ?? 0, points.at(-1)?.[0] ?? 1];
      const line = points.map(([u, c]) => inside(u, c));
      flesh.patch(
        (fine ? 4 : 1) * (line.length - 1),
        round(8),
        (t, v) => {
          const f = t * (line.length - 1);
          const i = min(line.length - 2, Math.floor(f));
          const [a, b] = [line[i] ?? line[0], line[i + 1] ?? line[0]];
          if (!a || !b) return [0, 0, 0];
          const s = f - i;
          // Every bone is thicker at both of its ends.
          const wide = thick * (1 - 0.6 * t) * (0.62 + 0.38 * abs(cos(s * PI)) ** 2);
          const turn = side * v * PI * 2;
          return [
            a[0] + (b[0] - a[0]) * s,
            a[1] + wide * sin(turn),
            a[2] + (b[2] - a[2]) * s + wide * 1.25 * cos(turn),
          ];
        },
        (t) => {
          const joint = abs(cos(t * (line.length - 1) * PI)) ** 14;
          return [dye(BONE, DARK, 0.55 * joint + 0.12)];
        },
        // How far out it is, so that it lies as the fin round it did.
        { closed: true, limb: (t) => [max(0.001, first + (last - first) * t), FORE] },
      );
    };
    arm([[0.01, 0.4], [0.2, 0.42]], 0.27); // prettier-ignore
    arm([[0.21, 0.32], [0.42, 0.3]], 0.17); // prettier-ignore
    arm([[0.21, 0.56], [0.41, 0.58]], 0.15); // prettier-ignore
    for (const [k, c] of [0.16, 0.38, 0.6, 0.82].entries()) {
      const end = [0.95, 0.99, 0.86, 0.7][k] ?? 0.8;
      const bones = 5 - (k > 2 ? 1 : 0);
      arm(
        Array.from({ length: bones + 1 }, (_, n) => {
          const u = 0.44 + ((end - 0.44) * n) / bones;
          return [u, 0.44 + (c - 0.44) * soft(u, 0.36, 0.6)] as const;
        }),
        0.125,
      );
    }
  }

  // Its skull: a dome behind, two holes that its eyes were in, and a long flat beak in three beams.
  const dome = flowing(
    [
      { z: -1.5, half: 0.3, low: 0.02, high: 0.2, square: 2.6 },
      { z: -2.2, half: 0.85, low: -0.04, high: 0.34, square: 2.8 },
      { z: -3.2, half: 1.25, low: -0.14, high: 0.62, square: 2.8 },
      { z: -3.8, half: 1.4, low: -0.26, high: 0.86, square: 2.6 },
      { z: -4.5, half: 2.05, low: -0.5, high: 1.12, square: 2.7 },
      { z: -5.3, half: 1.95, low: -0.58, high: 1.32, square: 2.3 },
      { z: -6.0, half: 1.25, low: -0.35, high: 1.45, square: 2.2 },
      { z: -6.5, half: 0.5, low: 0.4, high: 1.4, square: 2 },
    ],
    fine ? 0.16 : 0.8,
  );
  flesh.loft(dome, fine ? 30 : 10, (x, y, z) => {
    const socket = bump(z, -3.85, 0.34) * bump(y, 0.12, 0.3) * soft(abs(x), 1.05, 1.35);
    const seam = bump(x, 0, 0.05) + bump(z, -5.1 + 0.12 * sin(x * 9), 0.05);
    return [
      dye(dye(dye(STAIN, BONE, soft(y, -0.6, 0.3)), 0x14130e, 1.4 * socket), DARK, 0.5 * seam),
    ];
  });
  const beams: readonly (readonly Triple[])[] = [
    [
      [0, 0.42, -3.7],
      [0, 0.3, -2.2],
      [0, 0.02, -0.5],
    ],
    ...[1, -1].map((side): Triple[] => [
      [side * 1.42, 0.12, -4.0],
      [side * 1.2, 0.12, -2.6],
      [side * 0.72, 0.0, -1.15],
      [side * 0.2, -0.12, -0.3],
    ]),
  ];
  beams.forEach((beam, i) => tube(beam, (t) => (i ? 0.27 : 0.22) * (1 - 0.55 * t), 9));
  for (const side of [1, -1])
    tube(
      [
        [side * 1.8, -0.35, -5.4],
        [side * 2.25, -0.62, -4.1],
        [side * 2.1, -0.8, -2.5],
        [side * 1.3, -0.76, -0.9],
        [side * 0.18, -0.62, -0.1],
      ],
      (t) => 0.27 * (1 - 0.45 * t) * (1 + 0.5 * bump(t, 0.12, 0.08)),
      10,
    );
  return flesh.build();
}

/** Lays bones in the pose that they came to rest in, `from` some place. Returns the same geometry. */
export function laidOut(bones: BufferGeometry, rest: BufferGeometry, pose: Pose, from: Triple) {
  const [points, still, limbs] = [
    bones.getAttribute('position'),
    rest.getAttribute('position'),
    rest.getAttribute('limb'),
  ];
  const at: Point = [0, 0, 0];
  for (let i = 0; i < still.count; i++) {
    const along = limbs.getY(i) === FORE ? limbs.getX(i) : 0;
    pose.lay([still.getX(i), still.getY(i), still.getZ(i)], along, at);
    points.setXYZ(i, at[0] - from[0], at[1] - from[1], at[2] - from[2]);
  }
  points.needsUpdate = true;
  bones.computeVertexNormals();
  bones.computeBoundingSphere();
  return bones;
}

/** `fallMoss` is how long all of this has been lying there, from 0 to 1. */
export const bonesHide: Omit<Hide, 'uniforms'> = {
  name: 'elder-bones',
  frame: {
    ...{ fogScale: 0.75, head: '', normal: '', position: '' },
    shared: 'uniform float fallMoss;',
    tone: /* glsl */ `
      float skinDust = skinNoise(skinPoint * 1.9);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.5, 0.24, 0.13), 0.3 * smoothstep(0.55, 0.8, skinDust) * smoothstep(0.0, 0.2, fallMoss));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.87, 0.8), 0.6 * smoothstep(0.6, 0.72, skinMark) * smoothstep(0.03, 0.12, fallMoss) * smoothstep(0.75, 0.4, fallMoss));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.17, 0.24, 0.19), 0.62 * smoothstep(0.75 - 0.5 * fallMoss, 0.95 - 0.4 * fallMoss, 0.55 * skinDust + 0.45 * skinFine));
    `,
  },
  ...{ marks: 3.2, depth: 0.4, glow: 0x000000 },
};
