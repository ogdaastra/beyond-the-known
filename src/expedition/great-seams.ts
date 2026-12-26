import type { BufferGeometry } from 'three';
import type { Vec3 } from '../contracts';
import { Carver, blend, dice, lumps, shade, smooth, TAU, TURN, type Paint } from './carve';
import type { DepositModel } from './deposit-models';
import { bare, block, shard } from './early-finds';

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
  const c = new Carver();
  const roll = dice(91);
  const rust: Paint = ({ rise, up }) =>
    blend(shade(0x6e3417), shade(0xd8844a), 0.35 + rise + 0.3 * up);
  const crust = bare(0x303336, 0x7c766c, 0x807868, 0.4);
  c.group({ turn: [0, ROUND, OVER] }, () => {
    rings.forEach(({ r, t, h }, ring) => {
      const count = Math.round(r * 9) + 3;
      const iron: Paint = ({ up, x, y, z, rise }) => {
        const patch = lumps(x * 5 + ring * 7, y * 3.2, z * 5) + 0.5 * lumps(x * 16, y * 9, z * 16);
        const wall = blend(
          shade(0x16191d, 0.2),
          shade(ring % 2 ? 0x49525b : 0x3d454d, 0.3),
          0.5 + patch + rise,
        );
        const worn = blend(wall, shade(0x9aa6ad, 0.42), 0.75 * smooth(up, 0.3, 1));
        return blend(worn, shade(0x7c4021), 0.65 * smooth(patch - 0.12 * y, 0.16, 0.42));
      };
      for (let i = 0; i < count; i++) {
        const angle = ((i + 0.5) / count) * TAU + ring * 0.21;
        const a = angle % TAU;
        const wave = 0.13 * Math.sin(a * 3 + ring) + roll(-0.045, 0.045);
        const [wide, tall] = [((TAU * r) / count) * 1.12, h + wave];
        const [cos, sin] = [Math.cos(a), Math.sin(a)];
        const out = r + roll(-0.025, 0.025);
        const [lean, tilt] = [0.12 + roll(-0.035, 0.035), roll(-0.025, 0.025)];
        const [s, high] = [roll(0.09, 0.14), roll(0.35, 0.85)];
        const [outer, low] = [roll(0.2, 0.3), roll(0.1, 0.4)];
        if (quarterAt(a) < gone) {
          // What is left is a clean step of bright metal, burnt along its edges.
          const stub = 0.2 + 0.07 * ring;
          const burnt: Paint = ({ up, x, z }) => {
            const middle = 1 - smooth(Math.max(Math.abs(x) / t, Math.abs(z) / wide), 0.34, 0.46);
            return blend(
              shade(0x1b1613, 0.2),
              shade(0xc9d5da, 0.62),
              smooth(up, 0.7, 0.95) * middle,
            );
          };
          block(c, burnt, [t * 0.98, stub, wide * 0.96], i + ring * 30, {
            at: [cos * r, -0.1, sin * r],
            turn: [0, -a, 0],
            skew: 0.01,
            chips: 0,
          });
          continue;
        }
        block(c, iron, [t, tall + 0.5, wide], i + ring * 30, {
          at: [cos * out + cos * 0.5 * lean, -0.5, sin * out + sin * 0.5 * lean],
          turn: [tilt, -a, lean],
          skew: 0.05,
          chips: 3,
          bevel: 0.09,
        });
        // It rusts where one ring lies against the next.
        if (i % 2 === ring % 2)
          c.rock(rust, {
            at: [cos * (r - t * 0.62), tall * high, sin * (r - t * 0.62)],
            size: [s * 0.7, s * 1.5, s * 1.1],
            turn: [0, -a, 0],
            seed: i,
            cuts: 0,
            lump: 0.24,
            rough: 0.1,
            detail: 1,
          });
        if (ring === 0 && i % 3 === 0)
          c.rock(crust, {
            at: [cos * (r + 0.27), low, sin * (r + 0.27)],
            size: [outer, outer * 0.8, outer * 1.2],
            turn: [0, i * 2, 0],
            seed: 40 + i,
            detail: 2,
          });
      }
    });
    // The heart of it, that nobody gets out.
    const last = gone >= PIECES;
    c.turned(
      ({ u, rise }) =>
        blend(shade(0x8b979e, 0.4), shade(0x1b2026, 0.2), smooth(u, 0.02, 0.4) - 0.4 * rise),
      [
        [last ? 0.66 : 1.66, 0.01],
        [last ? 0.64 : 1.63, 0.2],
        [last ? 0.55 : 1.5, 0.3],
        [0.2, 0.4],
        [-0.25, 0.47],
      ],
      26,
      { steps: 14, lobes: 9, depth: 0.05, uneven: 0.24 },
    );
  });
  // Whatever it broke out of lies round it.
  for (let i = 0; i < 9; i++) {
    const [a, s] = [i * 0.7 + 1.9, roll(0.2, 0.38)];
    c.rock(bare(0x3b3b3d, 0x7d7a72, 0x86806f), {
      at: [Math.cos(a) * 2.05, 0, Math.sin(a) * 2.05],
      size: [s * 1.25, s * 0.6, s],
      turn: [0, i, 0],
      seed: 60 + i,
      detail: 2,
    });
  }
  return c.build(0.3);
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
  const c = new Carver();
  const roll = dice(97);
  const glass =
    (edge: number): Paint =>
    ({ u, x, y, z }) => {
      const flow = 0.5 + 0.5 * Math.sin(y * 9 + 5 * lumps(x * 2, y * 0.8, z * 2));
      return blend(
        blend(shade(0x05090d, 0.8), shade(0x15262f, 0.9), 0.6 * flow),
        shade(edge, 1),
        0.8 * smooth(u, 0.35, 1),
      );
    };
  for (const [i, { at, tall, half, turn, piece }] of blades.entries()) {
    const [x, z] = at;
    const cut = piece < gone;
    // The face of the cut is as smooth as water, and light runs round its edge.
    const paint: Paint = cut
      ? ({ up, x: px, z: pz }) => {
          const rim = smooth(Math.hypot(px, pz / 0.62), half * 0.72, half * 0.9);
          const dark = blend(shade(0x070c11, 0.85), shade(0x14252e, 0.9), 0.5);
          return blend(dark, shade(0x9ad3e4, 0.95), smooth(up, 0.6, 0.95) * (0.12 + 0.88 * rim));
        }
      : glass(0x4d8ea4);
    c.crystal(paint, {
      at: [x, -0.3, z],
      turn: [turn[0], 0, turn[2]],
      half: half * 1.05,
      tall: cut ? 0.68 : tall,
      seed: i + 2,
      sides: 6,
      snapped: cut,
      flat: 0.62,
      point: 1.3,
      bevel: half * 0.035,
    });
    // More of them grew against its back.
    if (!cut)
      for (let k = 0; k < 3; k++)
        c.crystal(glass(0x9fd4e2), {
          at: [
            x + 0.72 * half * Math.cos(i * 2 + k * 2),
            -0.25,
            z + 0.72 * half * Math.sin(i * 2 + k * 2),
          ],
          turn: [turn[0] * (1.15 + 0.2 * k), 0, turn[2] * (1.15 + 0.2 * k)],
          half: half * (0.42 - 0.11 * k),
          tall: tall * (0.74 - 0.19 * k),
          seed: i * 9 + k,
          flat: 0.7,
          point: 1.25,
        });
  }
  // Splinters, and the pale floor that it pushed up.
  const floor = bare(0x4c4b49, 0x918d82, 0x9a9484);
  for (let i = 0; i < 26; i++) {
    const a = i * TURN;
    const r = 1.02 + 0.13 * Math.sqrt(i);
    const s = roll(0.07, 0.17);
    shard(c, glass(0x6fb2c6), [s, s * 0.6, s * 0.45], i, {
      at: [Math.cos(a) * r, 0.03, Math.sin(a) * r],
      turn: [roll(-0.5, 0.5), a, roll(-0.5, 0.5)],
    });
    if (i % 3) continue;
    const wide = roll(0.34, 0.5);
    c.rock(floor, {
      at: [Math.cos(a + 0.5) * r * 0.98, -0.06, Math.sin(a + 0.5) * r * 0.98],
      size: [wide * 1.3, wide * 0.6, wide],
      turn: [0, i, 0],
      seed: 20 + i,
      detail: 2,
    });
  }
  return c.build(0.16);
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
  const c = new Carver();
  if (model === 'keel_rings') {
    const iron: Paint = ({ up, rise, x, y, z }) =>
      blend(
        shade(0x1c2025, 0.24),
        shade(0xaab7be, 0.45),
        0.3 + rise + 0.4 * smooth(up, 0.2, 1) + lumps(x * 9, y * 9, z * 9),
      );
    for (const [i, x] of [-0.17, 0, 0.17].entries()) {
      const high = 0.36 + 0.05 * i;
      block(c, iron, [0.155, high, 0.44 - 0.04 * i], i, {
        at: [x, 0.02 * i - high / 2, 0],
        bevel: 0.1,
      });
    }
  } else if (model === 'night_blades')
    for (const [i, x] of [-0.1, 0.08].entries())
      c.crystal(({ u }) => blend(shade(0x070c11, 0.85), shade(0x7fc0d4, 1), smooth(u, 0.3, 1)), {
        at: [x, -0.32, 0.06 * i],
        turn: [0, 0, 0.12 - 0.3 * i],
        half: 0.2 - 0.05 * i,
        tall: 0.72 - 0.16 * i,
        seed: i,
        flat: 0.7,
        point: 1.25,
      });
  else if (model === 'part') {
    const plate: Paint = ({ up }) =>
      blend(shade(0x4c585d, 0.2), shade(0xb8c2c1, 0.3), 0.4 + 0.5 * up);
    block(c, plate, [0.42, 0.26, 0.34], 1, {
      at: [0, -0.13, 0],
      skew: 0.01,
      chips: 1,
      bevel: 0.12,
    });
    block(c, shade(0xc7803f, 0.2), [0.44, 0.07, 0.2], 2, {
      at: [0, -0.005, 0],
      skew: 0,
      chips: 0,
      bevel: 0.2,
    });
  } else {
    const rock: Paint = ({ up, rise }) =>
      blend(shade(0x8f8f8f), shade(0xffffff), 0.45 + 0.3 * up + rise);
    c.rock(rock, { size: [0.28, 0.22, 0.24], seed: 3 });
    c.rock(rock, { at: [0.17, -0.05, 0.08], size: 0.15, seed: 4 });
  }
  return c.build(0);
}
