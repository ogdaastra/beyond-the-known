import { DoubleSide, type BufferGeometry } from 'three';
import type { CreatureHabit } from '../contracts';
import { bump, dye, Flesh, flowing, smooth, soft, threaded, type Ring } from './flesh';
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
    smooth(profile, 0.085),
    LOBES * 12,
    (x, y, z) => {
      const turn = Math.atan2(z, x);
      const rib = cos(LOBES * turn);
      if (y < 0.1) return [0x6a2c26, 0.05];
      const high = Math.max(0, Math.min(1, (y - 0.1) / 1.4));
      // Skin stretched thin between the seams, in blotches that no two of the lobes share.
      const blotch = sin(turn * 11 + y * 9) + sin(turn * 5 - y * 14) + sin(y * 23 + turn * 3);
      const shine = 0.34 * (1 - high) ** 2 * (0.6 + 0.4 * rib);
      const spot = soft(blotch, 0.7, 1.5);
      const seam = Math.max(soft(rib, -0.78, -0.95), soft(high, 0.78, 0.9));
      const skin = dye(dye(0xd98058, 0xf0a878, soft(rib, -0.1, 0.8)), 0xb4502f, spot);
      return [dye(skin, 0x84372a, seam), (shine * (1 - 0.5 * spot) + 0.02) * (1 - 0.9 * seam)];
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
      Array.from({ length: 25 }, (_, n): Triple => {
        const t = n / 24;
        return [cos(a) * r * (1 + 0.7 * t), -0.3 - deep * t, sin(a) * r * (1 + 0.7 * t)];
      }),
      // The long one ends in a soft round mouth, and the others run out to nothing.
      (t) =>
        main
          ? 0.05 * (1 - 0.45 * t) + 0.036 * bump(t, 0.93, 0.045) - 0.032 * soft(t, 0.96, 1)
          : 0.024 * (1 - t ** 2.5) + 0.001,
      main ? 14 : 8,
      8 + i,
      (t) => [main ? 0xc86a4e : 0xe0a080, t > 0.86 ? 0.5 : 0.03],
      { crowd: 1.5 },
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
    if (limb.x > 0.0 && limb.y < 1.5) {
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
    if (limb.x <= 0.0 || limb.y > 1.5) transformed.y += position.z * 0.22 * skinArm * live.z;
    transformed.y -= 0.02 * skinArm * live.z;
  `,
};

/** One of an evening swarm, half a metre across: four round wings, and a lamp for a tail. */
function vesper(fine = true): BufferGeometry {
  const flesh = new Flesh().loft(
    flowing(
      [
        ring(0.107, 0.002, -0.002, 0.004),
        ring(0.102, 0.012, -0.01, 0.014),
        ring(0.086, 0.0185, -0.017, 0.021),
        ring(0.066, 0.013, -0.013, 0.017),
        ring(0.036, 0.0245, -0.023, 0.031),
        ring(0.008, 0.0195, -0.019, 0.024),
        ring(-0.014, 0.0125, -0.014, 0.014),
        ring(-0.06, 0.0245, -0.03, 0.021),
        ring(-0.11, 0.0225, -0.029, 0.015),
        ring(-0.15, 0.011, -0.015, 0.006),
        ring(-0.166, 0.001, -0.006, -0.004),
      ],
      fine ? 0.0095 : 0.03,
    ),
    fine ? 12 : 6,
    (_x, _y, z, around) => {
      // The lamp shines through the skin between the rings of its tail.
      const tail = soft(z, -0.012, -0.034);
      const band = fine ? bump(sin((z + 0.02) * 118), -1, 0.55) : 0.2;
      const fur = fine ? 0.5 + 0.5 * sin(z * 310 + around * 9) * sin(around * 23) : 0.5;
      const front = dye(dye(0x6f4f26, 0xcda45a, fur * 0.7), 0xf0d9a0, bump(z, 0.066, 0.012));
      return [dye(front, dye(0xffe9a8, 0xa8742c, band), tail), 0.1 + tail * (2.3 - 1.9 * band)];
    },
  );
  for (const [k, [z, wide, chord]] of (
    [
      [0.05, 0.26, 0.09],
      [0.005, 0.2, 0.08],
    ] as const
  ).entries())
    for (const side of [-1, 1]) {
      const rows = fine ? 14 : 6;
      flesh.sheet(
        Array.from({ length: rows + 1 }, (_, i) => {
          // Closer together where its outline turns.
          const t = sin((i / rows) * PI * 0.5) ** 1.1;
          // Narrow where it is hinged, widest two thirds of the way out, and round from there.
          const full = Math.sqrt(Math.max(0, 1 - Math.max(0, (t - 0.55) / 0.45) ** 2));
          const half = chord * (0.26 + 0.78 * soft(t, -0.15, 0.75)) * full + 0.0006;
          const middle = z - 0.05 * k - 0.05 * t * t + (k ? -0.02 : 0.045) * t;
          // Its hind edge is the rounder one.
          return {
            lead: [side * (0.015 + wide * t), 0.02, middle + half * 0.94] as Triple,
            trail: [side * (0.015 + wide * t), 0.02, middle - half * 1.06] as Triple,
            along: 0.05 + 0.95 * t,
          };
        }),
        fine ? 12 : 4,
        (along, at) => {
          // Veins run out from the hinge, and the dust between them is thickest near the body.
          const vein = fine ? 0.5 + 0.5 * cos(at * TURN * 4) : 0.5;
          const dust = (1 - along) * (1 - 0.6 * vein);
          const hem = Math.max(soft(along, 0.88, 0.97), soft(Math.abs(at - 0.5), 0.42, 0.49));
          // A round spot on each of them, with a paler ring to it.
          const spot = Math.hypot((along - 0.68) * 2.4, at - 0.56);
          const wing = dye(0xfff0c4, 0xc9923e, 0.2 + 0.75 * dust - 0.25 * soft(at, 0.7, 1));
          const marked = dye(
            dye(wing, 0xfff8e0, bump(spot, 0.22, 0.05)),
            0x8a5426,
            bump(spot, 0, 0.15),
          );
          return [dye(marked, 0xa86a2c, 0.6 * hem), 0.14 + 0.3 * along ** 3 * (1 - hem)];
        },
      );
    }
  if (!fine) return flesh.build();
  flesh.eye([0.0135, 0.006, 0.09], 0.0068, 0x8a6a34, 0x2c1608, 0, { round: 10 });
  // Two feathered feelers.
  flesh.grows(0.004);
  for (const side of [-1, 1]) {
    const line = threaded(
      [
        [side * 0.006, 0.012, 0.096],
        [side * 0.02, 0.03, 0.118],
        [side * 0.045, 0.038, 0.138],
        [side * 0.072, 0.034, 0.146],
      ],
      4,
    );
    flesh.tube(
      line,
      (t) => 0.0022 * (1 - 0.7 * t),
      5,
      2,
      () => [0x9a7436, 0.1],
    );
    for (const [n, [x, y, z]] of line.entries()) {
      if (n < 3) continue;
      const long = 0.011 * (1 - ((n - 7) / 7) ** 2 * 0.7);
      flesh.patch(
        1,
        1,
        (u, v) => [
          x - side * 0.006 * u + (v - 0.5) * 0.002 * (1 - u),
          y - 0.2 * long * u,
          z + long * u,
        ],
        () => [0xe0bd74, 0.15],
      );
    }
  }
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
    body: () => vesper(),
    far: { body: () => vesper(false), from: 6 },
    material: thin,
    hide: { name: 'vesper', frame: whirr, marks: 40, depth: 0.2, glow: 0xffdc8a },
  },
};
