/** What goes into other things: wire, plate, glass, cells and whatever was salvaged. */
import {
  black,
  brass,
  brushed,
  chrome,
  cloth,
  copper,
  dark,
  fibre,
  glass,
  gloss,
  gold,
  ivory,
  light,
  metal,
  navy,
  orange,
  paint,
  rubber,
  slate,
  steel,
  stone,
} from './finishes';
import type { Models } from './models';
import { HALF, TAU, type Pair, type Smith, type Triple } from './smith';

const { cos, sin, PI } = Math;

/** A plate with a hole near every corner and along its edges. */
const drilled = (wide: number, high: number, r: number) => {
  const holes: [number, number, number][] = [];
  for (const y of [-1, 1])
    for (let i = 0; i < 5; i++)
      holes.push([(i / 2 - 1) * (wide / 2 - 0.8), y * (high / 2 - 0.8), r]);
  return holes;
};
const square = (wide: number, high: number, r: number) =>
  [
    [-wide / 2, -high / 2, r],
    [wide / 2, -high / 2, r],
    [wide / 2, high / 2, r],
    [-wide / 2, high / 2, r],
  ] as const;
export const many = (sides: number, r: number, round = 0, from = 0) =>
  Array.from({ length: sides }, (_, i) => {
    const a = from + (i / sides) * TAU;
    return [cos(a) * r, sin(a) * r, round] as const;
  });

/** An uneven piece of split stone, lying flat. */
function shard(s: Smith, r: number, thick: number, colour: number, at: Triple, turn: Triple): void {
  const outline = Array.from({ length: 9 }, (_, i) => {
    const a = (i / 9) * TAU + s.chance(-0.2, 0.2);
    const far = r * s.chance(0.78, 1.12);
    return [cos(a) * far * 1.25, sin(a) * far, r * 0.08] as const;
  });
  s.group(at, turn, 1, () => {
    s.slab(stone(colour, 0.55), outline, thick, [0, 0, 0], [-HALF, 0, 0], thick * 0.3);
  });
}

/** Threads twisted round each other along a line. */
export function rope(
  s: Smith,
  colours: readonly number[],
  r: number,
  line: (t: number) => Triple,
  twists: number,
  steps = 110,
): void {
  for (const [i, colour] of colours.entries()) {
    const off = (i / colours.length) * TAU;
    const points = Array.from({ length: steps }, (_, k): Triple => {
      const t = k / (steps - 1);
      const [x, y, z] = line(t);
      const [x1, , z1] = line(t + 0.002);
      const a = off + t * twists * TAU;
      const long = Math.hypot(x1 - x, z1 - z) || 1;
      // Sideways on the level, and up.
      const [sx, sz] = [-(z1 - z) / long, (x1 - x) / long];
      return [x + sx * cos(a) * r * 0.62, y + sin(a) * r * 0.62, z + sz * cos(a) * r * 0.62];
    });
    s.hose(fibre(colour), r * 0.62, points, undefined, undefined, false, 1);
  }
}

export const components: Models = {
  itm_copper_wire: [
    0.24,
    (s) => {
      s.group([0, 4, 0], [-0.16, 0, 0], 1, () => {
        const card = [
          ...[
            [-3.4, -4],
            [3.4, -4],
            [3.4, -2.9],
            [2.7, -2.5],
            [2.7, 2.5],
            [3.4, 2.9],
            [3.4, 4],
          ],
          ...[
            [-3.4, 4],
            [-3.4, 2.9],
            [-2.7, 2.5],
            [-2.7, -2.5],
            [-3.4, -2.9],
          ],
        ].map(([x = 0, y = 0]) => [x, y, 0.35] as const);
        s.slab(ivory, card, 0.5, undefined, undefined, 0.1, [[0, 3.3, 0.42]]);
        s.box(orange, [3, 0.55, 0.08], [-0.6, -3.3, 0.27]);
        // Wound a little unevenly, as by a machine that is in a hurry.
        for (let i = 0; i < 15; i++) {
          const y = -2.25 + i * 0.32;
          const [w, d, t] = [2.98, 0.52, s.chance(-0.07, 0.07)];
          s.hose(
            copper,
            0.165,
            [
              [-w, y - t, 0],
              [-w + 0.25, y - t, d],
              [0, y, d + 0.05],
              [w - 0.25, y + t, d],
              [w, y + t, 0],
              [w - 0.25, y + t, -d],
              [0, y + 0.1, -d - 0.05],
              [-w + 0.25, y - t, -d],
            ],
            undefined,
            undefined,
            true,
            4,
          );
        }
        s.hose(copper, 0.165, [
          [2.6, 2.3, 0.5],
          [3.3, 2.6, 0.7],
          [4, 1.4, 1],
          [4.5, -0.8, 1.3],
          [4.1, -2.7, 1.7],
          [4.6, -3.7, 2.2],
        ]);
      });
    },
  ],
  itm_alloy_plate: [
    0.32,
    (s) => {
      const plate = (tint: number, at: Triple, turn: Triple) =>
        s.group(at, turn, 1, () => {
          s.slab(
            brushed(tint, 0.34),
            square(11, 7.4, 0.9),
            0.42,
            [0, 0, 0],
            [-HALF, 0, 0],
            0.09,
            drilled(11, 7.4, 0.3),
          );
          s.slab(
            paint(0x33505f),
            square(2.4, 0.8, 0.12),
            0.06,
            [2.6, 0.24, 1.4],
            [-HALF, 0, 0],
            0.01,
          );
        });
      plate(0x9aa7b0, [0, 0.3, 0], [0, 0, 0]);
      plate(0xaab7c2, [0.3, 0.78, -0.1], [0, 0.1, 0]);
      plate(0xc6d1d8, [-0.3, 2.7, -0.9], [0.5, -0.2, 0.02]);
    },
  ],
  itm_dense_plate: [
    0.3,
    (s) => {
      const eight = many(8, 5, 0.5, PI / 8);
      s.slab(metal(0x5d5876, 0.42), eight, 1.1, [0, 0.6, 0], [-HALF, 0, 0], 0.22);
      s.slab(metal(0x746e92, 0.34), eight, 1.1, [0.15, 1.75, 0], [-HALF, 0, 0.12], 0.22);
      s.group([0.1, 2.32, 0], [0, 0.12, 0], 1, () => {
        // Ribs that were pressed into it, and two eyes to lift it by.
        for (const turn of [0.4, 0.4 + HALF])
          s.box(metal(0x8a84aa, 0.3), [6.6, 0.4, 0.7], [0, 0.12, 0], [0, turn, 0], 0.12);
        s.rod(metal(0x8a84aa, 0.3), 1.5, 0.6, [0, 0.2, 0]);
        s.ring(orange, 1.12, 0.09, [0, 0.52, 0]);
        s.round(4, () => s.screw(steel, 0.34, [0, 0.08, 3.9], [-HALF, 0, 0]), 0.4 + HALF / 2);
        s.both(() => s.ring(steel, 0.8, 0.2, [3.4, 0.3, 0], [HALF, HALF, 0], PI));
      });
    },
  ],
  itm_power_cell: [
    0.27,
    (s) => {
      s.rod(dark, 2.6, 1.3, [0, 0.65, 0], undefined, 0.3);
      s.rod(steel, 2.35, 0.5, [0, 1.5, 0]);
      s.rod(light(0x4fc9ff, 1.1), 1.35, 4.3, [0, 3.9, 0], undefined, 0.5);
      s.coil(chrome, 1.5, 0.1, 3.7, 7, [0, 3.9, 0]);
      s.lathe(glass(0x9fe2ff), [
        [2.15, 1.7],
        [2.25, 1.9],
        [2.25, 5.9],
        [2.15, 6.1],
      ]);
      s.round(3, () => {
        s.box(ivory, [1.25, 4.8, 0.5], [0, 3.9, 2.2], undefined, 0.2);
        s.box(orange, [0.5, 1.8, 0.1], [0, 3.1, 2.46], undefined, 0.04);
      });
      s.rod(steel, 2.35, 0.5, [0, 6.3, 0]);
      s.rod(dark, [2.6, 2.3], 1, [0, 7, 0], undefined, 0.3);
      s.both(() => s.rod(gold, 0.42, 0.9, [1.05, 7.8, 0]));
      s.box(ivory, [1, 0.3, 1.1], [0, 7.55, 0]);
    },
  ],
  itm_horn_cord: [
    0.27,
    (s) => {
      const tints = [0xb0653a, 0xcf8355, 0xdb9a6c];
      rope(
        s,
        tints,
        0.62,
        (t) => {
          const a = t * TAU * 3.4;
          return [
            cos(a) * (3.7 - 0.25 * sin(a * 0.5)),
            0.7 + t * 3.4,
            sin(a) * (3.7 - 0.3 * cos(a * 0.7)),
          ];
        },
        46,
        260,
      );
      // Tied off with its own end, which hangs down the front.
      s.group([0, 2.4, 3.6], [0, 0, 0], 1, () => {
        for (let i = 0; i < 4; i++)
          s.ring(
            fibre(i % 2 ? 0xcf8355 : 0xa85c34),
            1.95,
            0.36,
            [i * 0.62 - 0.9, 0, 0],
            [0, 0, HALF + s.chance(-0.1, 0.1)],
          );
      });
      rope(
        s,
        tints,
        0.5,
        (t) => [1.2 + t * 3.6, 0.9 - t * 0.4 + sin(t * 3) * 0.5, 5 + sin(t * 2.4) * 0.9],
        7,
        50,
      );
      s.ball(fibre(0xe0a87c), [0.55, 0.45, 0.45], [4.9, 0.5, 5.6]);
    },
  ],
  itm_fused_glass: [
    0.3,
    (s) => {
      s.group([0, 4.6, 0], [-0.2, 0.12, 0], 1, () => {
        s.slab(glass(0xa6e4e4), square(8, 7.6, 0.8), 0.9, undefined, undefined, 0.22);
        s.slab(glass(0xc4f2ee), square(6.6, 6.2, 0.6), 0.5, undefined, undefined, 0.2);
        for (const x of [-1, 1])
          for (const y of [-1, 1]) {
            s.box(rubber(0x2f4a55), [1.7, 0.7, 1.3], [x * 3.45, y * 3.75, 0], undefined, 0.2);
            s.box(rubber(0x2f4a55), [0.7, 1.7, 1.3], [x * 3.95, y * 3.25, 0], undefined, 0.2);
          }
        s.box(ivory, [1.7, 1, 0.06], [2, -2.2, 0.48]);
        s.box(orange, [1.7, 0.24, 0.08], [2, -1.85, 0.48]);
      });
      s.part('stand', () => s.box(dark, [9, 0.8, 3.2], [0, 0.4, 0.4], undefined, 0.3));
    },
  ],
  itm_seal_paste: [
    0.22,
    (s) => {
      s.lathe(glass(0xd8c79a), [
        [0, 0],
        [2.7, 0],
        [3.1, 0.4],
        [3.2, 3.6],
        [2.8, 4.1],
        [2.8, 4.9],
        [2.6, 4.9],
      ]);
      s.lathe(gloss(0xe9b44c), [
        [0, 0.3],
        [2.75, 0.35],
        [2.95, 0.6],
        [2.95, 3.4],
        [2.55, 3.95],
        [1.6, 4.15],
        [0.9, 4.7],
        [0.25, 5.15],
        [0, 5.2],
      ]);
      s.coil(gloss(0xf2c667), [2.1, 0.3], 0.34, 0.75, 2.4, [0, 4.45, 0]);
      s.ring(steel, 2.95, 0.16, [0, 4.35, 0]);
      s.box(ivory, [3, 1.7, 0.12], [0, 2, 3.15]);
      s.box(orange, [3, 0.35, 0.16], [0, 2.6, 3.15]);
      // Its lid leans on it, and the spatula is still in there.
      s.group([4, 2.15, 1.4], [0, 0.5, 1.12], 1, () => {
        s.rod(orange, 3, 0.9, undefined, undefined, 0.22);
        s.round(24, () => s.box(orange, [0.24, 0.8, 0.2], [0, 0, 3], undefined, 0.07));
        s.rod(rubber(0x39505c), 2.3, 0.1, [0, -0.45, 0]);
      });
      s.box(steel, [0.9, 5.4, 0.16], [-1.2, 6.3, -0.4], [-0.1, 0.4, 0.34], 0.06);
      s.box(rubber(0x2f4a55), [1.05, 2.3, 0.42], [-2.1, 8.7, -0.65], [-0.1, 0.4, 0.34], 0.18);
    },
  ],
  itm_spar_lens: [
    0.25,
    (s) => {
      s.group([0, 5.3, 0], [HALF - 0.12, 0, 0], 1, () => {
        const bulge: Pair[] = Array.from({ length: 15 }, (_, i) => {
          const t = (i / 14) * PI;
          return [sin(t) * 3.35, -cos(t) * 1.05];
        });
        s.lathe(glass(0xe4f8ff, 0.03), bulge, undefined, undefined, 48);
        s.lathe(
          brass,
          [
            [3.3, -0.7],
            [3.7, -0.85],
            [4, -0.6],
            [4, 0.6],
            [3.7, 0.85],
            [3.3, 0.7],
            [3.3, -0.7],
          ],
          undefined,
          undefined,
          60,
        );
        s.round(48, () => s.box(brass, [0.16, 0.8, 0.14], [0, 0, 4], undefined, 0.04));
        s.round(3, () => s.box(dark, [0.7, 0.3, 0.8], [0, 0.85, 3.4], undefined, 0.1));
      });
      s.part('stand', () => {
        s.rod(steel, 0.34, 1.4, [0, 1.2, 0]);
        s.rod(navy, [2.6, 2.1], 0.7, [0, 0.4, 0], undefined, 0.2);
        s.ring(orange, 2.2, 0.09, [0, 0.72, 0]);
        s.screw(brass, 0.4, [0, 1.35, 0.5]);
      });
    },
  ],
  itm_signal_board: [
    0.3,
    (s) => {
      s.group([0, 3.9, 0], [-0.62, 0, 0], 1, () => {
        s.slab(
          paint(0x2f8a62, 0.3),
          square(11, 8, 0.6),
          0.32,
          undefined,
          undefined,
          0.05,
          drilled(11, 8, 0.24).filter((_, i) => i % 5 === 0 || i % 5 === 4),
        );
        s.box(black, [2.7, 2.7, 0.5], [-0.8, 0.5, 0.36], undefined, 0.1);
        s.box(metal(0x9fb0b6, 0.5), [1.6, 1.6, 0.06], [-0.8, 0.5, 0.62]);
        for (let i = 0; i < 8; i++)
          for (const side of [-1, 1]) {
            s.box(chrome, [0.55, 0.13, 0.12], [-0.8 + side * 1.55, -0.62 + i * 0.32, 0.22]);
            s.box(chrome, [0.13, 0.55, 0.12], [-1.92 + i * 0.32, 0.5 + side * 1.55, 0.22]);
          }
        // Tracks, each to its own place on the edge.
        for (let i = 0; i < 6; i++) {
          const y = -0.45 + i * 0.36;
          s.hose(
            gold,
            0.045,
            [
              [0.9, y, 0.17],
              [1.5 + i * 0.14, y, 0.17],
              [2.2 + i * 0.14, y + 0.8, 0.17],
              [2.2 + i * 0.14, 3.1, 0.17],
            ],
            undefined,
            undefined,
            false,
            2,
          );
          s.hose(
            gold,
            0.045,
            [
              [-2.6, y, 0.17],
              [-3.3 - i * 0.12, y, 0.17],
              [-3.6 - i * 0.12, y - 0.5, 0.17],
              [-3.6 - i * 0.12, -2.8, 0.17],
            ],
            undefined,
            undefined,
            false,
            2,
          );
        }
        for (const [x, y, h, tint] of [
          [3.7, 1.6, 1.2, 0x2b5f86],
          [3.7, 0, 1.2, 0x2b5f86],
          [-3.8, 2.2, 0.8, 0xc9813c],
        ] as const) {
          s.rod(paint(tint, 0.3), 0.62, h, [x, y, 0.2 + h / 2], [HALF, 0, 0]);
          s.rod(chrome, 0.5, 0.05, [x, y, 0.22 + h], [HALF, 0, 0]);
        }
        for (let i = 0; i < 5; i++)
          s.box(
            paint(i % 2 ? 0xb9925a : 0x222c33),
            [0.62, 0.32, 0.26],
            [-0.2 + i * 0.95, -2, 0.28],
            undefined,
            0.05,
          );
        s.rod(light(0x8dffca, 1.2), 0.24, 0.3, [4.6, -1.6, 0.3], [HALF, 0, 0]);
        s.rod(light(0xffc46b, 1.1), 0.24, 0.3, [3.8, -1.6, 0.3], [HALF, 0, 0]);
        for (let i = 0; i < 13; i++)
          s.box(gold, [0.46, 1, 0.4], [-3.9 + i * 0.65, -3.75, 0], undefined, 0.04);
        s.box(ivory, [2.6, 1.1, 0.9], [-0.4, 3.1, 0.55], undefined, 0.14);
      });
      s.both(() => s.rod(steel, 0.2, 5, [4.4, 2.5, -2.3], [0.1, 0, 0]));
      s.box(dark, [10.4, 0.5, 1.2], [0, 0.25, 1.9]);
      s.box(dark, [10.4, 0.5, 1.2], [0, 0.25, -2.5]);
    },
  ],
  itm_fired_tile: [
    0.25,
    (s) => {
      const tile = (tint: number, at: Triple, turn: Triple) =>
        s.group(at, turn, 1, () => {
          s.box(stone(tint, 0.6), [7, 1, 7], undefined, undefined, 0.24);
          s.box(gloss(0xf2cbb0), [6.1, 0.12, 6.1], [0, 0.5, 0], undefined, 0.05);
          for (let i = 0; i < 5; i++)
            s.box(stone(0xb97b57), [0.5, 0.3, 6.4], [-2.6 + i * 1.3, -0.55, 0], undefined, 0.1);
        });
      tile(0xd99470, [0, 0.8, 0], [0, 0.06, 0]);
      tile(0xe3a27f, [0.3, 2.15, 0.1], [0, -0.14, 0]);
      tile(0xe9b190, [-0.1, 3.5, -0.1], [0, 0.2, 0]);
      tile(0xefbd9d, [0.9, 5.3, 1.2], [0.5, 0.3, 0.1]);
    },
  ],
  itm_heat_tile: [
    0.26,
    (s) => {
      const six = many(6, 4.4, 0.35, PI / 6);
      s.group([0, 4.5, 0], [-0.24, 0.42, 0], 1, () => {
        // Charred on the far side, spun stone in the middle, and clean where nothing got through.
        s.slab(stone(0x2b2521, 0.95), six, 0.6, [0, 0, -0.95], undefined, 0.14);
        for (let i = 0; i < 3; i++)
          s.slab(
            fibre(i % 2 ? 0x9b8a72 : 0xb8a78c),
            many(6, 4.22, 0.3, PI / 6),
            0.36,
            [0, 0, -0.5 + i * 0.36],
            undefined,
            0.12,
          );
        s.slab(paint(0xe9dfca, 0.35), six, 0.6, [0, 0, 0.62], undefined, 0.16);
        s.slab(paint(0xcfc3a9, 0.4), many(6, 2.9, 0.3, PI / 6), 0.2, [0, 0, 0.92], undefined, 0.08);
        s.round(1, () => s.rod(steel, 0.75, 0.3, [0, 0, 1.02], [HALF, 0, 0]));
        for (const [x, y] of many(6, 3.6, 0, 0)) s.rod(slate, 0.2, 0.2, [x, y, 0.92], [HALF, 0, 0]);
        for (let i = 0; i < 7; i++)
          s.ball(
            stone(0x171312, 1),
            [s.chance(0.4, 0.9), s.chance(0.3, 0.8), 0.12],
            [s.chance(-2.5, 2.5), s.chance(-2.5, 2.5), -1.25],
          );
      });
      s.part('stand', () => s.box(dark, [5.4, 0.9, 3], [0, 0.45, 0], [0, 0.42, 0], 0.28));
    },
  ],
  itm_rock_wool: [
    0.3,
    (s) => {
      // A mat, rolled up, with its end left loose.
      const turns = 3.3;
      const roll = (u: number): Pair => {
        const t = u * 1.16;
        if (t > 1) return [-4.3 + (t - 1) * 27, 0.55 + 0.2 * sin((t - 1) * 30)];
        const a = -HALF + (t - 1) * turns * TAU;
        const r = 0.7 + t * 3.45;
        return [-4.3 + cos(a) * r, 4.7 + sin(a) * r];
      };
      s.sheet(
        fibre(0xb4babd),
        (u, v) => {
          const [x, y] = roll(u);
          return [-x - 4.3, y + 0.12 * sin(u * 90 + v * 17), (v - 0.5) * 9 + 0.12 * sin(u * 70)];
        },
        150,
        10,
        0.95,
      );
      for (const z of [-2.5, 2.5]) {
        s.ring(cloth(0xf06a2c), 4.55, 0.2, [0, 4.5, z], [HALF, 0, 0]);
        s.box(steel, [0.3, 1.2, 0.9], [4.6, 5, z]);
      }
    },
  ],
  itm_solder: [
    0.23,
    (s) => {
      s.group([0, 3.6, 0], [HALF, 0, 0], 1, () => {
        s.rod(navy, 1.1, 5.4);
        for (let i = 0; i < 9; i++) {
          const r = 2.7 - 0.05 * (i % 2);
          s.ring(metal(0xe3e8ea, 0.2), r, 0.28, [0, -1.95 + i * 0.49, 0]);
        }
        s.rod(metal(0xcfd6d9, 0.25), 2.6, 4.3);
        for (const side of [-1, 1]) {
          s.slab(
            orange,
            many(28, 3.6),
            0.5,
            [0, side * 2.5, 0],
            [HALF, 0, 0],
            0.12,
            many(5, 2.1).map(([x, y]) => [x, y, 0.55] as const),
          );
          s.rod(ivory, 1.3, 0.12, [0, side * 2.8, 0]);
        }
      });
      s.hose(metal(0xeef2f3, 0.16), 0.24, [
        [2.4, 4.9, 0.6],
        [3, 3.6, 1.4],
        [3.8, 1.2, 2],
        [5, 0.3, 2.6],
        [6.3, 0.3, 1.8],
        [6.8, 0.9, 0.6],
      ]);
      s.box(dark, [3.4, 0.5, 5.6], [0, 0.25, 0], undefined, 0.2);
    },
  ],
  itm_storm_coil: [
    0.27,
    (s) => {
      s.group([0, 4.5, 0], [HALF - 0.25, 0, 0], 1, () => {
        s.ring(gloss(0x4f9f98), 3, 1.05);
        s.ring(light(0x7ffbe8, 0.9), 3, 0.36, [0, 0.82, 0]);
        s.round(34, () => s.ring(copper, 1.24, 0.17, [0, 0, 3], [0, 0, HALF]));
        s.rod(dark, 1.1, 1.7);
        s.rod(brass, 0.6, 2.1);
        s.round(3, () => s.box(slate, [0.45, 0.5, 1.6], [0, 0, 1.4]));
      });
      s.hose(copper, 0.2, [
        [-1.4, 1.2, 0.8],
        [-2.6, 1.1, 1.6],
        [-3.6, 0.9, 1.4],
      ]);
      s.hose(copper, 0.2, [
        [1.4, 1.2, 0.8],
        [2.6, 1.1, 1.6],
        [3.6, 0.9, 1.4],
      ]);
      s.part('stand', () => {
        s.box(ivory, [8.6, 1, 4], [0, 0.5, 0.2], undefined, 0.35);
        s.both(() => s.rod(brass, 0.55, 0.7, [3.6, 1.1, 1.3]));
        s.box(orange, [3, 0.3, 0.1], [0, 0.5, 2.2]);
      });
    },
  ],
  itm_timing_ring: [
    0.26,
    (s) => {
      s.group([0, 5, 0], [HALF - 0.1, 0, 0], 1, () => {
        const rings = [0x6f5aa8, 0xc9b8f0, 0x8f78c8, 0xe6dcfa, 0x9d86d6, 0xd2c4f2];
        for (const [i, tint] of rings.entries()) {
          const r = 2 + i * 0.32;
          s.lathe(
            gloss(tint),
            [
              [r, -0.45],
              [r + 0.33, -0.45],
              [r + 0.33, 0.45],
              [r, 0.45],
              [r, -0.45],
            ],
            undefined,
            undefined,
            60,
          );
        }
        s.ring(gold, 3.98, 0.17);
        s.ring(gold, 1.96, 0.14);
        s.round(12, (_a, i) =>
          s.box(i % 3 ? gold : orange, [0.14, 0.14, i % 3 ? 0.4 : 0.75], [0, 0.48, 3.5]),
        );
      });
      s.both(() => {
        s.group([4.6, 1, 0], [0, 0.3, 0.06], 1, () => {
          s.lathe(
            glass(0xcdb4ff, 0.05),
            [
              [0, 0],
              [1, 0],
              [0.92, 4.4],
              [0, 6.3],
            ],
            undefined,
            undefined,
            6,
          );
          s.lathe(
            gloss(0xa98be0),
            [
              [0, 0.2],
              [0.5, 0.2],
              [0.4, 3.6],
              [0, 5],
            ],
            undefined,
            undefined,
            6,
          );
        });
        s.rod(brass, 1.35, 0.9, [4.6, 1, 0]);
      });
      s.part('stand', () => {
        s.box(navy, [12, 1, 3.6], [0, 0.5, 0], undefined, 0.35);
        s.box(light(0xc9b3ff, 1), [2.2, 0.24, 0.1], [0, 0.55, 1.82]);
      });
    },
  ],
  itm_clear_membrane: [
    0.27,
    (s) => {
      s.group([0, 4.6, 0], [HALF - 0.3, 0, 0], 1, () => {
        s.ring(paint(0xc9a87c, 0.5), 4.2, 0.36);
        s.ring(paint(0xb58f60, 0.5), 4.25, 0.3, [0, -0.5, 0]);
        s.lathe(
          glass(0xd9fbff, 0.03),
          Array.from({ length: 9 }, (_, i): Pair => [
            4.1 * (i / 8),
            0.06 + 0.5 * (1 - (i / 8) ** 2),
          ]),
        );
        // The paper that it was grown on, peeled back to the middle.
        s.sheet(
          fibre(0xb9c79a),
          (u, v) => {
            const a = PI * 1.02 + u * PI * 0.96;
            const r = 4 * v;
            const lift = Math.max(0, -sin(a) * r - 1.4);
            return [cos(a) * r, -0.35 - lift * 0.08, sin(a) * r];
          },
          22,
          8,
          0.14,
        );
        s.box(brass, [1.3, 0.8, 0.9], [0, -0.2, -4.8]);
        s.screw(brass, 0.42, [0, -0.2, -5.6], [0, PI, 0]);
      });
      s.part('stand', () => s.box(dark, [5, 0.7, 2.8], [0, 0.35, 0.2], undefined, 0.25));
    },
  ],
  itm_iron_slate: [
    0.3,
    (s) => {
      for (let i = 0; i < 5; i++)
        shard(
          s,
          4.2 - i * 0.32,
          0.72,
          [0x4a5a6e, 0x66788f, 0x55667c, 0x7488a0, 0x5d6f86][i] ?? 0,
          [s.chance(-0.4, 0.4), 0.42 + i * 0.78, s.chance(-0.4, 0.4)],
          [s.chance(-0.03, 0.03), i * 0.5, s.chance(-0.03, 0.03)],
        );
      shard(s, 2.9, 0.6, 0x7d92ab, [3.4, 2.5, 3.4], [0.75, 0.5, -0.35]);
      // Threads of metal that show where it split.
      for (let i = 0; i < 5; i++)
        s.ball(
          metal(0xb9c8d6, 0.25),
          [s.chance(0.5, 1.1), 0.07, 0.12],
          [s.chance(-2, 2), 3.9, s.chance(-1.8, 1.8)],
          [0, s.chance(0, 3), 0],
        );
    },
  ],
  itm_drive_motor: [
    0.28,
    (s) => {
      s.group([0, 3.6, 0], [0, 0.5, HALF], 1, () => {
        s.rod(brushed(0xb7c2c8), 2.7, 5, undefined, undefined, 0.35);
        s.round(20, () => s.box(brushed(0x9aa7ae), [0.24, 4, 0.7], [0, 0, 2.85], undefined, 0.08));
        for (const y of [-2.7, 2.7]) s.rod(navy, 2.95, 0.9, [0, y, 0], undefined, 0.24);
        s.ring(orange, 2.98, 0.12, [0, 2.3, 0]);
        // Through the end, the windings.
        s.rod(dark, 2.2, 0.3, [0, -3.15, 0]);
        s.round(9, () => {
          s.ring(copper, 0.34, 0.16, [0, -3.35, 1.5], [0, 0, 0]);
          s.ring(copper, 0.34, 0.16, [0, -3.55, 1.5], [0, 0, 0]);
        });
        s.rod(chrome, 0.55, 3, [0, -4.1, 0]);
        s.box(chrome, [0.3, 1.2, 0.3], [0, -4.9, 0.45]);
        s.rod(steel, 1.5, 0.7, [0, 3.4, 0]);
        s.round(4, () => s.screw(steel, 0.32, [0, 3.15, 2.2], [-HALF, 0, 0]), 0.4);
        s.box(dark, [1.7, 1.5, 1], [0, 1, -3.3], undefined, 0.2);
      });
      s.both(() => s.box(slate, [1.1, 1.4, 4.6], [1.9, 0.6, 0], [0, 0.5, 0], 0.3));
      s.box(slate, [6.6, 0.5, 4.2], [0, 0.25, 0], [0, 0.5, 0], 0.2);
    },
  ],
  itm_hull_panel: [
    0.34,
    (s) => {
      const bend = (u: number, v: number): Triple => {
        const a = (u - 0.5) * 1.25;
        return [sin(a) * 9, cos(a) * 9 - 6.6, (v - 0.5) * 8.2];
      };
      s.group([0, 0.2, 0], [0.2, 0, 0], 1, () => {
        s.sheet(paint(0xe7dec3, 0.4), bend, 26, 8, 0.5);
        const at = (u: number, v: number, up: number): [Triple, Triple] => {
          const a = (u - 0.5) * 1.25;
          return [
            [sin(a) * (9 + up), cos(a) * (9 + up) - 6.6, (v - 0.5) * 8.2],
            [0, 0, -a],
          ];
        };
        // A stripe, two seams, and the edge that came down in fire.
        for (const [v, tint, w] of [
          [0.7, 0xf06a2c, 0.7],
          [0.8, 0x27445a, 0.3],
        ] as const)
          for (let i = 0; i < 24; i++) {
            const [p, r] = at((i + 0.5) / 24, v, 0.27);
            s.box(paint(tint), [0.49, 0.04, w], p, r, 0.01);
          }
        for (let i = 0; i < 30; i++) {
          const u = s.chance(0.02, 0.3) * s.chance(0.3, 1);
          const [p, r] = at(u, s.chance(0.04, 0.96), 0.25);
          s.ball(
            stone(i % 3 ? 0x3a322c : 0x6b5a4a, 1),
            [s.chance(0.3, 1.1), 0.05, s.chance(0.3, 1)],
            p,
            r,
          );
        }
        for (const v of [0.07, 0.93])
          for (let i = 0; i < 7; i++) {
            const [p, r] = at(0.06 + i * 0.147, v, 0.27);
            s.rod(steel, 0.24, 0.16, p, r);
          }
        for (const v of [0.2, 0.5, 0.8])
          for (let i = 0; i < 12; i++) {
            const [p, r] = at((i + 0.5) / 12, v, -0.6);
            s.box(steel, [0.98, 0.8, 0.34], p, r, 0.06);
          }
      });
    },
  ],
  itm_wheel_hub: [
    0.34,
    (s) => {
      s.group([0, 5.2, 0], [HALF - 0.16, 0, 0], 1, () => {
        for (const y of [-1.7, 1.7]) s.ring(steel, 4.6, 0.26, [0, y, 0]);
        // Woven of flat wire, so that it gives on stones.
        for (let i = 0; i < 40; i++)
          for (const way of [-1, 1]) {
            const a = (i / 40) * TAU;
            const points = Array.from({ length: 6 }, (_, k): Triple => {
              const t = k / 5;
              const b = a + way * (t - 0.5) * 0.62;
              const r = 4.65 + 0.42 * sin(t * PI) + way * 0.05;
              return [cos(b) * r, (t - 0.5) * 3.4, sin(b) * r];
            });
            s.hose(metal(0x98a5ac, 0.35), 0.09, points, undefined, undefined, false, 2);
          }
        s.rod(navy, 1.6, 3.2);
        s.rod(brushed(0xc3ced4), 1.15, 4);
        s.rod(orange, 0.6, 4.4);
        s.round(5, () => {
          s.box(brushed(0xaab7c4), [0.9, 0.5, 3.4], [0, 1.1, 2.9], [0.16, 0, 0], 0.14);
          s.box(brushed(0x8b98a4), [0.9, 0.5, 3.4], [0, -1.1, 2.9], [-0.16, 0, 0], 0.14);
          s.screw(chrome, 0.3, [0, 1.62, 1.15], [-HALF, 0, 0]);
        });
      });
      s.both(() => s.box(dark, [0.8, 1.1, 4.4], [2.3, 0.5, 0], [0, 0, 0.35], 0.3));
    },
  ],
  itm_servo_joint: [
    0.3,
    (s) => {
      s.group([0, 3, 0], [HALF, 0, 0], 1, () => {
        s.rod(brushed(0xd9a548), 2.3, 1.7, undefined, undefined, 0.2);
        s.round(28, () => s.box(brushed(0xc08d36), [0.3, 1.4, 0.55], [0, 0, 2.4], undefined, 0.08));
        for (const y of [-1.3, 1.3]) s.rod(navy, 2.05, 0.8, [0, y, 0], undefined, 0.2);
        s.rod(steel, 1.1, 4.1);
        s.round(6, () => s.screw(steel, 0.24, [0, 1.72, 1.55], [-HALF, 0, 0]));
        s.rod(orange, 0.5, 4.5);
      });
      // One arm of it goes up, and one lies down.
      s.group([0, 3, 0], [0, 0, 0.42], 1, () => {
        for (const z of [-1.95, 1.95]) s.box(ivory, [2, 6.2, 0.55], [0, 3, z], undefined, 0.24);
        s.box(ivory, [2.3, 1.5, 4.5], [0, 6.3, 0], undefined, 0.4);
        s.rod(steel, 0.85, 1.3, [0, 7.5, 0]);
        s.ring(orange, 0.95, 0.12, [0, 7.2, 0]);
        s.hose(dark, 0.22, [
          [0.9, 6.4, 1.6],
          [1.9, 5, 2.4],
          [2.1, 3.1, 2.2],
          [1.6, 1.4, 1.6],
        ]);
      });
      s.group([0, 3, 0], [0, 0, -1.35], 1, () => {
        s.box(slate, [1.9, 5, 1.2], [0, 3.6, 0], undefined, 0.3);
        s.box(slate, [2.5, 1.5, 3], [0, 6.4, 0], undefined, 0.4);
        s.round(1, () => s.rod(steel, 0.8, 1.2, [0, 7.5, 0]));
      });
      s.box(dark, [5.4, 0.8, 4.4], [-0.6, 0.4, 0], undefined, 0.3);
    },
  ],
  itm_wiring_loom: [
    0.32,
    (s) => {
      const tints = [0xf0a14a, 0x2b6f9c, 0xe7dec3, 0xc2402c, 0xf0a14a, 0x3c8a66, 0x222c33];
      const line = (t: number): Triple => [
        -5.4 + t * 10.8,
        1.7 + 1.1 * sin(t * PI),
        1.7 * sin(t * TAU * 0.9),
      ];
      for (const [i, tint] of tints.entries()) {
        const a = (i / 6) * TAU;
        const r = i === 6 ? 0 : 0.62;
        s.hose(
          gloss(tint),
          0.31,
          Array.from({ length: 16 }, (_, k): Triple => {
            const t = k / 15;
            const [x, y, z] = line(t);
            // It comes apart towards its cut end.
            const loose = 1 + 2.4 * Math.max(0, t - 0.72) ** 1.2 * 3;
            const b = a + t * 2.6;
            return [
              x + (t > 0.95 ? s.chance(-0.4, 0.5) : 0),
              Math.max(0.35, y + sin(b) * r * loose),
              z + cos(b) * r * loose,
            ];
          }),
          undefined,
          undefined,
          false,
          3,
        );
      }
      for (const t of [0.22, 0.44, 0.64]) {
        const [x, y, z] = line(t);
        const [x1, y1, z1] = line(t + 0.01);
        const turn = Math.atan2(-(z1 - z), x1 - x);
        s.group([x, y, z], [0, turn, Math.atan2(y1 - y, x1 - x)], 1, () => {
          s.ring(dark, 1.02, 0.2, [0, 0, 0], [0, 0, HALF]);
          s.box(dark, [0.75, 0.75, 0.75], [0, -1.05, 0], undefined, 0.12);
        });
      }
      s.group(line(0), [0, 0.55, 0.3], 1, () => {
        s.box(ivory, [2, 2.1, 2.6], [-0.5, 0, 0], undefined, 0.24);
        s.box(orange, [0.5, 2.24, 2.74], [0.1, 0, 0], undefined, 0.16);
        for (const y of [-0.5, 0.5])
          for (const z of [-0.7, 0, 0.7]) s.rod(gold, 0.17, 0.8, [-1.7, y, z], [0, 0, HALF]);
      });
    },
  ],
};
