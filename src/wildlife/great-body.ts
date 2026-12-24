import type { BufferGeometry } from 'three';
import { bump, dye, Flesh, flowing, soft, type Ring } from './flesh';
import { follow, hide, wings, type Frame } from './skin';

type Triple = readonly [number, number, number];
const { abs, cos, exp, max, min, PI, sign, sin, sqrt } = Math;
const TURN = PI * 2;

/** Joints of the great one, and how far apart they are. */
export const LINKS = 20;
export const SPACING = 2.7;
/** Fifty-one metres from its lips to the end of its tail. */
export const LENGTH = SPACING * (LINKS - 1);
/** Its four chambers, from the lowest note to the highest: how far back, how long and how deep. */
export const CHAMBERS: readonly (readonly [back: number, half: number, deep: number])[] = [
  [13.6, 2.5, 1.05],
  [9.6, 1.9, 0.9],
  [6.5, 1.45, 0.72],
  [4.1, 1.1, 0.52],
];

/** In `limb.y`: a fore fin, the long fins of its sides, and from there on its chambers. */
const SIDE = 10;
const CHAMBER = 20;

const ring = (z: number, half: number, low: number, high: number, square = 2): Ring => ({
  ...{ z, half, low, high, square },
});
/** One smooth line from its lips to the end of its tail. */
const rings: readonly Ring[] = flowing(
  [
    ring(0.02, 0.004, -0.144, -0.136),
    ring(-0.03, 0.42, -0.37, 0.05, 2.2),
    ring(-0.25, 0.92, -0.61, 0.26, 2.4),
    ring(-0.9, 1.5, -0.93, 0.62, 2.4),
    ring(-2.0, 1.95, -1.2, 0.98, 2.3),
    ring(-3.5, 2.2, -1.42, 1.28, 2.2),
    ring(-5.5, 2.32, -1.62, 1.52),
    ring(-8, 2.36, -1.78, 1.72),
    ring(-11, 2.4, -1.92, 1.9),
    ring(-14, 2.42, -2.0, 2.04),
    ring(-17, 2.38, -2.0, 2.08),
    ring(-20, 2.26, -1.88, 2.0),
    ring(-23, 2.06, -1.68, 1.84),
    ring(-26, 1.82, -1.46, 1.62),
    ring(-29, 1.56, -1.24, 1.38),
    ring(-32, 1.3, -1.02, 1.14),
    ring(-35, 1.05, -0.82, 0.92),
    ring(-38, 0.82, -0.64, 0.72),
    ring(-41, 0.61, -0.48, 0.54),
    ring(-44, 0.43, -0.34, 0.38),
    ring(-47, 0.27, -0.21, 0.24),
    ring(-49.5, 0.14, -0.1, 0.12),
    ring(-LENGTH, 0.02, -0.01, 0.02),
  ],
  0.62,
);
/** Half as wide as it is, the lowest it goes and the highest, this far back. */
function girth(z: number): readonly [half: number, low: number, high: number, square: number] {
  for (let i = 1; i < rings.length; i++) {
    const [a, b] = [rings[i - 1], rings[i]];
    if (!a || !b || z < b.z) continue;
    const t = min(1, max(0, (a.z - z) / (a.z - b.z)));
    const at = (k: 'half' | 'low' | 'high') => a[k] + (b[k] - a[k]) * t;
    return [at('half'), at('low'), at('high'), a.square ?? 2];
  }
  return [0.02, -0.01, 0.02, 2];
}

/** Which chamber lies under its skin here, and how much of its swelling: 1 in the middle of it. */
function swelling(z: number, turn: number): readonly [much: number, chamber: number] {
  let best: readonly [number, number] = [0, 0];
  // All of it is under its throat, and it is gone before it comes up to the flanks.
  const hang = soft(-sin(turn), 0.12, 0.95);
  CHAMBERS.forEach(([back, half], n) => {
    const off = min(1, abs(-z - back) / (half * 1.12));
    const much = (0.5 + 0.5 * cos(off * PI)) ** 0.8 * hang;
    if (much > best[0]) best = [much, n];
  });
  return best;
}

/** A point of its skin: so far back, and `turn` radians round from its left side over its back. */
function skinAt(z: number, turn: number): Triple {
  const [half, low, high, square] = girth(z);
  const [c, s] = [cos(turn), sin(turn)];
  const [x, y] = [sign(c) * abs(c) ** (2 / square), sign(s) * abs(s) ** (2 / square)];
  const [much, n] = swelling(z, turn);
  const deep = much * (CHAMBERS[n]?.[2] ?? 0);
  return [half * x * (1 + 0.1 * deep), (low + high) / 2 + ((high - low) / 2) * y - deep, z];
}

/** The great one. Its nose is at z = 0, and all of it lies behind that. */
export function greatOne(): BufferGeometry {
  const line = (u: number) => rings[Math.round(u * (rings.length - 1))]?.z ?? 0;
  const flesh = new Flesh().patch(
    rings.length - 1,
    48,
    (u, v) => skinAt(line(u), v * TURN),
    (u, v) => {
      const [z, around] = [line(u), sin(v * TURN)];
      const [much] = swelling(z, v * TURN);
      // The colour of deep water on top. Its flanks are as pale as if something had polished them,
      // and its belly has the stain of the bed on it.
      const wave = 0.12 * sin(z * 0.43) + 0.07 * sin(z * 1.13 + 2);
      const back = dye(0xb9c6c9, 0x64798a, soft(around, 0.12 + wave, 0.8 + 0.5 * wave));
      const flank = dye(back, 0xecebe2, 0.75 * bump(around, -0.06, 0.24));
      const belly = dye(flank, 0xcfc3ac, soft(around, -0.45, -0.95) * 0.8);
      const throat = dye(belly, 0xf3e2d8, much);
      return [dye(throat, 0xf1ece0, 0.8 * soft(z, -1.1, -0.1)), 0.02 + 0.2 * much];
    },
    {
      closed: true,
      limb: (u, v) => {
        const [much, n] = swelling(line(u), v * TURN);
        return much > 0.002 ? [much, CHAMBER + n] : [0, 0];
      },
    },
  );

  // Fore fins, long and swept back. Something took a piece out of the left one, a long time ago.
  flesh.grows(0.8);
  for (const side of [1, -1])
    flesh.blade(
      40,
      (u) => {
        const [half] = girth(-15);
        const out = half * 0.5 + 4.25 * u ** 0.9;
        const wide = (1 - u) ** 0.62 + 0.035;
        // It comes out of its flank a fifth of the way along, and is broadest there.
        const root = exp(-max(0, u - 0.17) / 0.09);
        const lead = -13.5 - 8.4 * u ** 1.45 + 0.7 * root;
        const long = 3.4 * wide + 1.9 * root;
        const torn = side > 0 ? 0.62 * exp(-(((u - 0.66) / 0.055) ** 4)) : 0;
        const y = -0.75 - 0.75 * u + 0.5 * sin(u * PI);
        return [
          [side * out, y, lead],
          [side * out, y, lead - long * (1 - torn)],
          0.3 * (1 - u) ** 0.7 + 0.02 + 0.16 * root,
        ];
      },
      (u, c) => {
        const scar = side > 0 ? soft(c, 0.6, 0.95) * bump(u, 0.66, 0.075) : 0;
        const web = dye(dye(0x74899a, 0xb7c4c7, soft(c, 0, 0.35)), 0xf3efe6, soft(c, 0.7, 1));
        return [dye(web, 0xb98f86, scar), 0.02 + 0.25 * u * soft(c, 0.8, 1) * (1 - scar)];
      },
      (u) => [u, side > 0 ? 0.35 : 0],
      20,
    );

  // One long soft fin down each side, which is what it swims with. The two are its tail as well.
  const out = (v: number) => 0.5 - 0.5 * cos(v * TURN);
  for (const side of [1, -1])
    flesh.grows(0.3).patch(
      104,
      16,
      (u, v) => {
        const z = -16.5 - 35 * u;
        const [half, low, high] = girth(z);
        const tail = 1.05 * bump(u, 0.87, 0.085);
        const wide =
          (1.75 * soft(u, 0, 0.24) * (1 - 0.72 * soft(u, 0.3, 0.86)) + tail) * sqrt(1 - u ** 9);
        const c = out(v);
        const thick = side * sin(v * TURN) * ((high - low) * 0.09 * (1 - c) ** 3 + 0.03 * (1 - c));
        return [
          side * (half * 0.8 + (wide + 0.2 * half) * c),
          (low + high) / 2 - 0.1 * c + thick,
          z - 0.55 * c * soft(u, 0, 0.1) * (1 - soft(u, 0.9, 1)),
        ];
      },
      (_u, v) => [
        dye(0xc6d0d0, 0xffffff, soft(out(v), 0.7, 1)),
        0.03 + 0.7 * soft(out(v), 0.72, 1),
      ],
      { closed: true, limb: (u, v) => [out(v) * soft(u, 0, 0.06), SIDE] },
    );

  // Feelers on its chin, and small dark eyes that are of little use to it.
  flesh.grows(0.16);
  for (const side of [-1, 1])
    for (const [z, turn, long] of [
      [-1.15, 1.12, 3.4],
      [-1.75, 0.86, 2.3],
    ] as const) {
      const [x, y] = skinAt(z, -PI / 2 + side * (PI / 2 - turn));
      flesh.tube(
        Array.from({ length: 24 }, (_, i): Triple => {
          // Out through the skin, and then back along with the water.
          const t = i / 23;
          const down = 0.95 * sin(t * PI * 0.55) - 0.3 * (1 - t) ** 6;
          return [x + side * 0.6 * t, y - down * 0.9, z + 0.25 - long * t ** 1.25];
        }),
        (t) => 0.07 * (1 - t) ** 0.8 * (1 + 1.1 * exp(-t / 0.07)) + 0.012,
        ...[12, SIDE + 1],
        (t) => [dye(0xdcd6ca, 0xf4f1e6, t), 0.04 + 1.2 * soft(t, 0.7, 1)],
      );
    }
  const [half] = girth(-2.6);
  return flesh.eye([half * 0.95, 0.06, -2.6], 0.15, 0x8fa0a6, 0x5f8494).build();
}

/**
 * Lays it along its way. The way goes straight up in places, so it is told at each joint which way
 * is left as well. `skinNotes` is the light in its four chambers, and `skinRun` how many metres back
 * along its body the end of the call has come.
 */
export const greatFrame: Frame = {
  fogScale: 0.55,
  head: /* glsl */ `
    ${follow(SPACING, LINKS).head}
    ${wings}
    uniform vec3 skinSides[${String(LINKS)}];
    uniform vec4 skinNotes;
    uniform float skinBeat;
    varying float skinHollow, skinWhole, skinWeb;
  `,
  normal: /* glsl */ `
    ${follow(SPACING, LINKS).place}
    int skinLast = ${String(LINKS - 1)};
    vec3 skinFlank = mix(skinSides[clamp(skinI, 0, skinLast)], skinSides[clamp(skinI + 1, 0, skinLast)], skinT);
    skinTop = normalize(cross(skinFore, skinFlank));
    skinSide = cross(skinTop, skinFore);
    vec4 skinWhich = 1.0 - step(0.5, abs(vec4(limb.y) - vec4(20.0, 21.0, 22.0, 23.0)));
    float skinNote = dot(skinNotes, skinWhich);
    skinHollow = skinNote * limb.x;
    // Scales give out over the chambers, and there are none on its fins.
    skinWhole = 1.0 - (limb.y > 19.5 ? smoothstep(0.05, 0.55, limb.x)
      : limb.y > 9.5 ? smoothstep(0.02, 0.3, limb.x) : smoothstep(0.18, 0.42, limb.x));
    skinWeb = limb.x * (1.0 - step(0.5, abs(limb.y - ${SIDE.toFixed(1)})));
    vec3 skinOut = objectNormal;
    // The long fore fins row, down and back and slowly up again, and bend all the way out.
    vec3 skinOpen = position;
    if (limb.x > 0.0 && limb.y < 9.5) {
      float skinStroke = skinBeat * 0.55 - limb.y + 0.12 * (position.z + 17.0);
      vec2 skinOar = skinDown(skinStroke);
      skinOpen = skinWing(position, vec2(${(girth(-15)[0] * 0.5).toFixed(3)}, -0.75), limb.x, 0.14 * skinOar.x, 0.62 * skinDown(skinStroke - 1.0).x - 0.06);
      skinOpen.z += limb.x * (0.7 * skinOar.y - 0.3 * skinOar.x - 0.25);
      objectNormal = skinWinged(objectNormal);
    }
    objectNormal = skinSide * objectNormal.x + skinTop * objectNormal.y + skinFore * objectNormal.z;
  `,
  position: /* glsl */ `
    transformed = skinOpen;
    float skinBack = -position.z;
    if (limb.y > ${(CHAMBER - 0.5).toFixed(1)}) {
      transformed += skinOut * limb.x * (0.62 * skinNote + 0.05 * sin(skinBeat * 0.7 + limb.y));
    } else if (limb.y > ${(SIDE + 0.5).toFixed(1)}) {
      transformed.x += limb.x * 0.35 * sin(skinBeat * 0.8 + position.x * 2.0 - limb.x * 2.5);
      transformed.y += limb.x * 0.3 * cos(skinBeat * 0.6 + position.x * 3.0 - limb.x * 2.0);
    } else if (limb.y > ${(SIDE - 0.5).toFixed(1)}) {
      float skinRow = skinBeat * 1.7 - skinBack * 0.62;
      transformed.y += limb.x * (0.62 * sin(skinRow) - 0.12);
      transformed.x -= sign(position.x) * limb.x * limb.x * 0.22 * (0.5 + 0.5 * cos(2.0 * skinRow));
    }
    transformed.y += 0.4 * smoothstep(20.0, 50.0, skinBack) * sin(skinBeat * 0.5 - skinBack * 0.16);
    transformed.x += 0.35 * smoothstep(26.0, 50.0, skinBack) * sin(skinBeat * 0.37 - skinBack * 0.11);
    transformed = skinMid + skinSide * transformed.x + skinTop * transformed.y
      + skinFore * (max(0.0, position.z) + transformed.z - position.z);
  `,
  shared: 'varying float skinHollow, skinWhole, skinWeb; uniform float skinRun;',
  tone: /* glsl */ `
    // Scales as on any fish, each longer than a hand is and lying over the two behind it.
    float skinAbout = atan(skinPoint.y, skinPoint.x) * 7.639437;
    float skinRow = floor(skinPoint.z * 1.35);
    vec2 skinCell = vec2(fract(skinAbout + 0.5 * mod(skinRow, 2.0)) - 0.5, skinPoint.z * 1.35 - skinRow);
    float skinArc = 1.7 * skinCell.x * skinCell.x;
    float skinUnder = step(skinCell.y, skinArc);
    float skinPlate = skinHash(vec3(floor(skinAbout + 0.5 * mod(skinRow - skinUnder, 2.0)), skinRow - skinUnder, 5.0));
    // Not where one of them is smaller than a point of the picture.
    float skinNear = smoothstep(46.0, 9.0, length(vViewPosition))
      * (1.0 - smoothstep(0.12, 0.4, 3.2 * length(fwidth(skinPoint))));
    float skinClose = skinNear * skinWhole * smoothstep(-0.9, -2.6, skinPoint.z);
    float skinSeam = 1.0 - smoothstep(0.02, 0.09, abs(skinCell.y - skinArc));
    float skinDeep = skinCell.y - skinArc + skinUnder;
    diffuseColor.rgb *= 1.0 + skinClose * (0.14 * (skinPlate - 0.5) + 0.2 * (0.5 - skinDeep));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.2, 0.25), 0.42 * skinSeam * skinClose);
    // Its throat is pleated where it has to stretch, one fold to each line of scales.
    float skinFold = abs(fract(skinAbout) - 0.5) * 2.0;
    float skinThroat = (1.0 - skinWhole) * (1.0 - step(0.0005, skinWeb)) * step(-19.0, skinPoint.z)
      * step(abs(skinPoint.x), 2.7) * step(skinPoint.y, -0.6);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.25, 0.23), 0.5 * skinNear * skinThroat * smoothstep(0.72, 0.98, skinFold));
    // Rays in its long fins.
    float skinRay = 0.5 + 0.5 * cos(skinPoint.z * 15.0 + 1.3 * sin(skinPoint.z * 1.7) + skinWeb * 2.0);
    float skinFan = smoothstep(0.02, 0.3, skinWeb) * (1.0 - smoothstep(0.5, 1.6, 15.0 * fwidth(skinPoint.z)));
    diffuseColor.rgb *= 1.0 - 0.3 * skinFan * pow(skinRay, 5.0);
    // Its mouth, that it hardly ever opens.
    float skinJaw = skinPoint.y + 0.3 - 0.055 * skinPoint.z * skinPoint.z * smoothstep(-0.6, -2.4, skinPoint.z);
    float skinLips = skinWhole * smoothstep(-2.55, -2.2, skinPoint.z);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.1, 0.09, 0.1), 0.85 * skinLips * smoothstep(0.045, 0.012, abs(skinJaw)));
    diffuseColor.rgb *= 1.0 - 0.22 * skinLips * smoothstep(-0.22, 0.0, skinJaw) * step(skinJaw, 0.0);
    // Long pale scars, that go across the scales.
    float skinScar = smoothstep(0.03, 0.0, abs(skinNoise(vec3(skinPoint.y * 1.7 + skinPoint.z * 0.6, skinPoint.x, skinPoint.z * 0.3)) - 0.5))
      * smoothstep(0.52, 0.7, skinNoise(skinPoint * 0.45 + 9.0));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.78, 0.76, 0.72), 0.5 * skinScar * skinClose);
  `,
  shine: /* glsl */ `
    // Light in a chamber comes through the skin, most of all where that is stretched.
    float skinFace = abs(dot(normal, normalize(vViewPosition)));
    gl_FragColor.rgb += skinHollow * (skinGlow * (0.12 + 0.5 * skinFace) + vec3(0.24, 0.15, 0.07) * skinFace);
    // When the last note has gone, what is left of it runs down the seams between the scales.
    float skinPass = exp(-pow((-skinPoint.z - skinRun) / 3.4, 2.0));
    skinShine = skinGlowing * (0.35 + 2.2 * skinPass) + skinWhole * skinPass * (0.05 + 0.5 * skinSeam);
    // Pits along its jaw, that feel what the water does.
    float skinPit = length(vec2((fract(skinPoint.z / 0.62) - 0.5) * 0.62, skinPoint.y + 0.62 + 0.05 * skinPoint.z));
    skinShine += skinWhole * smoothstep(0.062, 0.03, skinPit) * smoothstep(-7.6, -6.8, skinPoint.z)
      * smoothstep(-0.7, -1.2, skinPoint.z);
  `,
};

export const greatLook = {
  name: 'deep-great-one',
  body: greatOne,
  material: () => hide(0.7),
  hide: { name: 'great-one', frame: greatFrame, marks: 0.8, depth: 0.2, glow: 0xbfe6ff },
} as const;
