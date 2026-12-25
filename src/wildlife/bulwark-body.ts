import type { BufferGeometry } from 'three';
import { bump, dye, Flesh, flowing, soft, type Ring } from './flesh';
import { paces, type Frame } from './skin';

type Triple = readonly [number, number, number];
const ring = (z: number, half: number, low: number, high: number, square = 2): Ring => ({
  ...{ z, half, low, high, square },
});

/** In `limb.y`, legs count from 1. The head is one part, and the spines of its frill are more. */
const HEAD = 9;
const FRILL = 20;
/** Where the neck bends, as height and distance forward. */
const NECK = 'vec2(1.24, 0.66)';

/**
 * Walks on two legs in front and a heavy one behind. `live` is its beat, how much of a stride it
 * makes, and its light. `more` is where its head is, from 1 up to -1 on the ground, how far the
 * frill is spread, and how far it has sunk to its knees.
 */
export const lumber: Frame = {
  head: `attribute vec3 live, move, more;\n${paces}`,
  normal: /* glsl */ `
    skinLight = live.z;
    if (limb.y > ${(FRILL - 0.5).toFixed(1)}) skinLight = live.z * more.y;
  `,
  position: /* glsl */ `
    float skinSunk = more.z * 0.58;
    // Its weight comes down on one leg after another, and the hind leg throws it forward.
    vec3 skinWeight = vec3(
      0.035 * sin(live.x + 0.9) * live.y + move.y,
      0.1 * live.y * sin(live.x + 0.6) - 0.05 * move.x,
      0.045 * live.y * cos(3.0 * live.x - 1.6));
    vec3 skinOver = skinCarry(transformed, 1.1, skinWeight);
    // Breath goes in and out of a chest as wide as a door.
    float skinBreath = 0.014 * sin(skinTime * (1.3 + 2.0 * live.y));
    if (limb.y > ${(HEAD - 0.5).toFixed(1)}) {
      if (limb.y > ${(FRILL - 0.5).toFixed(1)}) {
        // Folded, the spines lie back along the neck, one over the next.
        float skinShut = 1.0 - more.y;
        transformed.x *= 1.0 - 0.14 * skinShut * limb.x;
        transformed.z -= limb.x * skinShut * 0.62;
        transformed.y -= limb.x * skinShut * 0.12 * (position.y - 1.2);
        transformed.z += 0.02 * more.y * limb.x * sin(skinTime * 11.0 + limb.y);
      }
      float skinNod = more.x * (more.x > 0.0 ? 0.35 : 0.98);
      vec2 skinArm = transformed.yz - ${NECK};
      transformed.yz = ${NECK} + vec2(
        skinArm.x * cos(skinNod) + skinArm.y * sin(skinNod),
        skinArm.y * cos(skinNod) - skinArm.x * sin(skinNod));
      transformed.y -= skinSunk;
      // It carries its head level while the shoulders roll under it, and looks where it will go.
      transformed += skinOver * vec3(0.6, 1.0, 1.0) - vec3(0.0, 0.6 * (position.z - 0.66) * skinWeight.x, 0.0);
      transformed.x += move.x * 0.42 * max(0.0, transformed.z - 0.66);
      transformed.y += 0.03 * live.y * sin(3.0 * live.x);
    } else if (limb.y > 0.5) {
      // The front legs bend back at the knee, and the hind leg forward.
      vec2 skinWay = skinPace(live.x + limb.y * 2.0944, 0.52) * live.y;
      transformed += skinLeg(limb.x, skinWay, 0.62, 0.3, limb.y > 2.5 ? 0.24 : 0.16) + (1.0 - limb.x) * skinOver;
      // Folded under it, with the feet still where they were.
      transformed.y -= skinSunk * (1.0 - limb.x);
      transformed.x *= 1.0 + 0.3 * more.z * sin(limb.x * 3.14159);
    } else {
      transformed.y -= skinSunk;
      transformed += skinOver;
      transformed.xy += skinBreath * vec2(position.x, smoothstep(0.9, 1.7, position.y));
      transformed.x += move.x * 0.12 * position.z * position.z;
    }
  `,
};

const curve = (a: Triple, bend: Triple, b: Triple, steps: number): Triple[] =>
  Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps;
    const at = (k: 0 | 1 | 2) =>
      (1 - t) * (1 - t) * a[k] + 2 * t * (1 - t) * bend[k] + t * t * b[k];
    return [at(0), at(1), at(2)];
  });

/** A grazer the size of a small truck: 1.9 m at the shoulder and 3 m long, with a face like a shovel. */
export function bulwark(): BufferGeometry {
  const flesh = new Flesh().loft(
    flowing(
      [
        ring(0.98, 0.24, 0.98, 1.4),
        ring(0.84, 0.42, 0.86, 1.62),
        ring(0.5, 0.58, 0.76, 1.84, 2.3),
        ring(0.08, 0.63, 0.72, 1.88, 2.4),
        ring(-0.36, 0.58, 0.74, 1.74, 2.3),
        ring(-0.78, 0.45, 0.78, 1.52),
        ring(-1.08, 0.3, 0.84, 1.3),
        ring(-1.28, 0.14, 0.93, 1.13),
        ring(-1.38, 0.03, 0.99, 1.05),
      ],
      0.17,
    ),
    26,
    (x, y, z, around) => {
      // Old mud as high as it wades, dried in tide lines, and a dark saddle over the shoulders.
      const deep = y + 0.07 * Math.sin(z * 5 + x * 3);
      const line = 0.5 + 0.5 * Math.sin(deep * 34);
      const mud = soft(1.42 - deep, 0, 0.34) * (0.72 + 0.28 * line);
      const back = dye(0x7a6a52, 0x3a322e, soft(around, 0.3, 0.8));
      // Bars come down from the saddle, wider at the top and broken lower down.
      const bar = soft(Math.sin(z * 12.5 + 1.1 * Math.sin(y * 5)), 0.15, 0.6);
      const hide = dye(back, 0x33291f, 0.75 * bar * soft(around, -0.15, 0.35));
      return [dye(dye(hide, 0xa08a69, mud), 0xb59a78, soft(-around, 0.35, 0.65))];
    },
  );
  // The shovel: broad, flat in front, and carried low.
  flesh.loft(
    flowing(
      [
        ring(1.72, 0.1, 1, 1.04, 3),
        ring(1.68, 0.2, 0.98, 1.06, 3),
        ring(1.63, 0.3, 0.95, 1.14, 3),
        ring(1.46, 0.33, 0.93, 1.27, 2.8),
        ring(1.22, 0.28, 0.94, 1.38, 2.4),
        ring(0.98, 0.26, 0.98, 1.44),
        ring(0.74, 0.25, 1.0, 1.42),
        ring(0.62, 0.18, 1.06, 1.36),
      ],
      0.1,
    ),
    22,
    (x, _y, z, around) => {
      // Rubbed pale along the ridge of the nose, and dark at the edge that it digs with.
      const nose = soft(around, 0.2, 0.6) * soft(-Math.abs(x), -0.16, -0.05);
      const head = dye(dye(0x6a5d4c, 0x7f6c54, soft(z, 1.2, 1.5)), 0xb8a27c, 0.8 * nose);
      return [dye(dye(head, 0xae9574, soft(-around, 0.25, 0.6)), 0x3a312a, soft(z, 1.54, 1.63))];
    },
    [0, HEAD],
  );
  // Eyes at the corners of its head, under heavy lids. They are lit from inside when it is roused.
  for (const side of [-1, 1])
    flesh.gaze(
      ...([[side * 0.262, 1.27, 1.28], [side, 0.18, 0.45], 0.05, 0x5a4d3e, 0xd8a24a] as const),
      { glow: 0.8, limb: [0, HEAD] },
    );
  // A thick fold of skin behind the skull, that the spines of the frill grow out of.
  flesh.loft(
    flowing(
      [
        ring(1.06, 0.2, 1.02, 1.42),
        ring(1.0, 0.3, 0.95, 1.52),
        ring(0.9, 0.4, 0.89, 1.64),
        ring(0.76, 0.46, 0.85, 1.72),
        ring(0.58, 0.5, 0.86, 1.76),
        ring(0.4, 0.42, 0.95, 1.7),
      ],
      0.045,
    ),
    26,
    (_x, _y, z, around) => [
      // Folds run round it, and it reddens towards the roots of the spines.
      dye(
        dye(dye(0x7a6a52, 0x43382f, soft(around, 0.1, 0.8)), 0x7c3f2d, 0.7 * bump(z, 0.84, 0.1)),
        0x2f2620,
        0.55 * soft(Math.sin(z * 62), 0.3, 0.9),
      ),
    ],
    [0, HEAD],
  );
  // The frill: thirteen spines round the back of its head, with a web of light between them.
  for (let i = 0; i < 13; i++) {
    const t = i / 12 - 0.5;
    const turn = t * 3.5;
    const long = 0.62 + 0.34 * Math.cos(t * Math.PI);
    const at = (r: number, by: number, z: number): Triple => [
      Math.sin(turn + by) * r,
      1.2 + Math.cos(turn + by) * r * 0.92,
      z,
    ];
    flesh.fin({
      root: [at(0.34, 0.12, 0.9), at(0.34, -0.12, 0.82)],
      tip: [at(0.24 + long, 0.085, 0.8), at(0.2 + long, -0.085, 0.72)],
      ...{ thick: 0.05, steps: 5, tint: 0x8a3f2c, edge: 0xffb85c, glow: 1.5, beat: FRILL + i },
    });
  }
  // Plates down its back, each as large as a dinner tray.
  for (const [z, top, size] of [
    [0.62, 1.74, 0.2],
    [0.34, 1.86, 0.25],
    [0.02, 1.88, 0.27],
    [-0.3, 1.77, 0.24],
    [-0.6, 1.62, 0.2],
    [-0.86, 1.46, 0.15],
  ] as const)
    flesh.knob([0, top - 0.02, z], [size, 0.1, 0.2], 0x352d27, 0x7d6f58, 0, 12);
  for (let i = 0; i < 18; i++) {
    const side = i % 2 ? 1 : -1;
    const z = 0.6 - Math.floor(i / 2) * 0.17;
    const size = 0.05 + 0.025 * Math.sin(i * 3.7);
    const wide = 0.52 - 0.35 * Math.max(0, -z - 0.2);
    flesh.knob(
      [side * wide, 1.5 - 0.35 * Math.abs(z), z],
      [size, size, size],
      0x4a3f34,
      0x7d6f58,
      0,
      9,
      0.15,
    );
  }
  const skin = (t: number): readonly [number] => [
    t > 0.9 ? 0x2c2622 : t > 0.5 ? 0x77684f : 0x685b49,
  ];
  const thick = (root: number, foot: number) => (t: number) =>
    root * (1 - t) ** 1.3 + foot + 0.05 * Math.max(0, (t - 0.88) / 0.12);
  // Two pillars in front.
  for (const side of [-1, 1])
    flesh.tube(
      curve([side * 0.36, 1.02, 0.5], [side * 0.56, 0.62, 0.62], [side * 0.46, 0.03, 0.5], 9),
      thick(0.13, 0.085),
      ...[10, side > 0 ? 1 : 2],
      skin,
    );
  // And one behind, thicker than both, that does all of the pushing.
  flesh.tube(
    curve([0, 1.04, -0.72], [0, 0.66, -0.42], [0, 0.03, -0.86], 9),
    thick(0.2, 0.12),
    ...[12, 3],
    skin,
  );
  return flesh.build();
}
