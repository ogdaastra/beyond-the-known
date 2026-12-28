import { DoubleSide, type BufferGeometry, type MeshStandardMaterial } from 'three';
import { bulwark, lumber } from './bulwark-body';
import { bump, dye, Flesh, flowing, rounded, smooth, soft, type Ring } from './flesh';
import type { Look } from './herd';
import type { LandHabit } from './land';
import { ringerLook } from './ringer-body';
import { hide, paces, wings, type Frame } from './skin';
import { HIP } from './stilt';

type Triple = readonly [number, number, number];
const ring = (z: number, half: number, low: number, high: number, square = 2): Ring => ({
  ...{ z, half, low, high, square },
});
const TURN = Math.PI * 2;

// ---------------------------------------------------------------------------------------- Skirl

/** Numbers above this in `limb.y` are not legs. */
const PARTS = 10;
const CREST = 20;

/** How far it leans back when it sits right up, as `Walker.lie` turns it. */
const REAR = 1.26;
const HIPS = 'vec2(0.1, -0.035)';

/**
 * Runs on three legs, two behind and one in front, and sits up on the hind pair. `live` is its
 * beat, how much of a stride it makes, and how far up it sits.
 */
const trot: Frame = {
  head: `attribute vec3 live, move;\n${paces}`,
  normal: /* glsl */ `
    skinLight = limb.y > 15.0 ? smoothstep(0.45, 1.0, live.z) : 1.0;
  `,
  position: /* glsl */ `
    float skinLean = ${REAR.toFixed(2)} * max(0.0, live.z - 0.25);
    // It goes in bounds. Both hind legs throw it forward, it lands on the one in front, and there is
    // nothing under it twice in every bound.
    vec3 skinBound = vec3(0.17 * cos(live.x - 0.95), 0.0, 0.017 * (1.0 + cos(2.0 * live.x - 5.0))) * live.y;
    skinBound.x += move.y;
    vec3 skinOver = skinCarry(transformed, 0.09, skinBound);
    vec2 skinHip = ${HIPS};
    if (limb.y > 15.0) {
      // The crest lies along its back until something needs looking at.
      float skinFlat = 1.45 * (1.0 - smoothstep(0.35, 0.85, live.z));
      vec2 skinFrom = transformed.yz - vec2(0.148, 0.112);
      transformed.yz = vec2(0.148, 0.112) + vec2(
        skinFrom.x * cos(skinFlat) + skinFrom.y * sin(skinFlat),
        skinFrom.y * cos(skinFlat) - skinFrom.x * sin(skinFlat));
      transformed.x *= 1.0 - 0.32 * skinFlat;
    } else if (limb.x > 0.0) {
      vec2 skinWay = skinPace(live.x + limb.y * 3.14159, 0.32) * live.y;
      transformed += skinLeg(limb.x, skinWay, 0.085, 0.05, 0.022) + (1.0 - limb.x) * skinOver;
      if (limb.y > 0.5) {
        // A foreleg has nothing to stand on up there. It is held against the chest.
        float skinTuck = smoothstep(0.3, 0.9, live.z);
        transformed.y += limb.x * skinTuck * 0.07;
        transformed.z -= sin(limb.x * 3.1) * skinTuck * 0.028;
      }
    }
    if (limb.x <= 0.0 || limb.y > 15.0) transformed += skinOver;
    // Hind legs stay upright, and the tail stays along the ground, however far the rest leans.
    float skinStay = limb.y > 15.0 || limb.y > 0.5 ? 0.0
      : limb.x > 0.0 ? 1.0 : 0.92 * smoothstep(-0.06, -0.27, position.z);
    float skinBack = skinLean * skinStay;
    vec2 skinArm = transformed.yz - skinHip;
    transformed.yz = skinHip + vec2(
      skinArm.x * cos(skinBack) - skinArm.y * sin(skinBack),
      skinArm.x * sin(skinBack) + skinArm.y * cos(skinBack));
    // Lift all of it back on to its feet.
    float skinSunk = skinHip.x - (skinHip.x * cos(skinLean) + skinHip.y * sin(skinLean));
    transformed.yz += vec2(cos(skinLean), sin(skinLean)) * skinSunk;
    float skinTail = smoothstep(-0.12, -0.36, position.z);
    // The tail is thrown the other way from every turn, and up as the hind legs come down.
    transformed.x -= skinTail * skinTail * (0.13 * move.x + 0.012 * sin(skinTime * 1.7 + live.x));
    transformed.y += skinTail * 0.05 * live.y * cos(live.x - 2.0);
    transformed.x += 0.09 * move.x * smoothstep(0.05, 0.2, position.z);
    transformed.y *= mix(0.46, 1.0, smoothstep(0.0, 0.25, live.z));
  `,
};

/** A curve through three points, for a limb with a bend in it. */
const curve = (a: Triple, bend: Triple, b: Triple, steps: number): Triple[] =>
  Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps;
    const at = (k: 0 | 1 | 2) =>
      (1 - t) * (1 - t) * a[k] + 2 * t * (1 - t) * bend[k] + t * t * b[k];
    return [at(0), at(1), at(2)];
  });

function skirl(): BufferGeometry {
  const sand = 0xb99463;
  const flesh = new Flesh().loft(
    flowing(
      [
        ring(0.206, 0.001, 0.118, 0.12),
        ring(0.203, 0.012, 0.109, 0.13),
        ring(0.194, 0.024, 0.101, 0.14),
        ring(0.172, 0.034, 0.093, 0.152),
        ring(0.142, 0.036, 0.09, 0.157),
        ring(0.11, 0.029, 0.09, 0.148),
        ring(0.072, 0.033, 0.077, 0.143),
        ring(0.022, 0.048, 0.06, 0.149),
        ring(-0.035, 0.057, 0.05, 0.151),
        ring(-0.085, 0.049, 0.058, 0.141),
        ring(-0.13, 0.029, 0.077, 0.124),
        ring(-0.165, 0.019, 0.087, 0.116),
        ring(-0.2, 0.0145, 0.092, 0.113),
        ring(-0.24, 0.0115, 0.096, 0.112),
        ring(-0.3, 0.007, 0.1, 0.11),
        ring(-0.36, 0.001, 0.105, 0.107),
      ],
      0.0125,
    ),
    22,
    (x, y, z, around) => {
      const belly = dye(sand, 0xe6d6b0, soft(-around, 0.1, 0.55));
      const saddle = soft(z, -0.13, -0.08) * soft(z, 0.12, 0.06) * soft(around, 0.4, 0.75);
      const back = dye(belly, 0x7a563a, 0.8 * saddle);
      // Bars across its sides, that go on as rings round its tail.
      const bars = soft(Math.sin(z * 95 + 3 * around), 0.1, 0.8);
      const flank = 0.35 * bars * bump(around, 0.25, 0.4) * soft(z, 0.09, 0.03);
      const tail = soft(z, -0.12, -0.18);
      const ringed = dye(dye(back, 0x7a563a, flank), dye(0xa27d54, 0x5d4332, bars), tail);
      const mouth = bump(y, 0.1105 + 9 * x * x, 0.0018) * soft(z, 0.176, 0.19);
      return [dye(dye(ringed, 0x2c2128, soft(z, -0.28, -0.33)), 0x4a3024, 0.9 * mouth)];
    },
  );
  // One dark band goes right round the front of its head, and it sees with all of that.
  flesh.patch(
    10,
    34,
    (u, v) => {
      const [turn, off] = [(0.5 - v) * 4.1, u * Math.PI];
      const end = Math.sqrt(Math.max(0, 1 - Math.abs(2 * v - 1) ** 5));
      const out = 1 + 0.13 * Math.sin(off) * end - 0.09 * (1 - end) + 0.03 * u;
      return [
        -Math.sin(turn) * 0.0338 * out,
        0.1255 + 0.0115 * Math.cos(off) * end + 0.004 * Math.cos(turn),
        0.166 + Math.cos(turn) * 0.0365 * out * (1 - 0.1 * Math.abs(Math.cos(off))),
      ];
    },
    (u, v) => {
      const lid = Math.max(
        soft(Math.abs(u - 0.5), 0.36, 0.48),
        soft(Math.abs(v - 0.5), 0.45, 0.49),
      );
      // A row of facets, each with a little of the sky in it.
      const facet = bump(u, 0.36, 0.09) * soft(Math.cos(v * Math.PI * 34), 0.2, 0.9);
      return [dye(dye(0x0b0910, 0x51607a, 0.7 * facet), 0x5e3f2c, lid)];
    },
  );
  // Plates down its back, each one over the edge of the next.
  for (const [z, top, size] of [
    [-0.09, 0.14, 0.026],
    [-0.053, 0.149, 0.035],
    [-0.014, 0.1525, 0.038],
    [0.026, 0.15, 0.033],
    [0.062, 0.144, 0.025],
  ] as const)
    flesh.patch(
      6,
      26,
      (u, v) => {
        const a = -v * TURN;
        // Round in front, and drawn out to a blunt point behind.
        const long = 0.0235 * (1 + 0.38 * Math.max(0, -Math.sin(a)) ** 3);
        const [x, on] = [Math.cos(a) * size * u, Math.sin(a) * long * u];
        const edge = u > 0.999 ? 0.006 : 0;
        return [
          x,
          top +
            0.0075 * (1 - u ** 3) +
            0.004 * bump(x, 0, 0.006) * (1 - u) -
            0.1 * on -
            7.5 * x * x -
            edge,
          z + on,
        ];
      },
      (u, v) => {
        const years = 0.5 + 0.5 * Math.sin(u * 24);
        const horn = dye(0x9a7047, 0x7c5637, 0.6 * years);
        return [
          dye(
            dye(horn, 0xc9a06c, 0.7 * bump(Math.cos(v * TURN), 0, 0.2)),
            0x4d3223,
            soft(u, 0.8, 1),
          ),
        ];
      },
      { closed: true },
    );
  flesh.grows(0.008);
  const skin = (t: number): readonly [number] => [
    dye(dye(sand, 0x8a6643, soft(t, 0.3, 0.55)), 0x3a2a24, soft(t, 0.68, 0.85)),
  ];
  for (const side of [-1, 1]) {
    // A heavy thigh, a shin that goes back, and a long foot.
    flesh.tube(
      [
        ...curve(
          [side * 0.034, 0.1, -0.03],
          [side * 0.074, 0.088, 0.012],
          [side * 0.066, 0.045, 0.004],
          5,
        ),
        ...curve(
          [side * 0.066, 0.045, 0.004],
          [side * 0.066, 0.016, -0.034],
          [side * 0.068, 0.007, -0.03],
          3,
        ).slice(1),
        [side * 0.07, 0.005, 0.004],
        [side * 0.072, 0.004, 0.026],
      ],
      (t) => 0.025 * (1 - t) ** 1.5 + 0.0055 * (1 - 0.6 * Math.max(0, t - 0.8) * 5),
      ...[8, 0],
      skin,
    );
  }
  flesh.tube(
    [
      ...curve([0, 0.092, 0.078], [0, 0.052, 0.118], [0, 0.014, 0.098], 6),
      [0, 0.005, 0.104],
      [0, 0.004, 0.128],
    ],
    (t) => 0.02 * (1 - t) ** 1.4 + 0.0055 * (1 - 0.6 * Math.max(0, t - 0.8) * 5),
    ...[8, 1],
    skin,
  );
  // The crest: seven thin blades that open like a hand.
  flesh.grows(0);
  for (let i = -3; i <= 3; i++) {
    const lean = i * 0.27;
    const long = 0.112 - 0.006 * i * i;
    flesh.fin({
      root: [
        [i * 0.0055, 0.15, 0.124],
        [i * 0.0055, 0.146, 0.1],
      ],
      tip: [
        [Math.sin(lean) * long, 0.146 + Math.cos(lean) * long, 0.108],
        [Math.sin(lean) * long * 0.9, 0.146 + Math.cos(lean) * long * 0.86, 0.08],
      ],
      ...{ thick: 0.007, steps: 4, tint: 0xa8452a, edge: 0xffa04a, glow: 0.4, beat: CREST },
    });
  }
  return flesh.build();
}

/** Earth thrown up round a way down. It has no floor: only the dark. */
export function burrow(): BufferGeometry {
  const flesh = new Flesh().turned(
    [
      [0.012, 0],
      [0.012, 0.115],
      [0.024, 0.14],
      [0.058, 0.172],
      [0.074, 0.205],
      [0.068, 0.245],
      [0.04, 0.32],
      [0.012, 0.42],
      [-0.03, 0.54],
      [-0.09, 0.66],
    ],
    30,
    (x, y, z) => {
      const out = Math.hypot(x, z);
      if (out < 0.125) return [0x050406];
      if (out < 0.155) return [0x2a1f1a];
      return [y > 0.05 ? 0xb49a70 : 0xbfa67c];
    },
    { lobes: 3, depth: 0.1 },
  );
  // Crumbs that rolled down the outside of it.
  for (let i = 0; i < 9; i++) {
    const a = i * 2.39996;
    const r = 0.27 + 0.03 * (i % 6);
    const size = 0.012 + 0.005 * (i % 3);
    flesh.knob(
      [Math.cos(a) * r, 0.062 - (r - 0.25) * 0.28, Math.sin(a) * r],
      [size, size * 0.8, size],
      0x9c8158,
      0xc4ab80,
    );
  }
  return flesh.build();
}

const rooted: Frame = { head: 'attribute vec3 live;', normal: '', position: '' };

// ----------------------------------------------------------------------------------- Tide stilt

/**
 * Three legs laid between a turning body and feet that stay where they were put. `live` is its
 * beat, the light round its rim, and how far down its feelers reach.
 */
const stride: Frame = {
  head: /* glsl */ `
    attribute vec3 live, foot0, foot1, foot2;
  `,
  normal: /* glsl */ `
    skinLight = live.y;
    vec3 skinHip = vec3(0.0), skinFoot = vec3(0.0), skinOut = vec3(0.0), skinMid = vec3(0.0);
    vec3 skinSide = vec3(1.0, 0.0, 0.0), skinTop = vec3(0.0, 1.0, 0.0);
    bool skinLeg = limb.y > 0.5 && limb.y < 3.5;
    if (skinLeg) {
      float skinAt = (limb.y - 1.0) * 2.0944 + ${HIP.toFixed(3)};
      skinOut = vec3(sin(skinAt), 0.0, cos(skinAt));
      skinHip = skinOut * 0.2 + vec3(0.0, -0.02, 0.0);
      skinFoot = limb.y < 1.5 ? foot0 : limb.y < 2.5 ? foot1 : foot2;
      float t = limb.x, u = 1.0 - t;
      // Up and out from the hip, and straight down to the ground.
      float skinFar = length(skinFoot - skinHip);
      vec3 p1 = skinHip + skinOut * 0.34 + vec3(0.0, max(0.1, 0.95 - 0.42 * skinFar), 0.0);
      vec3 p2 = skinFoot + skinOut * 0.14 + vec3(0.0, 0.62 * skinFar, 0.0);
      skinMid = u * u * u * skinHip + 3.0 * u * u * t * p1 + 3.0 * u * t * t * p2 + t * t * t * skinFoot;
      vec3 skinWay = normalize(3.0 * u * u * (p1 - skinHip) + 6.0 * u * t * (p2 - p1) + 3.0 * t * t * (skinFoot - p2) + 1e-5);
      skinSide = normalize(cross(skinWay, vec3(skinOut.z, 0.0, -skinOut.x)));
      skinTop = cross(skinSide, skinWay);
      objectNormal = normalize(skinSide * position.x + skinTop * position.y);
    }
  `,
  position: /* glsl */ `
    if (skinLeg) transformed = skinMid + skinSide * position.x + skinTop * position.y;
    else if (limb.y > 9.0) {
      // Feelers hang and stir, and go down into the sand when it stops.
      float skinSway = live.x * 0.7 + limb.y;
      transformed.y *= 0.55 + 0.75 * live.z;
      transformed.x += limb.x * (0.07 * sin(skinSway) + 0.05 * live.z * sin(live.x * 3.0 + limb.y * 2.0));
      transformed.z += limb.x * (0.07 * cos(skinSway * 0.8) + 0.05 * live.z * cos(live.x * 2.6 + limb.y));
    }
  `,
};

function stilt(): BufferGeometry {
  const slate = 0x3a4c53;
  // Three shells, one under another, each with a ring of lamps under its lip.
  const flesh = new Flesh().turned(
    smooth(
      [
        [0.3, 0],
        [0.292, 0.03],
        [0.262, 0.056],
        [0.235, 0.064],
        [0.215, 0.1],
        [0.18, 0.158],
        [0.158, 0.172],
        [0.142, 0.166],
        [0.132, 0.14],
        [0.115, 0.17],
        [0.08, 0.235],
        [0.058, 0.25],
        [0.04, 0.243],
        [0.03, 0.212],
        [0.01, 0.25],
        [-0.03, 0.315],
        [-0.056, 0.328],
        [-0.076, 0.318],
        [-0.09, 0.27],
        [-0.125, 0.17],
        [-0.16, 0.08],
        [-0.17, 0],
      ],
      0.011,
    ),
    72,
    (x, y, z, around) => {
      // Rays run down from the top, and each lip is worn pale.
      const lip = Math.max(...[0.15, 0.047, -0.07].map((at) => bump(y, at, 0.011)));
      const tuck = Math.max(...[0.131, 0.03].map((at) => bump(y, at, 0.007)));
      const streak = soft(Math.sin(around * Math.PI * 24 + Math.hypot(x, z) * 30), 0.2, 0.9);
      const shell = dye(dye(slate, 0x6a8388, 0.8 * streak), 0xa8b8ac, 0.85 * lip);
      const top = dye(shell, 0xb9cfc6, soft(y, 0.225, 0.25));
      const under = soft(y, -0.08, -0.095);
      return [
        dye(dye(top, 0x1a2226, 0.8 * tuck * (1 - under)), 0xc9a98c, under),
        0.2 * soft(y, 0.23, 0.26) + 0.3 * tuck * (1 - under),
      ];
    },
    { lobes: 3, depth: 0.09 },
  );
  // Under each lip hangs a ring of lamps.
  for (const [y, half, many] of [
    [0.142, 0.16, 15],
    [0.036, 0.236, 21],
    [-0.083, 0.309, 27],
  ] as const)
    for (let i = 0; i < many; i++) {
      const a = (i / many) * TURN;
      const out = half * (1 + 0.09 * Math.cos(3 * a));
      const size = 0.0075 + 0.0025 * Math.cos(3 * a);
      const at: Triple = [Math.cos(a) * out, y, Math.sin(a) * out];
      flesh.bead(at, [size, size * 1.25], () => [0xffd9a0, 1.7], [0, 0], 4, 7);
    }
  for (let i = 0; i < 3; i++)
    flesh.leg(
      i + 1,
      7,
      22,
      // A thick thigh, a knot at the knee, and a foot spread to stand on sand.
      (t) =>
        0.026 * (1 - t) ** 1.6 +
        0.0165 +
        0.012 * Math.exp(-(((t - 0.4) / 0.045) ** 2)) +
        0.045 * Math.max(0, (t - 0.965) / 0.035),
      (t) => [
        t > 0.94 ? 0x1c2629 : Math.sin(t * 60) > 0.7 ? 0x64797a : 0x3b4d52,
        t < 0.06 ? 0.2 : 0,
      ],
    );
  for (let i = 0; i < 6; i++) {
    const a = ((i + 0.5) / 6) * TURN;
    const at = (r: number, y: number, by = 0): Triple => [
      Math.cos(a + by) * r,
      y,
      Math.sin(a + by) * r,
    ];
    flesh.fin({
      root: [at(0.1, -0.13, -0.12), at(0.1, -0.13, 0.12)],
      tip: [at(0.075, -0.66, -0.04), at(0.075, -0.66, 0.04)],
      ...{ thick: 0.016, steps: 7, tint: 0xb48a78, edge: 0xe0b59a, glow: 0.9 },
      beat: PARTS + i,
    });
  }
  return flesh.build();
}

// -------------------------------------------------------------------------------------- Rainback

/** `live` is its beat, its light, and how far out of the shell it is. */
const crawl: Frame = {
  head: 'attribute vec3 live, move; varying float skinWet;',
  normal: /* glsl */ `
    skinLight = limb.y > 0.5 ? live.y : live.y * smoothstep(0.3, 1.0, live.z);
    skinWet = live.z;
  `,
  position: /* glsl */ `
    if (limb.y > 0.5) {
      // Drawn in to nothing much, and out to half as long again as the shell.
      float skinOut = live.z * live.z * (3.0 - 2.0 * live.z);
      transformed.z *= mix(0.45, 1.0, skinOut);
      transformed.x *= mix(0.72, 1.0, skinOut);
      transformed.y *= mix(0.25, 1.0, skinOut);
      // Slow waves of the foot, from back to front, that draw it along a little at a time.
      float skinWave = position.z * 34.0 - live.x * 2.6;
      transformed.y += 0.007 * skinOut * sin(skinWave);
      transformed.z += 0.007 * skinOut * cos(skinWave) * smoothstep(0.1, 0.0, position.y);
      // Its head goes from side to side, and leads the way into a turn.
      float skinLead = smoothstep(0.04, 0.34, position.z);
      transformed.x += skinOut * (0.024 * skinLead * sin(live.x * 0.6) + 0.55 * position.z * position.z * move.x);
      transformed.y += 0.012 * skinOut * skinLead * sin(live.x * 0.43);
      if (limb.y > 1.5) {
        transformed.y += limb.x * (skinOut - 1.0) * 0.06;
        transformed.x += limb.x * skinOut * (0.03 * sin(live.x * 0.9 + limb.y * 2.1 - limb.x) + 0.1 * move.x);
        transformed.z += limb.x * skinOut * 0.018 * cos(live.x * 0.7 + limb.y * 3.7);
      }
    } else {
      transformed.y += 0.036 * live.z;
      transformed.y += position.z * 0.05 * live.z * sin(live.x * 1.3);
    }
  `,
  shared: 'varying float skinWet;',
  tone: 'diffuseColor.rgb *= 1.0 - 0.22 * skinWet;',
};

function rainback(): BufferGeometry {
  // A shell like a limpet's. Its top lies towards the back, and ribs run down from there to the hem.
  const hem = 14;
  const rows = 18;
  const flesh = new Flesh().patch(
    rows,
    72,
    (u, v) => {
      const a = v * TURN;
      const n = u * rows;
      const t = Math.min(1, n / hem);
      // Under the hem it turns in, and shuts.
      const out = n <= hem ? t ** 0.92 : 1 - 0.99 * ((n - hem) / (rows - hem));
      const rib = Math.cos(a * 17 + 0.8 * Math.sin(a * 2)) + 0.4 * Math.cos(a * 29);
      const step = Math.sin(t * 27 + 0.5 * Math.sin(a * 3));
      const wide = out * (1 + (0.021 * rib + 0.012 * Math.sin(a * 3 + 1)) * t + 0.01 * step * t);
      const [x, z] = [Math.sin(a) * 0.16 * wide, Math.cos(a) * 0.182 * wide];
      const dome =
        0.108 * (1 - t ** 1.75) ** 0.92 + 0.0022 * rib * t * (1 - t) * 4 + 0.0016 * step * t;
      const y = n <= hem ? dome : -0.006 - 0.006 * Math.sin(((n - hem) / (rows - hem)) * Math.PI);
      return [x, y, z + 0.007 - 0.04 * (1 - t) ** 1.5];
    },
    (u, v) => {
      const a = v * TURN;
      const n = u * rows;
      if (n > hem + 0.5) return [0x3c3f40];
      const t = n / hem;
      const rib = 0.5 + 0.5 * Math.cos(a * 17 + 0.8 * Math.sin(a * 2));
      // Rings of growth, one for every wet season.
      const wet = soft(Math.sin(t * 27 + 0.5 * Math.sin(a * 3)), -0.2, 0.8);
      const slate = dye(dye(0x565d66, 0x868b8c, 0.65 * rib + 0.2), 0x474e58, 0.55 * (1 - wet));
      // Worn pale at the top, and green where the damp stays longest.
      const worn = soft(t, 0.42 + 0.08 * Math.sin(a * 5), 0.1);
      const moss =
        soft(Math.sin(a * 2 + 0.7) + Math.sin(a * 7) * 0.4, 0.3, 1) * soft(t, 0.45, 0.85);
      const shell = dye(dye(slate, 0xc2c3b4, 0.85 * worn), 0x66754e, 0.6 * moss * (1 - rib * 0.6));
      return [dye(shell, 0xd6d3bd, 0.6 * soft(t, 0.95, 1)), 0.13 * (1 - wet) * soft(t, 0.2, 0.4)];
    },
    { closed: true },
  );
  // The soft part, put away for most of its life.
  flesh.grows(0);
  flesh.loft(
    flowing(
      [
        ring(0.336, 0.001, 0.016, 0.018),
        ring(0.33, 0.019, 0.007, 0.032),
        ring(0.31, 0.043, 0.002, 0.05),
        ring(0.25, 0.064, 0, 0.064),
        ring(0.14, 0.082, 0, 0.062),
        ring(0, 0.094, 0, 0.05),
        ring(-0.14, 0.074, 0, 0.044),
        ring(-0.24, 0.04, 0, 0.028),
        ring(-0.31, 0.002, 0.002, 0.006),
      ],
      0.02,
    ),
    22,
    (x, y, z, around) => {
      const spot =
        soft(Math.sin(z * 70) * Math.sin(Math.abs(x) * 95), 0.3, 0.8) * soft(around, -0.2, 0.1);
      const skin = dye(0x7cc7bd, 0x3f8f95, soft(around, -0.1, 0.65));
      const hem = bump(around, -0.35, 0.22);
      const lip = bump(y, 0.014, 0.003) * soft(z, 0.312, 0.326);
      return [
        dye(dye(dye(skin, 0xbfeadb, 0.6 * hem), 0xd5f5e2, 0.7 * spot), 0x2b5c62, 0.8 * lip),
        0.06 + 0.7 * spot,
      ];
    },
    [0, 1],
  );
  flesh.grows(0.008);
  // Three feelers, each with a bead of light at the end.
  for (const [across, long, beat] of [
    [0, 0.13, 2],
    [-0.034, 0.09, 3],
    [0.034, 0.09, 4],
  ] as const)
    flesh.tube(
      curve(
        [across, 0.036, 0.304],
        [across * 1.6, 0.06 + long * 0.75, 0.315 + long * 0.15],
        [across * 2.6, 0.05 + long * 0.8, 0.32 + long],
        26,
      ),
      // Thickest at the root, and a round bead on the end of it.
      (t) =>
        0.0068 * (1 - t) ** 0.7 * (1 - soft(t, 0.8, 0.9)) +
        0.0022 +
        0.0062 * Math.sqrt(Math.max(0, 1 - ((t - 0.925) / 0.08) ** 2)) * soft(t, 0.84, 0.86) -
        0.0021 * soft(t, 0.98, 1),
      ...[9, beat],
      (t) => [dye(0x7cc7bd, 0xeafbe6, soft(t, 0.78, 0.88)), 0.2 + 2.2 * soft(t, 0.8, 0.88)],
      { crowd: 1.5 },
    );
  return flesh.build();
}

// ------------------------------------------------------------------------------------ Ledge kite

/** Half its span in metres, wings out. */
export const SPAN = 1.35;

/**
 * Thin wings that the light comes through. `live` is its beat and that light. The last number is
 * how far it is folded when above 0, and how hard it is flapping when below.
 */
const glide: Frame = {
  head: `attribute vec3 live, move; varying float skinThin;\n${wings}`,
  normal: /* glsl */ `
    skinLight = live.y;
    skinThin = limb.x;
    float skinFold = max(0.0, live.z);
    float skinFlap = max(0.0, -live.z);
    float skinSide = position.x < 0.0 ? -1.0 : 1.0;
    // Folded, the leading edge comes low on the flank and the trailing edges meet on its back.
    float skinTurn = mix(mix(2.25, 0.5, limb.x), -0.12, limb.y);
    // Hard down and slowly up. The hand follows the arm, and the trailing edge follows both.
    vec2 skinArm = skinDown(live.x - 0.3 * limb.y);
    vec3 skinOpen = position;
    if (limb.x > 0.0 && limb.y < 5.0) {
      // On the way up it is half shut, so that it does not push down what it has just lifted.
      float skinShut = skinFlap * skinArm.y * limb.x;
      skinOpen.x *= 1.0 - 0.24 * skinShut;
      skinOpen.z -= 0.3 * limb.x * skinShut;
      float skinHand = skinDown(live.x - 1.0 - 0.45 * limb.y).x;
      // The weight that it carries bends its hands up, and most of all on the outside of a turn.
      float skinTip = 0.3 + 0.9 * skinFlap * skinHand + 0.45 * move.y - 0.5 * skinSide * move.x;
      skinOpen = skinWing(skinOpen, vec2(0.045, 0.016), limb.x,
        (0.08 + 0.58 * skinFlap * skinArm.x) * (1.0 - skinFold), skinTip * (1.0 - skinFold));
      vec3 skinRound = vec3(skinSide * sin(skinTurn), cos(skinTurn), 0.0);
      objectNormal = normalize(mix(skinWinged(objectNormal), skinRound, skinFold));
    }
  `,
  position: /* glsl */ `
    transformed = skinOpen;
    if (limb.x > 0.0) {
      if (limb.y < 5.0) {
        // The trailing edge streams in the air it has just come through.
        transformed.y += 0.022 * limb.x * limb.y * sin(live.x * 2.1 + position.z * 9.0) * (1.0 - skinFold);
        // Laid back along the body, with the tips crossed over the tail.
        float skinHug = 0.098 - 0.066 * smoothstep(0.3, 1.0, limb.x) + 0.005 * skinSide;
        vec3 skinShut = vec3(
          skinSide * skinHug * sin(skinTurn),
          skinHug * cos(skinTurn) - 0.008,
          0.24 - 0.82 * limb.x - 0.16 * limb.y * (1.0 - limb.x));
        transformed = mix(transformed, skinShut, skinFold);
      } else {
        // Its streamers lie along the way that it came.
        float skinLate = limb.x * limb.x;
        transformed.y += 0.05 * limb.x * sin(live.x * 1.3 - limb.x * 2.6 + limb.y) - 0.35 * skinLate * move.y;
        transformed.x += 0.04 * limb.x * sin(live.x * 0.9 - limb.x * 2.0 + limb.y) + 0.45 * skinLate * move.x;
        transformed.x *= 1.0 - 0.6 * skinFold;
      }
    }
    // Each stroke lifts the body that hangs between the wings.
    transformed.y -= 0.07 * skinFlap * skinArm.x;
  `,
  shared: 'varying float skinThin;',
  tone: /* glsl */ `
    // Ribs from the root to the edge, closer together towards the tip.
    float skinAcross = abs(skinPoint.x);
    float skinRib = smoothstep(0.42, 0.5, abs(fract(skinAcross * 6.4 + skinPoint.z * 2.2) - 0.5));
    diffuseColor.rgb *= 1.0 - 0.45 * skinRib * step(0.02, skinThin);
  `,
  shine: /* glsl */ `
    // Sky and sun come through wherever there is nothing but skin.
    skinShine = skinGlowing * (1.0 - 0.7 * skinRib);
  `,
};

function kite(): BufferGeometry {
  const flesh = new Flesh().loft(
    flowing(
      [
        ring(0.47, 0.001, -0.006, -0.004),
        ring(0.452, 0.011, -0.016, 0.004),
        ring(0.4, 0.031, -0.034, 0.024),
        ring(0.345, 0.044, -0.042, 0.043),
        ring(0.28, 0.041, -0.04, 0.041),
        ring(0.17, 0.062, -0.056, 0.055),
        ring(0.02, 0.07, -0.064, 0.056),
        ring(-0.16, 0.05, -0.046, 0.042),
        ring(-0.32, 0.022, -0.02, 0.022),
        ring(-0.4, 0.002, -0.001, 0.003),
      ],
      0.024,
    ),
    18,
    (_x, y, z, around) => {
      const back = dye(0xd9d3c4, 0x3a4250, soft(around, -0.12, 0.3));
      // A dark stripe goes from its beak through the eye and on to the neck.
      const stripe = bump(y, 0.01, 0.013) * soft(z, 0.24, 0.31);
      const beak = soft(z, 0.415, 0.44);
      return [dye(dye(back, 0x10141a, 0.9 * stripe), 0xc8683a, beak)];
    },
  );
  flesh.eye([0.0405, 0.013, 0.352], 0.0125, 0x2a313c, 0xf0a24e, 0.15, { round: 14 });
  // A broad arm, then a hand that tapers and sweeps back.
  const rows = 30;
  for (const side of [-1, 1])
    flesh.sheet(
      Array.from({ length: rows + 1 }, (_, n) => {
        const t = 1 - (1 - n / rows) ** 1.25;
        const x = side * (0.045 + (SPAN - 0.045) * t);
        const lead = 0.2 + 0.13 * Math.sin(Math.min(1, t * 1.9) * Math.PI * 0.5) - 0.74 * t ** 2.6;
        // Scalloped between the ribs. The hand comes round to a tip without a corner in it.
        const back = -0.2 - 0.22 * t ** 1.5 - 0.034 * Math.sin(t * Math.PI * 5) ** 2;
        const out = Math.max(0, (t - 0.62) / 0.38);
        const deep = (lead - back) * (1 - soft(out, 0, 1.15)) * Math.sqrt(1 - out ** 6);
        return {
          lead: [x, 0.02, lead] as const,
          trail: [x, 0.012, lead - deep - 0.0005] as const,
          along: Math.max(0.001, t),
        };
      }),
      8,
      (along, chord) => {
        const skin = dye(0x6b6f74, 0xb9a58c, soft(along, 0.04, 0.2));
        const hem = Math.max(soft(chord, 0.78, 0.98), soft(along, 0.88, 0.97));
        // The arm itself, which runs along the front of it.
        const arm = soft(chord, 0.16, 0.05);
        return [dye(dye(skin, 0xe08a52, hem), 0x2f3743, arm), (0.5 + 0.3 * hem) * (1 - arm)];
      },
    );
  // A keel under the head. It is what touches the water.
  flesh.grows(0);
  flesh.leaf(
    12,
    (u) => {
      const round = rounded(u, 0.45);
      const half = 0.092 * (1 - 0.35 * u) * round + 0.001;
      return [
        [0, -0.028 - 0.145 * u, 0.265 - 0.05 * u],
        [0, 0, half],
        [0.012 * (1 - 0.7 * u) * round + 0.0005, 0, 0],
      ];
    },
    (u, chord) => [
      dye(0x4a5358, dye(0xc8683a, 0xffa35c, soft(chord, 0.4, -0.8) * u), soft(u, 0.02, 0.3)),
    ],
    () => [0, 0],
    16,
  );
  // Two streamers, thin as a thread, with a leaf at the end of each.
  for (const side of [-1, 1])
    flesh.blade(
      26,
      (t) => {
        const leaf = Math.sqrt(Math.max(0, 1 - ((t - 0.83) / 0.171) ** 2));
        const wide = 0.007 * (1 - 0.5 * t) * (1 - soft(t, 0.9, 1)) + 0.02 * leaf ** 1.5 + 0.0004;
        const [x, z] = [side * (0.016 + 0.13 * t ** 1.2), -0.3 - 0.76 * t];
        return [
          [x - side * wide, 0.01, z + 0.1 * wide],
          [x + side * wide, 0.01, z - 0.1 * wide],
          0.003 * (1 - 0.8 * t),
        ];
      },
      (t) => [dye(0x59606e, 0xe08a52, soft(t, 0.35, 0.8)), 0.35 * soft(t, 0.6, 0.9)],
      (t) => [t, PARTS + side],
      8,
    );
  return flesh.build();
}

// ------------------------------------------------------------------------------------ Mist bell

/**
 * Air, held in a skin with nothing in it, over a few long threads. `live` is its beat and its
 * light. `drag` is the way the threads trail, in metres to each metre down.
 */
const float: Frame = {
  fogScale: 0.55,
  head: `attribute vec3 live, drag; varying float skinLit, skinDeep;\n${wings}`,
  normal: /* glsl */ `
    skinLit = live.y;
    skinDeep = limb.y > 0.5 ? limb.x : 0.0;
  `,
  position: /* glsl */ `
    if (limb.y > 0.5) {
      float skinHang = -min(0.0, position.y + 0.12);
      transformed.xz += drag.xz * skinHang * (0.4 + 0.8 * skinHang);
      // What the bell does goes down the threads, and is late and wide by the end of them.
      float skinShut = skinSqueeze(live.x * 1.2 - 1.3 * limb.x);
      transformed.xz *= 1.0 - 0.3 * skinShut * (1.0 - 0.4 * limb.x);
      transformed.y -= 0.09 * limb.x * skinShut;
      transformed.x += 0.09 * limb.x * sin(live.x * 1.1 - skinHang * 2.4 + limb.y * 2.0);
      transformed.z += 0.09 * limb.x * cos(live.x * 0.9 - skinHang * 2.0 + limb.y * 3.1);
    } else {
      // It breathes: the mouth of it opens and draws in, and a ripple goes round.
      float skinLow = smoothstep(0.35, -0.2, position.y);
      float skinTurn = atan(position.z, position.x);
      // Its lip is the last of it to close.
      float skinShut = skinSqueeze(live.x * 1.2 - 0.7 * skinLow);
      transformed.xz *= 1.05 - (0.05 + 0.19 * skinLow) * skinShut
        + 0.03 * skinLow * sin(skinTurn * 6.0 + live.x * 0.8);
      transformed.y *= 0.98 + 0.07 * skinShut;
    }
  `,
  shared: 'varying float skinLit, skinDeep;',
  tone: /* glsl */ `
    float skinRound = atan(skinPoint.z, skinPoint.x);
    // Twelve seams, and a freckle or two between.
    float skinSeam = skinDeep > 0.0 ? 0.0 : smoothstep(0.9, 1.0, abs(cos(skinRound * 6.0)));
  `,
  shine: /* glsl */ `
    float skinRim = pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 2.2);
    bool skinThread = skinDeep > 0.0;
    gl_FragColor.a = skinThread ? 0.6 * (1.0 - 0.75 * skinDeep) : 0.1 + 0.62 * skinRim + 0.22 * skinSeam;
    skinShine = skinLit * (skinThread
      ? 0.5 * (1.0 - skinDeep) + 1.3 * smoothstep(0.1, 0.0, abs(fract(skinDeep * 5.0) - 0.5))
      : 0.12 + 0.5 * skinRim + 0.5 * skinSeam + skinGlowing);
  `,
};

function bell(): BufferGeometry {
  // Open at the top and at the bottom, narrow in the neck and wide in the lip.
  const flesh = new Flesh().turned(
    smooth(
      [
        [0.5, 0.13],
        [0.47, 0.098],
        [0.43, 0.092],
        [0.38, 0.13],
        [0.31, 0.215],
        [0.22, 0.3],
        [0.12, 0.35],
        [0.02, 0.355],
        [-0.07, 0.325],
        [-0.14, 0.3],
        [-0.19, 0.315],
        [-0.225, 0.37],
        [-0.235, 0.425],
      ],
      0.026,
    ),
    72,
    (_x, y, _z, around) => {
      const rim = Math.max(soft(y, -0.226, -0.234), soft(y, 0.486, 0.499));
      const bead = soft(Math.cos(around * Math.PI * 18), 0.1, 0.8);
      const skin = dye(
        dye(0xf2cdb2, 0xcfe2ea, soft(y, -0.12, 0.02)),
        0xf3dfe9,
        soft(y, 0.16, 0.34),
      );
      return [dye(skin, 0xffe0c0, rim), 2 * rim * bead];
    },
    { lobes: 3, depth: 0.07 },
  );
  // A smaller one hangs inside it, upside down. Everything else can be seen through.
  flesh.turned(
    smooth(
      [
        [0.27, 0.07],
        [0.2, 0.052],
        [0.12, 0.075],
        [0.04, 0.1],
        [-0.03, 0.082],
        [-0.08, 0.03],
        [-0.1, 0.002],
      ],
      0.024,
    ),
    24,
    (_x, y) => [0xe79a86, 1.5 - soft(y, 0.04, 0.16)],
  );
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * TURN;
    const r = i ? 0.3 : 0;
    const long = i % 2 ? 1.05 : 0.7;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    flesh.fin({
      root: [
        [x + 0.008, i ? -0.19 : -0.09, z],
        [x - 0.008, i ? -0.19 : -0.09, z],
      ],
      tip: [
        [x * 0.7 + 0.005, -0.2 - long, z * 0.7],
        [x * 0.7 - 0.005, -0.2 - long, z * 0.7],
      ],
      ...{ thick: 0.016, steps: 9, tint: 0xf0c9b0, edge: 0xffe6cf },
      beat: 1 + i,
    });
  }
  return flesh.build();
}

const bothSides = (roughness: number): MeshStandardMaterial => {
  const material = hide(roughness);
  material.side = DoubleSide;
  return material;
};
const clear = (): MeshStandardMaterial => {
  const material = bothSides(0.25);
  material.transparent = true;
  material.depthWrite = false;
  return material;
};

/** How each kind looks. Swarms are only light, and have no body to draw. */
export const looks: Readonly<Record<Exclude<LandHabit, 'swarms'> | 'mouth', Look>> = {
  burrows: {
    name: 'land-skirl',
    body: skirl,
    hide: { name: 'skirl', frame: trot, marks: 46, depth: 0.3, glow: 0xff7a35 },
  },
  mouth: {
    name: 'land-burrow',
    body: burrow,
    hide: { name: 'burrow', frame: rooted, marks: 40, depth: 0.12, glow: 0 },
    material: () => hide(0.95),
  },
  wades: {
    name: 'land-stilt',
    body: stilt,
    hide: { name: 'stilt', frame: stride, marks: 17, depth: 0.3, glow: 0xffb56b },
    material: () => hide(0.4),
  },
  comes_with_rain: {
    name: 'land-rainback',
    body: rainback,
    hide: { name: 'rainback', frame: crawl, marks: 34, depth: 0.45, glow: 0x9ff0dd },
    material: () => hide(0.5),
  },
  soars: {
    name: 'land-kite',
    body: kite,
    hide: { name: 'kite', frame: glide, marks: 9, depth: 0.22, glow: 0xffb27a },
    material: () => bothSides(0.6),
  },
  drifts: {
    name: 'land-bell',
    body: bell,
    hide: { name: 'bell', frame: float, marks: 8, depth: 0.12, glow: 0xffc9a8 },
    material: clear,
  },
  rings_rock: ringerLook,
  stands_ground: {
    name: 'land-bulwark',
    body: bulwark,
    hide: { name: 'bulwark', frame: lumber, marks: 5.5, depth: 0.42, glow: 0xffa64a },
    material: () => hide(0.85),
  },
};
