import { DoubleSide, type BufferGeometry, type MeshStandardMaterial } from 'three';
import type { CreatureHabit } from '../contracts';
import { bump, dye, Flesh, flowing, soft, type Ring } from './flesh';
import type { Look } from './herd';
import { hide, paces, wings, type Frame } from './skin';

/** The ways of living that belong to one built place. */
export type CityHabit = Extract<
  CreatureHabit,
  'crosses_courts' | 'climbs_stone' | 'grazes_in_line' | 'rides_warm_air' | 'circles_at_night'
>;

type Triple = readonly [number, number, number];
const ring = (z: number, half: number, low: number, high: number, square = 2): Ring => ({
  ...{ z, half, low, high, square },
});
const TURN = Math.PI * 2;
/** In `limb.y`: a neck and head that can be let down. */
const NECK = 10;

// -------------------------------------------------------------------------------- Court strider

/** `live` is its beat, how much of a stride it makes, and how far its head is down. */
const stride: Frame = {
  head: `attribute vec3 live, move;\n${paces}`,
  normal: 'skinLight = 1.0;',
  position: /* glsl */ `
    // Three light steps to a stride. It leans into its run, and rides up over each foot.
    vec3 skinWeight = vec3(
      move.y - 0.16 * live.y * live.y + 0.03 * live.y * sin(3.0 * live.x),
      0.012 * live.y * sin(live.x + 1.2) - 0.03 * move.x,
      0.018 * live.y * cos(3.0 * live.x - 1.2) + 0.003 * sin(skinTime * 2.3 + live.x));
    vec3 skinOver = skinCarry(transformed, 0.42, skinWeight);
    if (limb.y > 9.0) {
      // The neck swings down from the shoulder until the beak is on the ground.
      vec2 skinRoot = vec2(0.47, 0.1);
      float skinBow = 2.15 * live.z * smoothstep(0.0, 0.5, limb.x) + 0.12 * live.y;
      vec2 skinArm = transformed.yz - skinRoot;
      transformed.yz = skinRoot + vec2(
        skinArm.x * cos(skinBow) - skinArm.y * sin(skinBow),
        skinArm.x * sin(skinBow) + skinArm.y * cos(skinBow));
      // Its head stays where it was while the body goes on under it, and then catches up. It takes
      // no part in the bounce, and turns before the rest does.
      float skinHead = smoothstep(0.2, 0.75, limb.x);
      transformed += mix(skinOver, vec3(skinWeight.y, 0.0, -0.05 * live.y * live.y), 0.8 * skinHead);
      transformed.z += 0.04 * skinHead * live.y * (1.0 - live.z) * skinPace(3.0 * live.x, 0.62).x;
      transformed.x += move.x * (0.05 * skinHead + 0.5 * max(0.0, transformed.z - 0.2) * skinHead);
    } else if (limb.y > 0.5) {
      vec2 skinWay = skinPace(live.x + limb.y * 2.0944, 0.36) * live.y;
      transformed += skinLeg(limb.x, skinWay, 0.25, 0.15, 0.07) + (1.0 - limb.x) * skinOver;
    } else {
      transformed += skinOver;
      // The tail goes the other way.
      transformed.x -= move.x * 0.5 * max(0.0, -0.05 - position.z);
    }
  `,
};

function strider(): BufferGeometry {
  const flesh = new Flesh().loft(
    flowing(
      [
        ring(0.2, 0.02, 0.44, 0.475),
        ring(0.14, 0.058, 0.4, 0.505),
        ring(0.06, 0.084, 0.375, 0.53),
        ring(-0.03, 0.088, 0.37, 0.545),
        ring(-0.12, 0.066, 0.392, 0.532),
        ring(-0.2, 0.034, 0.43, 0.505),
        ring(-0.27, 0.01, 0.46, 0.485),
      ],
      0.034,
    ),
    20,
    (_x, _y, z, around) => {
      // Bars across the back, like the joints between slabs. They run out down its sides.
      const bar = soft(Math.sin(z * 74 - 2.2 * (1 - around)), 0.2, 0.7) * soft(around, -0.05, 0.6);
      const back = dye(0x7f748c, 0x3b3549, bar);
      return [dye(back, 0xcbbfca, soft(-around, 0.1, 0.55)), 0.04 * (1 - bar)];
    },
  );
  flesh.grows(0.02);
  // Three legs: one ahead, two behind. A knot at the knee, and a small hard foot.
  for (const [i, [x, z]] of (
    [
      [0, 0.1],
      [-0.07, -0.08],
      [0.07, -0.08],
    ] as const
  ).entries()) {
    const out = i ? 1.7 : 1;
    flesh.tube(
      [
        [x * 0.55, 0.435, z],
        [x * 1.15, 0.36, z + (i ? 0.03 : 0.04)],
        [x * 1.5, 0.25, z + (i ? 0.055 : 0.06)],
        [x * 1.6, 0.19, z + (i ? 0.03 : 0.035)],
        [x * out, 0.09, z],
        [x * out, 0.012, z - 0.005],
        [x * out, 0, z + 0.022],
      ],
      (t) => 0.034 * (1 - t) ** 2.6 + 0.0078 + 0.007 * Math.exp(-(((t - 0.5) / 0.06) ** 2)),
      ...[9, 1 + i],
      (t) => [t > 0.86 ? 0x2a2533 : t > 0.45 && t < 0.56 ? 0xd59a6a : 0x5d546b],
    );
  }
  // A thin neck, and a head that is mostly beak.
  flesh.tube(
    [
      [0, 0.445, 0.07],
      [0, 0.515, 0.155],
      [0, 0.61, 0.185],
      [0, 0.69, 0.19],
      [0, 0.735, 0.215],
      [0, 0.735, 0.27],
      [0, 0.715, 0.35],
    ],
    (t) =>
      0.03 * (1 - t) ** 3 + 0.012 + 0.017 * Math.exp(-(((t - 0.68) / 0.09) ** 2)) - 0.0085 * t ** 6,
    ...[10, NECK],
    (t) => [t > 0.82 ? 0x2a2533 : t > 0.62 ? 0xd59a6a : 0x8d8298, t > 0.62 && t < 0.72 ? 0.3 : 0],
  );
  const own = { round: 10, limb: [0.7, NECK] as const };
  return flesh.eye([0.021, 0.744, 0.236], 0.0075, 0xb07c56, 0x2a1c14, 0, own).build();
}

// ---------------------------------------------------------------------------------- Fin climber

/** `live` is its beat, its light, and how far through a step it is. */
const inch: Frame = {
  head: 'attribute vec3 live;',
  normal: 'skinLight = live.y;',
  position: /* glsl */ `
    // The front goes first, and the back is drawn up after it, one plate after another.
    float skinRear = smoothstep(0.24, -0.26, position.z);
    float skinHump = sin(3.14159 * smoothstep(0.0, 1.0, skinRear));
    transformed.z -= 0.085 * live.z * skinRear;
    transformed.y += 0.04 * live.z * skinHump;
    // In between it breathes, and its edges stay down on the stone.
    transformed.y += 0.004 * (1.0 - live.z) * sin(live.x * 1.3 + position.z * 5.0) * smoothstep(0.0, 0.06, position.y);
    if (limb.x > 0.0) {
      transformed.y += 0.02 * limb.x * live.z * (1.0 + sin(limb.y * 1.7 + live.z * 9.0));
      transformed.z += 0.006 * limb.x * sin(live.x * 0.9 + limb.y * 1.3);
    }
  `,
};

function climber(): BufferGeometry {
  // Eight plates, each lying over the one behind it.
  const rings: Ring[] = [ring(0.27, 0.05, 0, 0.022)];
  const plates = 8;
  for (let i = 0; i < plates; i++) {
    const at = 0.25 - (i * 0.5) / plates;
    const mid = 1 - (Math.abs(i - (plates - 1) / 2) / (plates / 2 + 0.4)) ** 2.4;
    const half = 0.07 + 0.105 * mid;
    const high = 0.026 + 0.056 * mid;
    rings.push(ring(at, half * 0.96, 0, high * 0.86, 2.4));
    rings.push(ring(at - 0.4 / plates, half * 1.04, 0, high * 1.1, 2.4));
    rings.push(ring(at - 0.47 / plates, half * 0.93, 0, high * 0.84, 2.4));
  }
  rings.push(ring(-0.28, 0.03, 0, 0.014));
  const flesh = new Flesh().loft(rings, 22, (x, _y, z, around) => {
    if (around < -0.1) return [0x9f8f8a];
    const t = ((0.25 - z) / 0.5) * plates;
    const seam = t - Math.floor(t) > 0.86;
    const ridge = bump(x, 0, 0.022);
    // Lichen takes hold on the oldest plates first, which are the ones at the back.
    const old = soft(-z, -0.08, 0.24) * (0.55 + 0.45 * Math.sin(x * 34 + Math.floor(t) * 2.3));
    const plate = dye(dye(0x4a4459, 0x7f8468, 0.8 * old), 0x8f8798, ridge);
    return [seam ? 0xe2a56c : plate, seam ? 1 : 0.06 * ridge];
  });
  for (const side of [-1, 1])
    for (let i = 0; i < 11; i++) {
      const z = 0.2 - i * 0.042;
      const wide = 0.1 + 0.07 * Math.sin(((i + 1) / 12) * Math.PI);
      flesh.fin({
        root: [
          [side * wide, 0.014, z + 0.014],
          [side * wide, 0.014, z - 0.014],
        ],
        tip: [
          [side * (wide + 0.045), 0.003, z + 0.004],
          [side * (wide + 0.045), 0.003, z - 0.008],
        ],
        ...{ thick: 0.008, steps: 2, tint: 0xb9a3a0, beat: 1 + i },
      });
    }
  return flesh.build();
}

// ------------------------------------------------------------------------------- Terrace grazer

/** `live` is its beat, how much of a step it makes, and how far its head is down. */
const plod: Frame = {
  head: `attribute vec3 live, move;\n${paces}`,
  normal: 'skinLight = 1.0;',
  position: /* glsl */ `
    // A shell this heavy goes over to the side that stands, and never leaves the ground.
    float skinOwn = instanceMatrix[3].x * 1.3 + instanceMatrix[3].z * 0.7;
    vec3 skinWeight = vec3(
      0.016 * live.y * sin(live.x + 1.0) + move.y,
      0.032 * live.y * sin(live.x + 0.4),
      0.01 * live.y * cos(2.0 * live.x));
    vec3 skinOver = skinCarry(transformed, 0.4, skinWeight);
    if (limb.y > 9.0) {
      // It takes hold, pulls sideways until that gives, and chews for a while with its head down.
      float skinBite = skinTime * 1.1 + skinOwn;
      float skinTear = live.z * pow(max(0.0, sin(skinBite)), 6.0);
      transformed += limb.x * skinOver;
      transformed.y -= limb.x * (0.2 * live.z - 0.055 * skinTear + 0.008 * live.z * sin(skinBite * 7.0));
      transformed.z -= limb.x * (0.05 * (1.0 - live.z) + 0.04 * skinTear);
      transformed.x += limb.x * (0.2 * move.x + 0.075 * sin(skinBite * 0.31) + 0.05 * skinTear * sin(skinBite * 9.0));
    } else if (limb.y > 0.5) {
      vec2 skinWay = skinPace(live.x + limb.y * 2.618, 0.68) * live.y;
      transformed += skinLeg(limb.x, skinWay, 0.15, 0.085, 0.03) + (1.0 - limb.x) * skinOver;
    } else {
      transformed += skinOver;
      transformed.y += 0.012 * sin(skinTime * 0.9 + skinOwn) * smoothstep(0.35, 0.75, position.y);
    }
  `,
};

function grazer(): BufferGeometry {
  // What is under the shell. Nobody sees more of it than the rim of its belly.
  const flesh = new Flesh().loft(
    [
      ring(0.74, 0.16, 0.3, 0.44, 2.6),
      ring(0.68, 0.38, 0.24, 0.56, 2.6),
      ring(0.5, 0.56, 0.2, 0.7, 2.5),
      ring(0.24, 0.65, 0.18, 0.8, 2.4),
      ring(-0.06, 0.67, 0.18, 0.835, 2.4),
      ring(-0.36, 0.62, 0.19, 0.78, 2.4),
      ring(-0.6, 0.48, 0.22, 0.66, 2.5),
      ring(-0.76, 0.28, 0.27, 0.51, 2.5),
      ring(-0.83, 0.09, 0.34, 0.42),
    ],
    56,
    (x, _y, z, around) => {
      if (around < -0.3) return [0x2f2a35];
      const across = Math.asin(Math.max(-1, Math.min(1, x / 0.68)));
      const ridge = soft(Math.cos(across * 11), 0, 0.9);
      // Moss keeps to the grooves between the ridges, where the water runs, and thins towards the rim.
      const moss =
        (1 - ridge) * soft(around, 0.3, 0.9) * (0.7 + 0.3 * Math.sin(z * 6 + across * 4));
      const shell = dye(dye(0x5d5462, 0x8b8088, ridge), 0x6a7350, 0.75 * moss);
      return [dye(shell, 0xa88f86, soft(-around, -0.18, 0.02)), 0.01];
    },
  );
  // The shell has seven ridges from end to end, and it grew from the back: five plates, each of them
  // out over the one behind it, with a rim that turns up and is as uneven as their edges.
  const reach = (u: number) => 0.8 - 1.68 * u;
  const plate = (u: number, v: number) => u * 5 + 0.22 * Math.cos((v - 0.5) * Math.PI * 7) - 0.11;
  const ridged = (v: number) => 0.5 + 0.5 * Math.cos((v - 0.5) * Math.PI * 7);
  flesh.patch(
    35,
    42,
    (u, v) => {
      const s = Math.min(1, Math.abs(reach(u) + 0.04) / 0.84);
      const wide = 0.74 * Math.max(0, 1 - s ** 2.6) ** 0.42 + 0.02;
      const crown = 0.36 + 0.53 * Math.max(0, 1 - s ** 2.3) ** 0.6;
      const across = (v - 0.5) * Math.PI;
      const low = Math.abs(Math.sin(across)) ** 8;
      const step = plate(u, v) - Math.floor(plate(u, v));
      // Highest at the front edge of each plate, where it stops short over the next.
      const lift = (1 - low * 0.4) * (0.045 * (1 - step) ** 1.5 + 0.035 * ridged(v));
      const rim = low * (0.05 + 0.045 * Math.sin(plate(u, v) * Math.PI) ** 2);
      return [
        -Math.sign(Math.sin(across)) *
          (Math.abs(Math.sin(across)) ** 0.82 * wide + lift * Math.abs(Math.sin(across)) + rim),
        0.25 + (crown - 0.25) * Math.cos(across) ** 0.8 + lift * Math.cos(across) + 0.03 * low,
        reach(u) + 0.05 * low * Math.sign(reach(u)) * s,
      ];
    },
    (u, v) => {
      const step = plate(u, v) - Math.floor(plate(u, v));
      const edge = soft(step, 0.86, 1) + soft(-step, -0.09, 0);
      const low = Math.abs(v - 0.5) * 2;
      const rings = 0.5 + 0.5 * Math.sin(step * 26);
      const ridge = ridged(v);
      // Moss keeps to the grooves, where the water runs, and thins towards the rim.
      const moss = (1 - ridge) * soft(-low, -0.8, -0.2) * (0.6 + 0.4 * Math.sin(u * 23 + v * 9));
      const horn = dye(dye(0x574c5e, 0xa3949a, 0.75 * ridge + 0.25 * rings), 0x5f7048, 0.8 * moss);
      return [
        dye(dye(horn, 0xd9b99a, soft(low, 0.8, 0.98) * 0.85), 0x2e2733, Math.min(1, edge) * 0.8),
        0.01,
      ];
    },
  );
  // A broad blunt head, mostly lip, out in front on a wrinkled neck.
  flesh.loft(
    flowing(
      [
        ring(1.325, 0.06, 0.22, 0.29, 2.4),
        ring(1.31, 0.17, 0.175, 0.34, 2.8),
        ring(1.26, 0.245, 0.15, 0.41, 3),
        ring(1.13, 0.235, 0.17, 0.5, 2.6),
        ring(1.0, 0.19, 0.22, 0.53),
        ring(0.94, 0.15, 0.25, 0.49),
        ring(0.88, 0.17, 0.24, 0.5),
        ring(0.81, 0.15, 0.26, 0.48),
        ring(0.74, 0.18, 0.25, 0.5),
        ring(0.55, 0.17, 0.27, 0.48),
      ],
      0.05,
    ),
    20,
    (_x, y, z) => {
      // A pale lip, and a dark line where the mouth shuts under it.
      const skin = dye(0x6a5561, 0x8d7272, soft(y, 0.3, 0.5) * soft(z, 0.9, 1.1));
      const lip = dye(skin, 0xdbb096, soft(z, 1.2, 1.29));
      const fold = bump(z, 0.94, 0.03) + bump(z, 0.81, 0.03);
      return [dye(lip, 0x33272f, bump(y, 0.225, 0.014) * soft(z, 1.1, 1.2) + 0.6 * fold)];
    },
    [1, NECK],
  );
  for (const side of [-1, 1])
    flesh.gaze([side * 0.2, 0.415, 1.11], [side, 0.3, 0.45], 0.036, 0x54434f, 0xc98f3f, {
      ...{ round: 14, limb: [1, NECK] as const },
    });
  for (let i = 0; i < 6; i++) {
    const side = i % 2 ? 1 : -1;
    const z = 0.44 - Math.floor(i / 2) * 0.45;
    const x = side * 0.42;
    flesh.tube(
      [
        [x * 0.9, 0.38, z],
        [x * 1.08, 0.3, z + 0.012],
        [x * 1.22, 0.23, z + 0.025],
        [x * 1.25, 0.17, z + 0.02],
        [x * 1.2, 0.11, z + 0.01],
        [x * 1.19, 0.06, z + 0.02],
        [x * 1.2, 0.025, z + 0.035],
        [x * 1.2, 0, z + 0.04],
      ],
      // A knee that sticks out, a thin shank under it, and a foot like a cushion.
      (t) =>
        0.1 +
        0.022 * bump(t, 0.34, 0.14) -
        0.035 * bump(t, 0.66, 0.16) +
        0.034 * soft(t, 0.78, 0.94),
      ...[10, 1 + (side > 0 ? 0 : 1.2) + Math.floor(i / 2) * 0.8],
      (t) => [
        t > 0.9
          ? 0xb79c88
          : dye(0x74606a, 0x3b303a, soft(t, 0.3, 0.8) * 0.7 + 0.3 * bump(t, 0.5, 0.06)),
      ],
    );
  }
  return flesh.build();
}

// --------------------------------------------------------------------------------- Shaft glider

/** A leaf of skin that leans on the air and never beats. `live` is its beat, and the light through it. */
const soar: Frame = {
  head: `attribute vec3 live, move; varying float skinThin;\n${wings}`,
  normal: /* glsl */ `
    skinLight = live.y;
    skinThin = limb.x;
    vec3 skinOpen = position;
    if (limb.x > 0.0 && limb.y < 5.0) {
      // It gives a little to every gust, first one side and then the other, and its tips the most.
      float skinSide = position.x < 0.0 ? -1.0 : 1.0;
      float skinGust = live.x * 0.8 + 0.7 * skinSide - 0.5 * limb.y;
      skinOpen = skinWing(position, vec2(0.02, 0.0), limb.x, 0.07 + 0.06 * sin(skinGust) + 0.2 * move.y,
        0.44 + 0.17 * sin(skinGust - 1.2) + 0.5 * move.y - 0.6 * skinSide * move.x);
      objectNormal = skinWinged(objectNormal);
    }
  `,
  position: /* glsl */ `
    transformed = skinOpen;
    if (limb.y > 5.0) {
      transformed.x += 0.06 * limb.x * sin(live.x * 1.2 - limb.x * 3.0) + 0.5 * limb.x * limb.x * move.x;
      transformed.y += 0.05 * limb.x * sin(live.x * 0.9 - limb.x * 2.4) - 0.3 * limb.x * limb.x * move.y;
    } else transformed.y += 0.016 * limb.x * limb.y * sin(live.x * 1.6 + position.z * 7.0 - limb.x * 2.0);
  `,
  shared: 'varying float skinThin;',
  tone: /* glsl */ `
    // Veins fan out from the root, and fork.
    float skinAngle = atan(skinPoint.z + 0.35, abs(skinPoint.x) + 0.02);
    float skinVein = smoothstep(0.4, 0.5, abs(fract(skinAngle * 3.4) - 0.5))
      + 0.6 * step(0.45, skinThin) * smoothstep(0.42, 0.5, abs(fract(skinAngle * 6.8 + 0.25) - 0.5));
    diffuseColor.rgb *= 1.0 - 0.4 * min(1.0, skinVein) * step(0.02, skinThin);
  `,
  shine: /* glsl */ `
    skinShine = skinGlowing * (1.0 - 0.6 * min(1.0, skinVein));
    gl_FragColor.a = skinThin > 0.02 ? 0.5 + 0.4 * min(1.0, skinVein) : 0.95;
  `,
};

function glider(): BufferGeometry {
  const flesh = new Flesh().loft(
    [
      ring(0.3, 0.008, -0.008, 0.008),
      ring(0.22, 0.03, -0.022, 0.024),
      ring(0.06, 0.036, -0.026, 0.03),
      ring(-0.14, 0.02, -0.014, 0.018),
      ring(-0.3, 0.006, -0.004, 0.006),
    ],
    10,
    (_x, _y, _z, around) => [around > 0 ? 0xa58a92 : 0xe9dcd8],
  );
  const rows = 16;
  for (const side of [-1, 1])
    flesh.sheet(
      Array.from({ length: rows + 1 }, (_, n) => {
        const t = n / rows;
        // Nearly round from above, like the key of a tree.
        const deep = Math.sqrt(Math.max(0, 1 - t ** 2.4));
        return {
          lead: [side * (0.02 + 0.8 * t), 0.004, 0.02 + 0.24 * deep - 0.1 * t] as const,
          trail: [side * (0.02 + 0.8 * t), 0, -0.02 - 0.36 * deep - 0.1 * t] as const,
          along: Math.max(0.03, t),
        };
      }),
      5,
      (along, chord) => {
        const edge = chord < 0.08 || chord > 0.92 || along > 0.95;
        return [edge ? 0xe7a88a : 0xeadfdc, edge ? 0.7 : 0.42];
      },
    );
  flesh.fin({
    root: [
      [0.012, 0, -0.26],
      [-0.012, 0, -0.26],
    ],
    tip: [
      [0.03, 0, -0.78],
      [-0.03, 0, -0.78],
    ],
    ...{ thick: 0.006, steps: 7, tint: 0xe7a88a, edge: 0xfff0e2, glow: 0.4, beat: 6 },
  });
  return flesh.build();
}

const leaf = (): MeshStandardMaterial => {
  const material = hide(0.5);
  material.side = DoubleSide;
  material.transparent = true;
  return material;
};

// --------------------------------------------------------------------------------- Drowned lamp

/** It shuts quickly, which carries it on, and opens slowly while it drifts. `live` is its beat and its light. */
const pulse: Frame = {
  fogScale: 0.6,
  head: `attribute vec3 live;\n${wings}`,
  normal: 'skinLight = live.y * (0.85 + 0.35 * skinSqueeze(live.x));',
  position: /* glsl */ `
    if (limb.y > 0.5) {
      // Each stroke runs down its arms, draws them in, and leaves the ends of them behind.
      float skinShut = skinSqueeze(live.x - 0.5 - 1.5 * limb.x);
      transformed.xy *= 1.0 - 0.42 * skinShut * (1.0 - 0.5 * limb.x);
      transformed.z -= 0.16 * limb.x * skinSqueeze(live.x - 0.9 * limb.x);
      transformed.x += 0.08 * limb.x * sin(live.x - limb.x * 2.6 + limb.y);
      transformed.y += 0.08 * limb.x * cos(live.x * 0.8 - limb.x * 2.2 + limb.y * 1.7);
    } else {
      // Its crown begins and its lip is late, and flares again before the crown is round.
      float skinMouth = smoothstep(0.24, -0.28, position.z);
      float skinShut = skinSqueeze(live.x - 0.55 * skinMouth);
      transformed.xy *= 1.04 - (0.05 + 0.31 * skinMouth) * skinShut;
      transformed.z = (transformed.z + 0.05) * (0.97 + 0.16 * skinShut) - 0.05;
    }
  `,
};

function lamp(): BufferGeometry {
  // The dome goes first, along +Z. The ring of lights is round the widest part.
  const flesh = new Flesh().loft(
    [
      ring(0.33, 0.05, -0.05, 0.05),
      ring(0.29, 0.17, -0.17, 0.17),
      ring(0.2, 0.28, -0.28, 0.28),
      ring(0.08, 0.345, -0.345, 0.345),
      ring(0.02, 0.36, -0.36, 0.36),
      ring(-0.02, 0.36, -0.36, 0.36),
      ring(-0.08, 0.35, -0.35, 0.35),
      ring(-0.2, 0.3, -0.3, 0.3),
      ring(-0.26, 0.27, -0.27, 0.27),
      ring(-0.2, 0.2, -0.2, 0.2),
      ring(-0.05, 0.12, -0.12, 0.12),
    ],
    40,
    (x, y, z) => {
      const turn = Math.atan2(y, x) / TURN;
      const band = Math.abs(z) < 0.03;
      const bead = band && Math.cos(turn * TURN * 20) > 0.1;
      const rib = Math.abs(Math.cos(turn * TURN * 5)) > 0.96;
      return [
        band ? 0xfff3d8 : rib ? 0x8f7fa6 : z > 0.15 ? 0x6b6188 : 0x4d4a70,
        bead ? 2.6 : band ? 1 : rib ? 0.28 : 0.1,
      ];
    },
  );
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TURN;
    const at = (r: number, z: number, by: number): Triple => [
      Math.cos(a + by) * r,
      Math.sin(a + by) * r,
      z,
    ];
    flesh.fin({
      root: [at(0.16, -0.14, 0.2), at(0.16, -0.14, -0.2)],
      tip: [at(0.1, -0.95 - 0.16 * (i % 2), 0.06), at(0.1, -0.95 - 0.16 * (i % 2), -0.06)],
      ...{ thick: 0.02, steps: 8, tint: 0x8a7ba4, edge: 0xffd9a8, glow: 0.8, beat: 1 + i },
    });
  }
  return flesh.build();
}

export const cityLooks: Readonly<Record<CityHabit, Look>> = {
  crosses_courts: {
    name: 'city-strider',
    body: strider,
    hide: { name: 'strider', frame: stride, marks: 34, depth: 0.25, glow: 0xffc08a },
  },
  climbs_stone: {
    name: 'city-climber',
    body: climber,
    hide: { name: 'climber', frame: inch, marks: 24, depth: 0.5, glow: 0xffb070 },
  },
  grazes_in_line: {
    name: 'city-grazer',
    body: grazer,
    hide: { name: 'grazer', frame: plod, marks: 7, depth: 0.5, glow: 0xffc08a },
  },
  rides_warm_air: {
    name: 'city-glider',
    body: glider,
    hide: { name: 'glider', frame: soar, marks: 12, depth: 0.12, glow: 0xffd9c4 },
    material: leaf,
  },
  circles_at_night: {
    name: 'city-lamp',
    body: lamp,
    hide: { name: 'lamp', frame: pulse, marks: 9, depth: 0.2, glow: 0xffd49a },
  },
};
