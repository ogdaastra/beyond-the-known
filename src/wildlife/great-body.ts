import { DoubleSide, type BufferGeometry } from 'three';
import { Flesh, type Ring } from './flesh';
import { follow, hide, type Frame } from './skin';

type Triple = readonly [number, number, number];
const { abs, cos, exp, max, min, PI, sin } = Math;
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
const rings: readonly Ring[] = [
  ring(0, 0.5, -0.32, 0.16, 2.6),
  ring(-0.35, 1.05, -0.6, 0.36, 2.5),
  ring(-1.0, 1.55, -0.92, 0.66, 2.4),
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
  ring(-49.5, 0.14, -0.11, 0.12),
  ring(-LENGTH, 0.04, -0.03, 0.03),
];
/** Half as wide as it is, the lowest it goes and the highest, this far back. */
function girth(z: number): readonly [half: number, low: number, high: number] {
  for (let i = 1; i < rings.length; i++) {
    const [a, b] = [rings[i - 1], rings[i]];
    if (!a || !b || z < b.z) continue;
    const t = min(1, max(0, (a.z - z) / (a.z - b.z)));
    const at = (k: 'half' | 'low' | 'high') => a[k] + (b[k] - a[k]) * t;
    return [at('half'), at('low'), at('high')];
  }
  return [0.04, -0.03, 0.03];
}

/**
 * A blade with some thickness to it. `edges` gives its leading and trailing edge from the root to the
 * tip, and `limb` its place on the limb.
 */
function blade(
  flesh: Flesh,
  steps: number,
  edges: (u: number) => readonly [lead: Triple, trail: Triple, thick: number],
  skin: (u: number, chord: number) => readonly [tint: number, glow?: number],
  limb: (u: number) => readonly [number, number],
): void {
  const chord = (v: number) => 0.5 - 0.5 * cos(v * TURN);
  flesh.patch(
    steps,
    14,
    (u, v) => {
      const [lead, trail, thick] = edges(u);
      const c = chord(v);
      // Thickest a third of the way back.
      const rise = sin(v * TURN) * thick * (1.3 - 0.75 * c);
      return [
        lead[0] + (trail[0] - lead[0]) * c,
        lead[1] + (trail[1] - lead[1]) * c + rise,
        lead[2] + (trail[2] - lead[2]) * c,
      ];
    },
    (u, v) => skin(u, chord(v)),
    { closed: true, limb },
  );
}

/** The great one. Its nose is at z = 0, and all of it lies behind that. */
export function greatOne(): BufferGeometry {
  // Closer rings than its outline needs, so that it bends without corners.
  const fine: Ring[] = [];
  for (let i = 1; i < rings.length; i++) {
    const [a, b] = [rings[i - 1], rings[i]];
    if (!a || !b) continue;
    const steps = max(1, Math.round((a.z - b.z) / 1));
    for (let n = 0; n < steps; n++) {
      const t = n / steps;
      const at = (k: 'z' | 'half' | 'low' | 'high') => a[k] + (b[k] - a[k]) * t;
      const square = (a.square ?? 2) + ((b.square ?? 2) - (a.square ?? 2)) * t;
      fine.push(ring(at('z'), at('half'), at('low'), at('high'), square));
    }
  }
  fine.push(ring(-LENGTH, 0.04, -0.03, 0.03));
  const flesh = new Flesh().loft(fine, 36, (_x, _y, z, around) => {
    // Pale underneath and the colour of deep water on top, with no line between the two.
    const lip = z > -0.5;
    if (lip) return [0xf1ece0, 0.12];
    if (around < -0.35) return [0xf0ebe0, 0.02];
    if (around < 0.1) return [0xd3d8d6, 0.015];
    return [around > 0.75 ? 0x7f939d : 0xa9b8bd];
  });

  // The four chambers of its throat. The skin over them is thin.
  CHAMBERS.forEach(([back, half, deep], n) => {
    flesh.patch(
      14,
      22,
      (u, v) => {
        const z = -back + half * cos(u * PI);
        const swell = sin(u * PI) ** 0.75;
        const [wide, low] = girth(z);
        const a = PI + v * PI;
        const reach = 0.3 + 0.7 * swell;
        const x = cos(a) * wide * 0.93 * reach;
        const hang = max(0, -sin(a));
        // A little inside the body at its rim, and well outside it in the middle.
        const skin = low * max(0, 1 - (x / wide) ** 2) ** 0.5;
        return [x, skin + 0.16 - (0.16 + deep) * hang ** 0.8 * swell, z];
      },
      (u, v) => {
        const fold = cos(v * PI * 14) > 0.35;
        const rim = sin(u * PI) * sin(v * PI);
        return [fold ? 0xe8d9cf : 0xf7efe6, 0.05 + 0.25 * rim];
      },
      { limb: (u, v) => [sin(u * PI) * sin(v * PI), CHAMBER + n] },
    );
  });

  // Fore fins, long and swept back. Something took a piece out of the left one, a long time ago.
  for (const side of [1, -1])
    blade(
      flesh,
      36,
      (u) => {
        const [half] = girth(-15);
        const out = half * 0.72 + 3.75 * u ** 0.86;
        const lead = -13.2 - 8.6 * u ** 1.45;
        const long = 3.5 * (1 - u) ** 0.62 + 0.12;
        const torn = side > 0 ? 0.62 * exp(-(((u - 0.66) / 0.055) ** 4)) : 0;
        const y = -0.95 - 0.55 * u + 0.5 * sin(u * PI);
        return [
          [side * out, y, lead],
          [side * out, y, lead - long * (1 - torn)],
          0.3 * (1 - u) ** 0.7 + 0.025,
        ];
      },
      (u, c) => {
        if (side > 0 && abs(u - 0.66) < 0.075 && c > 0.8) return [0xb98f86];
        return c > 0.86 ? [0xf3efe6, 0.25 * u] : [c < 0.12 ? 0x7f939d : 0xb7c4c7, 0.02];
      },
      (u) => [u, side > 0 ? 0.35 : 0],
    );

  // One long soft fin down each side, which is what it swims with.
  for (const side of [1, -1])
    flesh.patch(
      5,
      84,
      (u, v) => {
        const z = -18.5 - 32 * v;
        const [half, low, high] = girth(z);
        const wide = 1.75 * sin(PI * min(1, 0.06 + 0.98 * v)) ** 0.55 * (1 - 0.35 * v);
        return [side * (half * 0.9 + wide * u), (low + high) / 2 - 0.1 * u, z - 0.55 * u];
      },
      (u, v) => {
        const ray = cos(v * TURN * 42) > 0.3;
        if (u > 0.9) return [0xffffff, 0.75];
        return [ray ? 0xe9ece8 : 0xb4c3c8, (ray ? 0.14 : 0.03) * u];
      },
      { limb: (u) => [u, SIDE] },
    );

  // Feelers on its chin, and small dark eyes that are of little use to it.
  for (const side of [-1, 1]) {
    for (const [root, long] of [
      [0.7, 3.4],
      [1.25, 2.3],
    ] as const)
      flesh.tube(
        Array.from({ length: 12 }, (_, i): Triple => {
          const t = i / 11;
          return [
            side * (root + 0.55 * t),
            -0.66 - 0.75 * sin(t * PI * 0.6),
            -0.9 - root * 0.5 - long * t,
          ];
        }),
        (t) => 0.075 * (1 - t) ** 0.8 + 0.012,
        ...[7, SIDE + 1],
        (t) => [0xe9e2d6, t > 0.85 ? 1.3 : 0.04],
      );
    const [half] = girth(-2.6);
    flesh
      .knob([side * half * 0.955, -0.1, -2.6], [0.2, 0.24, 0.3], 0x93a3a8, 0xc9d2d0, 0, 12)
      .knob([side * half * 1.0, -0.1, -2.58], [0.13, 0.15, 0.17], 0x05070a, 0x1a222a, 0, 12);
    // Pits along its jaw, that feel what the water does.
    for (let i = 0; i < 11; i++) {
      const z = -0.7 - i * 0.62;
      const [wide, low] = girth(z);
      flesh.knob([side * wide * 0.93, low * 0.42, z], [0.05, 0.055, 0.07], 0xffffff, 0xffffff, 1);
    }
  }
  return flesh.build();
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
    uniform vec3 skinSides[${String(LINKS)}];
    uniform vec4 skinNotes;
    uniform float skinBeat;
    varying float skinHollow, skinWhole;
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
    skinWhole = 1.0 - step(0.001, limb.x);
    vec3 skinOut = objectNormal;
    objectNormal = skinSide * objectNormal.x + skinTop * objectNormal.y + skinFore * objectNormal.z;
  `,
  position: /* glsl */ `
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
    } else if (limb.x > 0.0) {
      float skinStroke = skinBeat * 0.55 - limb.x * 0.9 - limb.y;
      transformed.y += limb.x * limb.x * 1.25 * sin(skinStroke);
      transformed.z += limb.x * 0.5 * cos(skinStroke);
    }
    transformed.y += 0.4 * smoothstep(20.0, 50.0, skinBack) * sin(skinBeat * 0.5 - skinBack * 0.16);
    transformed.x += 0.35 * smoothstep(26.0, 50.0, skinBack) * sin(skinBeat * 0.37 - skinBack * 0.11);
    transformed = skinMid + skinSide * transformed.x + skinTop * transformed.y
      + skinFore * (max(0.0, position.z) + transformed.z - position.z);
  `,
  shared: 'varying float skinHollow, skinWhole; uniform float skinRun;',
  tone: /* glsl */ `
    // Scales in rows and lines, each longer than a hand is, with the dark of it showing in between.
    float skinAbout = atan(skinPoint.y, skinPoint.x) * 7.639437;
    vec2 skinGrid = vec2(fract(skinAbout), fract(skinPoint.z * 1.35));
    vec2 skinRim = min(skinGrid, 1.0 - skinGrid);
    // Not where one of them is smaller than a point of the picture.
    float skinClose = smoothstep(46.0, 9.0, length(vViewPosition)) * smoothstep(0.99, 1.0, skinWhole)
      * (1.0 - smoothstep(0.12, 0.4, 3.2 * length(fwidth(skinPoint))));
    float skinSeam = 1.0 - smoothstep(0.02, 0.09, min(skinRim.x, skinRim.y * 1.9));
    float skinPlate = skinHash(vec3(floor(skinAbout), floor(skinPoint.z * 1.35), 5.0));
    diffuseColor.rgb *= 1.0 + skinClose * (0.16 * (skinPlate - 0.5) + 0.14 * (skinGrid.y - 0.5));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.2, 0.25), 0.55 * skinSeam * skinClose);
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
  `,
};

export const greatLook = {
  name: 'deep-great-one',
  body: greatOne,
  material: () => {
    const material = hide(0.7);
    material.side = DoubleSide;
    return material;
  },
  hide: { name: 'great-one', frame: greatFrame, marks: 0.8, depth: 0.2, glow: 0xbfe6ff },
} as const;
