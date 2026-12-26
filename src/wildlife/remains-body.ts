import type { BufferGeometry } from 'three';
import { dye, Flesh, flowing, soft, type Ring } from './flesh';
import type { Look } from './herd';
import { chance } from './land';

const { abs, cos, PI, sin } = Math;
type Triple = readonly [number, number, number];
const ring = (z: number, half: number, low: number, high: number, square: number): Ring => ({
  ...{ z, half, low, high, square },
});
const BONE = 0xd8cfb2;
const STAIN = 0x7f7d5c;
const DARK = 0x4b4a38;

/** How far round its body a pair of ribs reaches, so far along: widest where its stomachs were. */
const girth = (z: number) => 0.2 + 0.42 * Math.exp(-(((z - 0.05) / 0.62) ** 2));

/**
 * What is left of one that cropped the beds, on its side, as it came down. Its back lies along the
 * bed, and the upper ribs stand up out of the silt. +Z is the head, and the bed is at 0.
 */
function bones(): BufferGeometry {
  const flesh = new Flesh();
  // Not straight. It lay down in a curve, and the last of its tail was carried off.
  const back = (z: number): Triple => [
    -0.36 + 0.12 * cos(z * 1.4) - 0.05 * z * z,
    0.09 + 0.05 * cos(z * 2.1),
    z,
  ];
  const thick = (z: number) => 0.062 - 0.026 * soft(-z, 0.1, 1.2);
  // Every bone is a drum with a waist, and a dark gap on either side of it.
  const drum = (z: number) => abs(sin(((1.08 - z) / 0.123) * PI)) ** 0.35;
  const column = (from: number, to: number, steps: number) =>
    flesh.tube(
      Array.from({ length: steps + 1 }, (_, n) => back(from + ((to - from) * n) / steps)),
      (t) => {
        const z = from + (to - from) * t;
        return thick(z) * (0.62 + 0.38 * drum(z));
      },
      ...[10, 0],
      (t) => [dye(DARK, BONE, 0.25 + 0.75 * drum(from + (to - from) * t))],
    );
  column(1.08, -0.765, 120);
  // The end of its tail came apart.
  for (const [i, x, z] of [
    [0, -0.43, -0.86],
    [1, -0.37, -1.0],
    [2, -0.46, -1.17],
  ] as const)
    flesh.tube(
      [-1, -0.6, 0, 0.6, 1].map((t): Triple => [x + 0.02 * t * (i - 1), 0.05, z + 0.045 * t]),
      (t) => 0.036 * (0.8 + 0.2 * abs(cos(t * PI))) * (t > 0.99 || t < 0.01 ? 0.6 : 1),
      ...[9, 0],
      (t) => [dye(STAIN, BONE, 0.3 + 0.6 * abs(cos(t * PI)))],
    );
  for (let i = 0; i < 15; i++) {
    const z = 1.02 - i * 0.123;
    const [x, y] = back(z);
    // The spine of each bone, which points away from the ribs now.
    const long = 0.1 + 0.07 * sin((i / 15) * PI);
    flesh.tube(
      [
        [x - 0.03, y, z],
        [x - long * 0.6, y + 0.02, z - 0.02],
        [x - long, y + 0.015, z - 0.06],
      ],
      (t) => 0.024 * (1 - 0.6 * t),
      ...[5, 0],
      (t) => [dye(STAIN, BONE, 0.4 + 0.4 * t)],
    );
  }
  for (let i = 0; i < 11; i++) {
    const z = 0.8 - i * 0.142;
    const [x, y] = back(z);
    const wide = girth(z);
    // One of them broke when something pulled at it, and one has gone.
    const reach = i === 7 ? 0 : i === 4 ? 0.45 : 0.86 + 0.14 * chance(i * 2.3);
    const lean = 0.1 + 0.05 * (chance(i * 1.9) - 0.5);
    if (reach)
      flesh.tube(
        Array.from({ length: 11 }, (_, n): Triple => {
          const a = (n / 10) * reach * PI * 0.94;
          return [
            x + wide * (1 - cos(a)) * 0.98,
            y + wide * 0.98 * sin(a),
            z - lean * (n / 10) * 2 + 0.05 * sin(a),
          ];
        }),
        (t) => 0.03 * (1 - 0.35 * t) * (1 + 0.25 * sin(t * PI)),
        ...[6, 0],
        (t) => [dye(STAIN, BONE, 0.25 + 0.75 * soft(sin(t * reach * PI), 0.05, 0.7))],
      );
    // Those underneath are flat on the bed, and mostly in it.
    flesh.tube(
      Array.from({ length: 6 }, (_, n): Triple => {
        const t = n / 5;
        return [x + 1.5 * wide * t, 0.025 + 0.03 * sin(t * PI), z - 0.1 * t - 0.05 * sin(t * PI)];
      }),
      (t) => 0.026 * (1 - 0.4 * t),
      ...[5, 0],
      () => [dye(DARK, BONE, 0.5)],
    );
  }
  // One that was dragged a little way off.
  flesh.tube(
    Array.from({ length: 9 }, (_, n): Triple => {
      const a = (n / 8) * PI * 0.7;
      return [0.95 + 0.3 * cos(a), 0.03 + 0.02 * sin(a * 2), -0.75 + 0.42 * sin(a)];
    }),
    (t) => 0.027 * (1 - 0.4 * t),
    ...[5, 0],
    () => [dye(STAIN, BONE, 0.7)],
  );
  // The skull, tipped over, with the wide lip that it cropped with.
  const skull = flowing(
    [
      ring(1.72, 0.2, 0.05, 0.13, 3),
      ring(1.66, 0.25, 0.03, 0.17, 3),
      ring(1.52, 0.2, 0.03, 0.24, 2.6),
      ring(1.36, 0.17, 0.03, 0.31, 2.3),
      ring(1.2, 0.2, 0.03, 0.35, 2.2),
      ring(1.08, 0.13, 0.05, 0.26, 2.2),
      ring(1.02, 0.05, 0.1, 0.18, 2),
    ],
    0.05,
  );
  flesh.loft(skull, 20, (x, y, z) => {
    const socket = Math.exp(
      -(((Math.abs(x) - 0.13) / 0.05) ** 2) - ((z - 1.33) / 0.065) ** 2 - ((y - 0.24) / 0.07) ** 2,
    );
    const seam = Math.exp(-((x / 0.012) ** 2)) * soft(z, 1.1, 1.3);
    return [
      dye(dye(dye(STAIN, BONE, soft(y, 0.03, 0.2)), 0x2a2a20, socket * 1.3), DARK, 0.5 * seam),
    ];
  });
  for (let i = 0; i < 9; i++) {
    const x = (i / 8 - 0.5) * 0.4;
    if (i === 3 || i === 6) continue;
    flesh.tube(
      [
        [x, 0.08, 1.68],
        [x * 1.05, 0.05, 1.76],
        [x * 1.08, 0.02, 1.8],
      ],
      (t) => 0.018 * (1 - 0.5 * t),
      ...[5, 0],
      (t) => [dye(BONE, STAIN, 0.6 * t)],
    );
  }
  // The blade of its shoulder, which slid off to the front.
  flesh.patch(
    5,
    14,
    (u, v) => {
      const a = -v * PI * 2;
      const r = u * (0.17 + 0.06 * cos(a - 0.4) + 0.03 * cos(2 * a));
      return [0.55 + r * cos(a), 0.05 + 0.05 * (1 - u * u) + 0.03 * sin(a) * u, 0.72 + r * sin(a)];
    },
    (u) => [dye(BONE, STAIN, soft(u, 0.5, 1))],
    { closed: true },
  );
  return flesh.build();
}

export const bonesLook: Look = {
  name: 'sea-bones',
  body: bones,
  hide: {
    name: 'bones',
    frame: { head: 'attribute vec3 live, move;', normal: '', position: '' },
    ...{ marks: 30, depth: 0.35, glow: 0x000000 },
  },
};
