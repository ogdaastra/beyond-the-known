import type { BufferGeometry } from 'three';
import type { Vec3 } from '../contracts';
import type { DepositModel } from './deposit-models';
import { Forge } from './forge';

const TAU = Math.PI * 2;
const PIECES = 4;

/** Leans everything over by an angle about Z, and turns it about the upright. */
const leaning = (over: number, round: number) => {
  const [co, so] = [Math.cos(over), Math.sin(over)];
  const [cr, sr] = [Math.cos(round), Math.sin(round)];
  return ([x, y, z]: Vec3): [number, number, number] => {
    const [lx, ly] = [x * co - y * so, x * so + y * co];
    return [lx * cr + z * sr, ly, z * cr - lx * sr];
  };
};

// ------------------------------------------------------------------------------------ Keel iron

/** Rings of it, from the outside in: how far out, how thick and how high. */
const rings = [
  { r: 1.72, t: 0.36, h: 0.96 },
  { r: 1.29, t: 0.27, h: 1.28 },
  { r: 0.94, t: 0.22, h: 1.5 },
  { r: 0.64, t: 0.2, h: 1.62 },
] as const;
const [OVER, ROUND] = [0.36, 0.6];
/** The middle of each quarter, in the order that they are cut: the side that stands up first. */
const quarters = [0, 0.75, 0.25, 0.5];
const quarterAt = (angle: number) =>
  quarters.indexOf((Math.floor((angle / TAU) * 4 + 0.5) % 4) / 4);

/** Iron that grew ring round ring, like the stump of a tree, and then went over on its side. */
function keelIron(gone: number): BufferGeometry {
  const f = new Forge(0.12);
  const place = leaning(OVER, ROUND);
  rings.forEach(({ r, t, h }, ring) => {
    const count = Math.round(r * 9) + 3;
    for (let i = 0; i < count; i++) {
      const angle = ((i + 0.5) / count) * TAU + ring * 0.21;
      const a = angle % TAU;
      const cut = quarterAt(a) < gone;
      const wave = 0.13 * Math.sin(a * 3 + ring) + 0.09 * (f.random() - 0.5);
      const [wide, tall] = [((TAU * r) / count) * 1.12, h + wave];
      const [cos, sin] = [Math.cos(a), Math.sin(a)];
      const drift = 0.05 * (f.random() - 0.5);
      if (cut) {
        // What is left is a clean step of bright metal, burnt along its edges.
        const stub = 0.2 + 0.07 * ring;
        f.panel(
          0x191a1d,
          [t * 0.98, stub, wide],
          { at: [cos * r, stub / 2 - 0.1, sin * r], turn: [0, -a, 0], tip: 0x3a2a22, grain: 0.05 },
          0.02,
        );
        f.box(0x93a3ab, [t * 0.72, 0.03, wide * 0.94], {
          at: [cos * r, stub - 0.1, sin * r],
          turn: [0, -a, 0],
          tip: 0xd5e0e4,
          grain: 0.1,
        });
        continue;
      }
      f.panel(
        ring % 2 ? 0x2b3139 : 0x23282f,
        [t, tall + 0.5, wide],
        {
          at: [cos * (r + drift), (tall - 0.5) / 2, sin * (r + drift)],
          turn: [0.05 * (f.random() - 0.5), -a, 0.12 + 0.07 * (f.random() - 0.5)],
          tip: ring % 2 ? 0x7d8890 : 0x66727b,
          grain: 0.13,
        },
        0.045,
      );
      // It rusts where one ring lies against the next.
      if (i % 2 === ring % 2)
        f.rock(0x8a4a26, 0.09 + 0.05 * f.random(), {
          at: [cos * (r - t * 0.62), tall * (0.35 + 0.5 * f.random()), sin * (r - t * 0.62)],
          scale: [0.7, 1.5, 1.1],
          turn: [a, i, 0],
          tip: 0xc9743a,
          grain: 0.16,
        });
      if (ring === 0 && i % 3 === 0)
        f.rock(0x3b3f43, 0.2 + 0.1 * f.random(), {
          at: [cos * (r + 0.27), 0.16 + 0.3 * f.random(), sin * (r + 0.27)],
          scale: [1, 0.8, 1.2],
          turn: [a, i * 2, a],
          tip: 0x6f6a62,
          grain: 0.12,
        });
    }
  });
  // The heart of it, that nobody gets out.
  f.tube(0x1f242b, 0.3, 0.46, gone >= PIECES ? 0.9 : 1.9, 9, {
    at: [0, gone >= PIECES ? 0.2 : 0.7, 0],
    tip: 0x9aa6ad,
    grain: 0.14,
  });
  const whole = new Forge(0.12).graft(f, place);
  // Whatever it broke out of lies round it.
  for (let i = 0; i < 9; i++) {
    const a = i * 0.7 + 1.9;
    whole.rock(0x4a4a4c, 0.2 + 0.18 * whole.random(), {
      at: [Math.cos(a) * 2.05, 0.02, Math.sin(a) * 2.05],
      scale: [1.3, 0.6, 1],
      turn: [a, i, 0],
      tip: 0x76736c,
      grain: 0.12,
    });
  }
  return whole.build(0.35);
}
/** The middle of what each cut takes off. */
const keelPieces: readonly Vec3[] = quarters.map((share) => {
  const a = share * TAU;
  return leaning(OVER, ROUND)([Math.cos(a) * 1.2, 0.78, Math.sin(a) * 1.2]);
});

// ----------------------------------------------------------------------------------- Night glass

interface Blade {
  readonly at: readonly [x: number, z: number];
  readonly tall: number;
  readonly half: number;
  readonly turn: readonly [number, number, number];
  /** Which cut takes it. */
  readonly piece: number;
}
const blades: readonly Blade[] = [
  { at: [0.1, 0.05], tall: 3.1, half: 0.52, turn: [0.1, 0.4, -0.16], piece: 3 },
  { at: [0.82, 0.32], tall: 2.3, half: 0.42, turn: [0.22, 1.3, -0.42], piece: 0 },
  { at: [-0.66, 0.5], tall: 2.05, half: 0.44, turn: [0.34, 2.2, 0.38], piece: 1 },
  { at: [-0.18, -0.86], tall: 2.45, half: 0.4, turn: [-0.36, 0.9, 0.12], piece: 2 },
  { at: [1.16, -0.42], tall: 1.3, half: 0.27, turn: [-0.2, 0.2, -0.62], piece: 0 },
  { at: [-1.14, -0.12], tall: 1.25, half: 0.28, turn: [0.02, 1.9, 0.66], piece: 1 },
  { at: [0.55, -1.12], tall: 1.05, half: 0.24, turn: [-0.56, 2.6, -0.2], piece: 2 },
  { at: [0.36, 0.98], tall: 1.15, half: 0.25, turn: [0.6, 0.7, -0.1], piece: 3 },
];

/** Black glass that came up through the floor in blades, and broke where it stood. */
function nightGlass(gone: number): BufferGeometry {
  const f = new Forge(0.05);
  for (const [i, { at, tall, half, turn, piece }] of blades.entries()) {
    const [x, z] = at;
    const lean: [number, number, number] = [...turn];
    const cut = piece < gone;
    if (cut) {
      f.tube(0x0a1218, half * 0.98, half * 1.06, 0.72, 6, {
        at: [x, 0, z],
        turn: lean,
        tip: 0x1b2c36,
        grain: 0.05,
      });
      // The face of the cut is as smooth as water, and light runs round its edge.
      const up = 0.375;
      const top: [number, number, number] = [x - Math.sin(lean[2]) * up, up, z + lean[0] * up];
      f.tube(0x86c3d6, half * 0.97, half * 0.99, 0.025, 6, { at: top, turn: lean, grain: 0.04 });
      f.tube(0x0d1a22, half * 0.82, half * 0.82, 0.03, 6, { at: top, turn: lean, grain: 0.02 });
      continue;
    }
    f.spar(0x070c11, 0x3f7488, half, tall, {
      at: [x, -0.3, z],
      turn: lean,
      scale: [1, 1, 0.62],
      grain: 0.2,
    });
    // A second blade grew against its back.
    f.spar(0x0c161d, 0x9fd4e2, half * 0.42, tall * 0.74, {
      at: [x + 0.62 * half * Math.cos(i * 2), -0.25, z + 0.62 * half * Math.sin(i * 2)],
      turn: [lean[0] * 1.15, lean[1] + 0.5, lean[2] * 1.15],
      scale: [1, 1, 0.7],
      grain: 0.16,
    });
  }
  // Splinters, and the pale floor that it pushed up.
  for (let i = 0; i < 12; i++) {
    const a = i * 2.39996;
    const r = 1.05 + 0.055 * i;
    f.gem(0x0b141b, 0.09 + 0.07 * f.random(), {
      at: [Math.cos(a) * r, 0.05, Math.sin(a) * r],
      turn: [i, a, 0.4],
      tip: 0x6fb2c6,
      grain: 0.2,
    });
    if (i % 3) continue;
    f.rock(0x5b5a58, 0.36 + 0.14 * f.random(), {
      at: [Math.cos(a + 0.5) * r * 1.05, -0.04, Math.sin(a + 0.5) * r * 1.05],
      scale: [1.35, 0.7, 1],
      turn: [a, i, 0],
      tip: 0x8a867c,
      grain: 0.12,
    });
  }
  return f.build(0.2);
}
const order = blades.map(({ piece }) => piece);
const glassPieces: readonly Vec3[] = Array.from({ length: PIECES }, (_, piece) => {
  const { at, tall, turn } = blades[order.indexOf(piece)] as Blade;
  const up = Math.min(1.15, tall * 0.42);
  return [at[0] - Math.sin(turn[2]) * up, up, at[1] + Math.sin(turn[0]) * up];
});

const looks = (draw: (gone: number) => BufferGeometry) =>
  Array.from({ length: PIECES + 1 }, (_, gone) => () => draw(gone));

/** What only the arm of a machine gets through. Each is a landmark until it has been cut. */
export const greatSeams: Readonly<Record<string, DepositModel>> = {
  keel_rings: {
    geometry: () => keelIron(0),
    looks: looks(keelIron),
    great: keelPieces,
    material: 'stone',
    chips: 0x5b666e,
    aim: 0.9,
  },
  night_blades: {
    geometry: () => nightGlass(0),
    looks: looks(nightGlass),
    great: glassPieces,
    material: 'crystal',
    chips: 0x2b4b59,
    aim: 1.1,
  },
};

/** One block of it, in the claw. About half a metre across, and one piece for every kind. */
export function blockOf(model: string): BufferGeometry {
  const f = new Forge(0.1);
  if (model === 'keel_rings')
    for (const [i, x] of [-0.17, 0, 0.17].entries())
      f.panel(
        i % 2 ? 0x2b3139 : 0x23282f,
        [0.15, 0.36 + 0.05 * i, 0.44 - 0.04 * i],
        { at: [x, 0.02 * i, 0], tip: 0xb9c7ce, grain: 0.12 },
        0.03,
      );
  else if (model === 'night_blades')
    for (const [i, x] of [-0.1, 0.08].entries())
      f.spar(0x070c11, 0x7fc0d4, 0.2 - 0.05 * i, 0.72 - 0.16 * i, {
        at: [x, -0.32, 0.06 * i],
        turn: [0, i, 0.12 - 0.3 * i],
        scale: [1, 1, 0.7],
        grain: 0.18,
      });
  else if (model === 'part') {
    f.panel(0x59666b, [0.42, 0.26, 0.34], { tip: 0xb8c2c1, grain: 0.1 }, 0.04);
    f.panel(0xc7803f, [0.44, 0.07, 0.2], { at: [0, 0.03, 0], grain: 0.1 }, 0.02);
  } else {
    f.rock(0xb9b9b9, 0.24, { scale: [1.15, 0.9, 1], tip: 0xffffff, grain: 0.2 }, 1);
    f.rock(0x8f8f8f, 0.15, { at: [0.17, -0.05, 0.08], tip: 0xe4e4e4, grain: 0.2 });
  }
  return f.build(0);
}
