import type { BufferGeometry } from 'three';
import { bump, dye, Flesh, flowing, soft, type Ring } from './flesh';
import type { Look } from './herd';
import { spine, wings, type Frame } from './skin';

const ring = (z: number, half: number, low: number, high: number, square = 2): Ring => ({
  ...{ z, half, low, high, square },
});

/** Beats from here on belong to feelers, which hang and stir and do no swimming. */
const FEELER = 10;

/**
 * Rows along with two broad side fins. `live` is its beat, its light, and how far the fins are
 * held out: folded away it is a dart, and spread it is wider than it is long.
 */
const waft: Frame = {
  head: `attribute vec3 live, move;\n${spine}\n${wings}`,
  normal: /* glsl */ `
    skinLight = live.y;
    skinSwim(clamp((0.4 - position.z) / 1.1, 0.0, 1.0), 0.4, 1.1, 0.07, 2.0, 0.3, live.x * 0.5, move, vec2(1.0, 0.0));
    vec3 skinOpen = position;
    if (limb.x > 0.0 && limb.y < ${(FEELER - 0.5).toFixed(1)}) {
      // A wave runs back along the fin and out to its tip. In a glide it is held out nearly still.
      float skinHard = 0.3 + 0.7 * min(1.0, move.z);
      float skinRow = live.x - limb.y + position.z * 2.4;
      float skinHand = (0.62 * skinHard * skinDown(skinRow - 1.1).x - 0.4 * sign(position.x) * move.x) * live.z;
      skinOpen.x *= mix(0.36, 1.0, live.z);
      skinOpen.z -= limb.x * (1.0 - live.z) * 0.3;
      skinOpen = skinWing(skinOpen, vec2(0.05, 0.02), limb.x,
        0.24 * skinHard * live.z * skinDown(skinRow).x, skinHand + 0.08);
      objectNormal = skinWinged(objectNormal);
    }
    objectNormal = skinTurned(objectNormal);
  `,
  position: /* glsl */ `
    transformed = skinOpen;
    if (limb.y > ${(FEELER - 0.5).toFixed(1)}) {
      transformed.y -= limb.x * 0.12 * live.z;
      transformed.x += limb.x * (0.05 * sin(live.x * 0.6 + limb.y * 2.1 - limb.x) + 0.12 * move.x);
      transformed.y += limb.x * 0.04 * cos(live.x * 0.5 + limb.y - limb.x);
    }
    // The body is lifted by each stroke as the fins go down.
    transformed.y -= 0.022 * skinDown(live.x - 0.4).x * (0.3 + 0.7 * move.z);
    transformed = skinMid + skinTurned(transformed - vec3(0.0, 0.0, skinMid.z));
  `,
};

/** Comes to look at hulls: a soft, flat-bellied body 1.1 m long, all fins and three large eyes. */
function sidler(): BufferGeometry {
  const flesh = new Flesh().loft(
    flowing(
      [
        ring(0.4, 0.05, -0.03, 0.05),
        ring(0.37, 0.12, -0.065, 0.1),
        ring(0.28, 0.17, -0.085, 0.15),
        ring(0.14, 0.18, -0.09, 0.165),
        ring(-0.02, 0.155, -0.08, 0.145),
        ring(-0.2, 0.1, -0.055, 0.1),
        ring(-0.4, 0.05, -0.03, 0.055),
        ring(-0.58, 0.022, -0.014, 0.026),
        ring(-0.7, 0.006, -0.004, 0.006),
      ],
      0.07,
    ),
    22,
    (_x, _y, z, around) => {
      // Two pale stripes from its eyes to its tail. They light up when something interests it.
      const stripe = bump(around, 0.88, 0.07) * soft(z, 0.26, 0.16) * soft(z, -0.62, -0.3);
      const back = dye(0x4c7f80, 0x2f5a63, soft(around, 0.2, 0.7));
      const belly = soft(-around, 0.12, 0.5);
      return [dye(dye(back, 0xd8d2b4, belly), 0xf0c98e, stripe), 0.03 + 0.09 * belly + stripe];
    },
  );
  flesh
    .pair({
      root: [
        [0.14, 0.03, 0.26],
        [0.12, 0.02, -0.16],
      ],
      tip: [
        [0.62, 0.02, -0.02],
        [0.5, 0.01, -0.24],
      ],
      ...{ thick: 0.05, steps: 7, bow: 0.05, tint: 0x3a6a70, edge: 0xe9b77a, glow: 0.8, beat: 0 },
    })
    .pair({
      root: [
        [0.05, 0.02, -0.34],
        [0.04, 0.015, -0.5],
      ],
      tip: [
        [0.23, 0.02, -0.58],
        [0.17, 0.015, -0.68],
      ],
      ...{ thick: 0.022, steps: 4, tint: 0x3a6a70, edge: 0xe9b77a, glow: 0.5, beat: 1.1 },
    });
  // Three eyes in a row across the front. It uses one at a time.
  for (const [x, y, z, size] of [
    [0, 0.082, 0.345, 0.046],
    [0.104, 0.068, 0.29, 0.038],
    [-0.104, 0.068, 0.29, 0.038],
  ] as const)
    flesh.gaze([x, y, z], [x * 9, 0.45, 0.8], size, 0x2c545c, 0xc9a45c, { glow: 0.15, round: 14 });
  flesh.grows(0.02);
  // Two soft feelers, for whatever it cannot see into.
  for (const side of [-1, 1])
    flesh.tube(
      [
        [side * 0.05, -0.03, 0.36],
        [side * 0.07, -0.07, 0.46],
        [side * 0.09, -0.09, 0.56],
        [side * 0.1, -0.09, 0.66],
      ],
      (t) => 0.012 * (1 - t) + 0.004 + (t > 0.9 ? 0.008 : 0),
      ...[6, FEELER + side],
      (t) => (t > 0.8 ? [0xffe2b0, 1.4] : [0x7fa39a, 0.1]),
    );
  return flesh.build();
}

/**
 * Creeps and clings on six hooks. `live` is its beat, its light, and how firmly it is holding on.
 */
const cling: Frame = {
  head: `attribute vec3 live, move;\n${spine}`,
  normal: /* glsl */ `
    skinLight = limb.y > 0.5 ? live.y * limb.x : live.y;
    float skinFree = 1.0 - live.z;
    skinSwim(clamp((0.27 - position.z) / 0.62, 0.0, 1.0), 0.27, 0.62, 0.13 * skinFree, 3.0, 0.25, live.x * 0.7,
      vec3(move.xy * skinFree, move.z), vec2(1.0, 0.0));
    objectNormal = skinTurned(objectNormal);
  `,
  position: /* glsl */ `
    if (limb.y > 0.5) {
      // Swept back to swim, three and three, and spread and dug in to hold.
      float skinStep = live.x * 0.8 + 3.14159 * mod(limb.y + floor((limb.y - 1.0) * 0.5), 2.0);
      float skinKick = max(0.0, sin(skinStep));
      transformed.z -= limb.x * skinFree * (0.13 + 0.09 * cos(skinStep) * move.z);
      transformed.x *= mix(1.0 - (0.4 - 0.16 * skinKick) * limb.x, 1.0, live.z);
      transformed.y += limb.x * mix(-0.03 - 0.03 * skinKick, 0.12, live.z);
    } else {
      // The whole shell rocks from side to side as it grates.
      transformed.x += live.z * 0.02 * sin(live.x * 1.9);
      transformed.y += live.z * position.x * 0.16 * sin(live.x * 1.9);
      transformed.z += live.z * 0.012 * sin(live.x * 3.8 + 0.7);
    }
    transformed = skinMid + skinTurned(transformed - vec3(0.0, 0.0, skinMid.z));
  `,
};

/** Grates at plating: a ridged iron-coloured shell 62 cm long, with a file underneath. */
function rasp(): BufferGeometry {
  const flesh = new Flesh().loft(
    [
      ring(0.27, 0.05, -0.02, 0.03),
      ring(0.24, 0.12, -0.035, 0.07),
      ring(0.16, 0.17, -0.045, 0.115),
      ring(0.04, 0.185, -0.05, 0.135),
      ring(-0.08, 0.16, -0.045, 0.115),
      ring(-0.18, 0.1, -0.035, 0.075),
      ring(-0.27, 0.045, -0.02, 0.04),
      ring(-0.35, 0.01, -0.005, 0.012),
    ],
    16,
    (_x, _y, z, around) => {
      // The file: pale teeth in rows, across the underside.
      if (around < -0.4) return [Math.sin(z * 120) > 0 ? 0xc9b69a : 0x4a3230, 0.05];
      const seam = Math.abs(Math.sin(z * 26)) < 0.2;
      if (seam) return [0x1c1418, 0.95];
      return [dye(0x4b3a3a, 0x6b4a3e, soft(around, 0.3, 0.8))];
    },
  );
  for (let i = 0; i < 7; i++) {
    const z = 0.19 - i * 0.065;
    const size = 0.028 * (1 - Math.abs(i - 2.5) / 6);
    flesh.knob(
      [0, 0.125 - 0.7 * (z - 0.04) ** 2 * 2, z],
      [size, size * 1.4, size],
      0x3a2a2a,
      0xa68062,
    );
  }
  let limb = 1;
  for (const z of [0.16, 0.02, -0.12])
    for (const side of [-1, 1])
      flesh.tube(
        [
          [side * 0.13, -0.01, z],
          [side * 0.23, 0.035, z + 0.02],
          [side * 0.29, 0.0, z + 0.03],
          [side * 0.3, -0.075, z + 0.02],
          [side * 0.265, -0.1, z + 0.005],
        ],
        (t) => 0.021 * (1 - t) + 0.004,
        ...[6, limb++],
        (t) => (t > 0.7 ? [0xd9c3a0, 0.2] : [0x5d4540, 0.05]),
      );
  // It has no eyes to speak of. Two pits feel the hum of a motor instead.
  for (const side of [-1, 1])
    flesh.knob([side * 0.07, 0.035, 0.245], [0.026, 0.024, 0.02], 0x0c0708, 0x2a1618, 0.5, 8);
  return flesh.build();
}

export const hullLooks: Readonly<Record<'visits_hulls' | 'gnaws_hulls', Look>> = {
  visits_hulls: {
    name: 'sea-sidler',
    body: sidler,
    hide: { name: 'sidler', frame: waft, marks: 15, depth: 0.22, glow: 0xffc27a },
  },
  gnaws_hulls: {
    name: 'sea-rasp',
    body: rasp,
    hide: { name: 'rasp', frame: cling, marks: 24, depth: 0.5, glow: 0xff5f3a },
  },
};
