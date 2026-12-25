import { DoubleSide, type BufferGeometry } from 'three';
import type { CreatureHabit } from '../contracts';
import { dye, Flesh, soft, type Ring } from './flesh';
import type { Look } from './herd';
import { hide, wings, type Frame } from './skin';

/** The ways of living that belong to the last three regions. */
export type FarHabit = Extract<CreatureHabit, 'strains_water' | 'lofts' | 'keeps_evening'>;

type Triple = readonly [number, number, number];
const { cos, exp, PI, sin } = Math;
const TURN = PI * 2;
const ring = (z: number, half: number, low: number, high: number, square = 2): Ring => ({
  ...{ z, half, low, high, square },
});

// ------------------------------------------------------------------------------------ The loom

/** Metres from its nose to its tail, and how far down the longest of its threads hangs. */
export const LOOM = { long: 30, deep: 9 } as const;
/** In `limb.y`: a thread, and not the beam that it hangs from. */
const THREAD = 10;

/**
 * `live` is its beat, its light, and how far the curtain is folded. The beam ripples from nose to
 * tail, and each thread trails behind the place that it hangs from. `move` is how many metres its
 * middle is off the line between its two ends, across and up, so it lies along a bend.
 */
const curtain: Frame = {
  fogScale: 0.36,
  head: 'attribute vec3 live, move;',
  normal: /* glsl */ `
    float skinThread = step(9.0, limb.y);
    float skinWay = position.z * 0.21;
    skinLight = live.y * (1.0 + 1.6 * live.z * skinThread);
  `,
  position: /* glsl */ `
    float skinHang = skinThread * limb.x;
    // Folded, every thread is drawn up under the beam, and they cross.
    float skinFold = live.z * smoothstep(0.0, 0.7, skinHang);
    transformed.y *= 1.0 - 0.72 * skinFold;
    transformed.x += skinFold * 1.7 * sin(limb.y * 2.4);
    transformed.z += skinHang * skinHang * (-2.6 + 1.9 * live.z);
    transformed.x += skinHang * skinHang * 1.5 * sin(live.x * 0.8 - skinWay * 1.7 + limb.y);
    transformed.z += skinHang * 0.6 * sin(live.x * 0.6 + limb.y * 3.0);
    transformed.y += 0.75 * sin(live.x + skinWay * 1.5);
    transformed.x += 0.8 * sin(live.x * 0.5 + skinWay);
    float skinEnd = position.z / ${(LOOM.long / 2).toFixed(1)};
    transformed.xy += move.xy * (0.5 - skinEnd * skinEnd);
    if (skinThread < 0.5) transformed.y += 0.5 * limb.x * sin(live.x * 2.0 + position.z * 1.1);
  `,
};

function loom(): BufferGeometry {
  const { long, deep } = LOOM;
  const flesh = new Flesh();
  // The beam: a long flat keel, blunt in front and drawn out to nothing behind.
  const rings = Array.from({ length: 34 }, (_, i): Ring => {
    const t = i / 33;
    const girth = (1 - exp(-t * 16)) * (1 - t) ** 0.55;
    const knot = 1 + 0.1 * sin(i * 1.9);
    return ring(long * (0.5 - t), 0.1 + 0.6 * girth * knot, -0.34 * girth, 0.1 + 0.46 * girth, 2.4);
  });
  flesh.loft(rings, 14, (x, _y, z, around) => {
    const bar = sin(z * 2.6) > 0.55;
    if (around > 0.55) return [bar ? 0x2c4a5e : 0x3d6276, 0.03];
    if (around < -0.4) return [0xd2e8e4, 0.16];
    // One row of lights on each side.
    return [0x86a9b4, Math.abs(x) > 0.3 && sin(z * 5.2) > 0.82 ? 1.1 : 0.05];
  });
  // A frill on its back, which does the swimming.
  flesh.sheet(
    Array.from({ length: 40 }, (_, i) => {
      const t = i / 39;
      const z = long * (0.44 - 0.92 * t);
      const tall = 0.3 + 1.5 * sin(PI * Math.min(1, t * 1.04)) ** 0.7;
      return {
        lead: [0, 0.3 * (1 - t), z] as Triple,
        trail: [0.16 * sin(i * 1.4), 0.3 * (1 - t) + tall, z - 0.7] as Triple,
        along: 1,
      };
    }),
    4,
    (_along, chord) => [chord > 0.7 ? 0xbfeef0 : 0x5a8ea0, 0.05 + 0.3 * chord ** 4],
  );
  // The threads, in two rows. Each has beads on it, where the catch is passed up.
  const each = 84;
  for (let i = 0; i < each; i++) {
    const t = (i + 0.5) / each;
    const z = long * (0.42 - 0.86 * t);
    const side = i % 2 ? 1 : -1;
    const tall = deep * (0.45 + 0.55 * sin(PI * t) ** 0.6) * (0.82 + 0.18 * sin(i * 5.1));
    const x = side * (0.12 + 0.4 * (1 - t));
    const steps = 9;
    flesh.tube(
      Array.from({ length: steps + 1 }, (_, n): Triple => {
        const s = n / steps;
        return [x * (1 + 0.6 * s), -0.2 - tall * s, z];
      }),
      (s) => 0.032 * (1 - 0.6 * s) + (Math.round(s * steps) % 3 === 2 ? 0.026 : 0),
      4,
      THREAD + i * 0.37,
      (s) => {
        const bead = Math.round(s * steps) % 3 === 2;
        return [bead ? 0xf2fff4 : 0x9fc8cc, bead ? 0.9 : 0.1];
      },
    );
  }
  for (const side of [-1, 1])
    flesh.knob([side * 0.44, 0.12, long * 0.462], [0.1, 0.12, 0.1], 0x0e1a20, 0xbff6ff, 0.5, 8);
  return flesh.build();
}

// ---------------------------------------------------------------------------------- The lofter

/**
 * `live` is its beat, its light, and how hard it is blown up. `move` is how fast it is going on, how
 * hard it is being pulled up, and how hard it paddles.
 */
const buoyed: Frame = {
  head: `attribute vec3 live, move;\n${wings}`,
  normal: 'skinLight = live.y;',
  position: /* glsl */ `
    if (limb.y < 1.0) {
      // The bag swells before it climbs, and hangs in folds when it lets itself down.
      float skinHigh = smoothstep(0.0, 0.5, transformed.y);
      transformed.xz *= 1.0 + skinHigh * (0.24 * live.z - 0.1 + 0.03 * sin(live.x * 1.3) - 0.16 * move.y);
      transformed.y *= 1.0 + 0.1 * live.z + skinHigh * (0.2 * move.y + 0.02 * sin(live.x * 1.3 + 2.0));
      // It is lighter than what hangs from it, so it goes first and leans over.
      transformed.z += 0.16 * skinHigh * transformed.y * move.x;
    } else if (limb.y < 8.0) {
      // Paddles round its waist, one after another. Each comes down flat and goes up edge on.
      float skinRow = live.x * 2.0 - limb.y * 1.0472;
      float skinHard = 0.35 + 0.65 * move.z;
      float skinFar = length(position.xz);
      vec2 skinOar = skinDown(skinRow);
      vec2 skinOut = skinArc(vec2(skinFar - 0.36, position.y + 0.02), limb.x, 0.3 * skinHard * skinOar.x,
        0.75 * skinHard * skinDown(skinRow - 1.0).x);
      transformed.xz *= (0.36 + skinOut.x * (1.0 - 0.22 * skinOar.y * limb.x)) / skinFar;
      transformed.y = skinOut.y - 0.02;
    } else {
      float skinLoose = limb.x * limb.x;
      transformed.x += skinLoose * 0.34 * sin(live.x * 0.9 + limb.y * 2.0 - limb.x * 1.6);
      transformed.z += skinLoose * (0.34 * cos(live.x * 0.7 + limb.y * 1.4 - limb.x * 1.6) + 0.42 * min(0.0, position.y) * move.x);
      transformed.y *= 1.0 - (0.3 * live.z + 0.12 * move.y) * limb.x;
    }
  `,
};

function lofter(): BufferGeometry {
  const flesh = new Flesh();
  const LOBES = 7;
  // Broad and low, like the cap of something that grows in the damp, with a teat on top.
  const profile: readonly (readonly [number, number])[] = [
    [1.52, 0.02],
    [1.44, 0.07],
    [1.32, 0.12],
    [1.24, 0.34],
    [1.12, 0.68],
    [0.92, 0.96],
    [0.66, 1.08],
    [0.4, 0.98],
    [0.2, 0.7],
    [0.02, 0.4],
    [-0.12, 0.3],
    [-0.26, 0.24],
    [-0.36, 0.1],
    [-0.38, 0.01],
  ];
  flesh.turned(
    profile,
    63,
    (x, y, z) => {
      const turn = Math.atan2(z, x);
      const rib = cos(LOBES * turn);
      if (y < 0.1) return [0x6a2c26, 0.05];
      const high = Math.max(0, Math.min(1, (y - 0.1) / 1.4));
      // Skin stretched thin between the seams, in blotches that no two of the lobes share.
      const blotch = sin(turn * 11 + y * 9) + sin(turn * 5 - y * 14) + sin(y * 23 + turn * 3);
      const shine = 0.34 * (1 - high) ** 2 * (0.6 + 0.4 * rib);
      if (rib < -0.9) return [0x7c3426, 0.02];
      if (high > 0.84) return [0x8c3a2c, 0.02];
      if (blotch > 1.1) return [0xb4502f, shine * 0.5];
      return [rib > 0.35 ? 0xf0a878 : 0xd98058, shine];
    },
    { lobes: LOBES, depth: 0.15 },
  );
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TURN;
    const [c, s] = [cos(a), sin(a)];
    const out = (r: number, w: number, y: number): Triple => [c * r - s * w, y, s * r + c * w];
    flesh.fin({
      root: [out(0.36, 0.17, -0.02), out(0.36, -0.17, -0.02)],
      tip: [out(1.05, 0.22, -0.2), out(1.05, -0.12, -0.24)],
      thick: 0.05,
      steps: 5,
      bow: 0.1,
      tint: 0x8a3a30,
      edge: 0xffc890,
      glow: 0.25,
      beat: 1 + i,
    });
  }
  // One long feeding tube, and a fringe of shorter ones that hold on.
  for (let i = 0; i < 8; i++) {
    const main = i === 0;
    const a = i * 2.39996;
    const r = main ? 0 : 0.17;
    const deep = main ? 2.3 : 0.7 + 0.5 * sin(i * 2.3) ** 2;
    flesh.tube(
      Array.from({ length: 9 }, (_, n): Triple => {
        const t = n / 8;
        return [cos(a) * r * (1 + 0.7 * t), -0.3 - deep * t, sin(a) * r * (1 + 0.7 * t)];
      }),
      (t) => (main ? 0.05 + (t > 0.9 ? 0.05 : 0) : 0.024) * (1 - 0.45 * t),
      main ? 8 : 5,
      8 + i,
      (t) => [main ? 0xc86a4e : 0xe0a080, t > 0.86 ? 0.5 : 0.03],
    );
  }
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TURN + 0.5;
    flesh.knob([cos(a) * 0.3, -0.13, sin(a) * 0.3], [0.05, 0.05, 0.05], 0x1c0d0c, 0xffe6bc, 0.4, 7);
  }
  return flesh.build();
}

// ---------------------------------------------------------------------------------- The vesper

/** `live` is the beat of its wings, its light, and how far they are spread. */
const whirr: Frame = {
  fogScale: 0.7,
  head: `attribute vec3 live;\n${wings}`,
  normal: /* glsl */ `
    skinLight = live.y * (0.75 + 0.25 * sin(live.x * 0.21));
    vec3 skinOpen = position;
    float skinArm = sin(live.x);
    if (limb.x > 0.0) {
      // The tips clap over its back, and each wing is drawn through the air behind its own front edge.
      float skinRow = live.x - 0.8 * limb.y;
      float skinShut = 0.9 * (1.0 - live.z);
      skinOpen = skinWing(position, vec2(0.015, 0.02), limb.x, 0.2 + 0.85 * sin(skinRow) * live.z + skinShut,
        0.2 + 1.3 * sin(skinRow - 0.8) * live.z + skinShut);
      skinOpen.z += 0.3 * (length(skinOpen.xy) - 0.02) * cos(skinRow) * live.z;
      objectNormal = skinWinged(objectNormal);
    }
  `,
  position: /* glsl */ `
    transformed = skinOpen;
    // What it weighs is all in its tail, and swings under the wings.
    if (limb.x <= 0.0) transformed.y += position.z * 0.22 * skinArm * live.z;
    transformed.y -= 0.02 * skinArm * live.z;
  `,
};

function vesper(): BufferGeometry {
  const flesh = new Flesh().loft(
    [
      ring(0.1, 0.008, -0.008, 0.01),
      ring(0.075, 0.02, -0.02, 0.024),
      ring(0.035, 0.024, -0.024, 0.03),
      ring(0, 0.017, -0.017, 0.02),
      ring(-0.05, 0.026, -0.03, 0.022),
      ring(-0.11, 0.022, -0.028, 0.016),
      ring(-0.16, 0.006, -0.008, 0.004),
    ],
    9,
    (_x, _y, z) => (z < -0.015 ? [0xffe9a8, 2.2] : [0x8a6a34, 0.1]),
  );
  for (const [k, [z, wide, chord]] of (
    [
      [0.05, 0.26, 0.09],
      [0.005, 0.2, 0.075],
    ] as const
  ).entries())
    for (const side of [-1, 1])
      flesh.sheet(
        Array.from({ length: 10 }, (_, i) => {
          const t = i / 9;
          // Narrow where it is hinged, widest two thirds of the way out, and round at the tip.
          const half =
            chord * (0.3 + 0.75 * t ** 0.7) * Math.sqrt(1 - Math.max(0, (t - 0.6) / 0.405) ** 2);
          const middle = z - 0.05 * k - 0.05 * t * t + (k ? -0.02 : 0.045) * t;
          return {
            lead: [side * (0.015 + wide * t), 0.02, middle + half] as Triple,
            trail: [side * (0.015 + wide * t), 0.02, middle - half] as Triple,
            along: 0.05 + 0.95 * t,
          };
        }),
        6,
        (along, chordAt) => {
          // Veins run out from the hinge, and the dust between them is thickest near the body.
          const vein = 0.5 + 0.5 * cos(chordAt * TURN * 3);
          const dust = (1 - along) * (1 - 0.6 * vein);
          return [
            dye(0xfff0c4, 0xc9923e, 0.25 + 0.75 * dust - 0.3 * soft(chordAt, 0.7, 1)),
            0.16 + 0.35 * along ** 3,
          ];
        },
      );
  return flesh.build();
}

const thin = () => {
  const material = hide(0.55);
  material.side = DoubleSide;
  return material;
};

export const farLooks: Readonly<Record<FarHabit, Look>> = {
  strains_water: {
    name: 'far-loom',
    body: loom,
    material: thin,
    hide: { name: 'loom', frame: curtain, marks: 2.4, depth: 0.3, glow: 0x9ff2dc },
  },
  lofts: {
    name: 'far-lofter',
    body: lofter,
    material: thin,
    hide: { name: 'lofter', frame: buoyed, marks: 6, depth: 0.3, glow: 0xff9a4a },
  },
  keeps_evening: {
    name: 'far-vesper',
    body: vesper,
    material: thin,
    hide: { name: 'vesper', frame: whirr, marks: 40, depth: 0.2, glow: 0xffdc8a },
  },
};
