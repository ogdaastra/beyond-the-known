/** What is used up: air, water, food, and whatever mends or warms somebody. */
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
  type Finish,
} from './finishes';
import { many, rope } from './components';
import type { Models } from './models';
import { HALF, TAU, type Pair, type Smith, type Triple } from './smith';
import { squeezebox } from './squeezebox';

const { abs, cos, max, sin, PI } = Math;

/** A soft bag, sealed round its edge. It stands up and leans back a little. */
function pouch(s: Smith, skin: Finish, wide: number, high: number, deep: number): void {
  const side = (front: number) =>
    s.sheet(
      skin,
      (u, v) => {
        const [x, y] = [u * 2 - 1, v * 2 - 1];
        const full = max(0, (1 - abs(x) ** 3.2) * (1 - abs(y) ** 3.2)) ** 0.62;
        const crease = 0.09 * sin(x * 9 + y * 4) * full * (1 - full) * 4;
        return [
          x * wide * 0.5 * (1 - 0.045 * (1 - y * y)),
          y * high * 0.5,
          front * (full * deep * 0.5 + crease + 0.05),
        ];
      },
      26,
      26,
      0.1,
    );
  side(1);
  side(-1);
}
/** The curved leaf of a plant. */
function leaf(
  s: Smith,
  tint: Finish,
  long: number,
  wide: number,
  at: Triple,
  turn: Triple,
  bend = 0.3,
): void {
  s.sheet(
    tint,
    (u, v) => {
      const half = wide * 0.5 * sin(PI * (0.06 + 0.94 * v) ** 0.8);
      const x = (u * 2 - 1) * half;
      return [x, abs(x) * 0.35 + bend * long * v * v, v * long];
    },
    6,
    12,
    0.08,
    at,
    turn,
  );
}
/** A bowl or a cup from its outline, with a wall that has two sides. */
const vessel = (outside: readonly Pair[], wall: number): readonly Pair[] => [
  [0, outside[0]?.[1] ?? 0],
  ...outside,
  ...[...outside].reverse().map(([r, y], i): Pair => [max(0, r - wall), i ? y + wall * 0.8 : y]),
  [0, (outside[0]?.[1] ?? 0) + wall],
];

export const supplies: Models = {
  itm_clean_water: [
    0.29,
    (s) => {
      s.lathe(glass(0xbfeaf6, 0.04), [
        [0, 0],
        [2.5, 0],
        [2.9, 0.4],
        [2.9, 2.6],
        [2.6, 3.1],
        [2.6, 4.4],
        [2.9, 4.9],
        [2.9, 7.4],
        [2.3, 8.6],
        [1.4, 9.2],
        [1.4, 10],
      ]);
      s.part('fill', () => {
        s.lathe(gloss(0x4fb6d8), [
          [0, 0.3],
          [2.3, 0.3],
          [2.65, 0.6],
          [2.65, 2.6],
          [2.38, 3.1],
          [2.38, 4.4],
          [2.65, 4.9],
          [2.65, 6.6],
          [0, 6.75],
        ]);
        for (let i = 0; i < 7; i++)
          s.ball(glass(0xffffff), s.chance(0.12, 0.26), [
            s.chance(-1.6, 1.6),
            s.chance(6.9, 7.6),
            s.chance(-1.6, 1.6),
          ]);
      });
      s.part('cap', () => {
        s.rod(orange, 1.75, 1.7, [0, 10.4, 0], undefined, 0.3);
        s.round(18, () => s.box(orange, [0.26, 1.3, 0.2], [0, 10.35, 1.72], undefined, 0.07));
      });
      // The filter that it ran through, and a loop to carry it by.
      s.rod(stone(0xefe9da), 1.15, 0.9, [0, 9.1, 0]);
      s.hose(rubber(0x27445a), 0.24, [
        [1.6, 9.6, 0],
        [3, 9.9, 0],
        [3.7, 8.6, 0],
        [3.5, 7, 0],
        [2.8, 6.4, 0],
      ]);
      s.ring(rubber(0x27445a), 2.95, 0.26, [0, 6.1, 0]);
      s.ring(rubber(0x27445a), 1.62, 0.22, [0, 9.55, 0]);
      s.group([0, 3.75, 2.62], [0, 0, 0], 1, () => {
        s.box(ivory, [2.7, 1.5, 0.16], undefined, undefined, 0.07);
        s.ball(paint(0x2f9cc4), [0.36, 0.36, 0.1], [-0.8, -0.14, 0.08]);
        s.lathe(
          paint(0x2f9cc4),
          [
            [0.33, 0],
            [0, 0.72],
          ],
          [-0.8, 0, 0.08],
          undefined,
          14,
        );
        for (let i = 0; i < 3; i++)
          s.box(slate, [1.2 - i * 0.3, 0.13, 0.05], [0.45 - i * 0.15, 0.36 - i * 0.34, 0.09]);
      });
    },
  ],
  itm_field_dressing: [
    0.26,
    (s) => {
      // The roll, wound as gauze is, with its end hanging loose over the pad.
      s.group([-1.7, 2.5, 0.6], [0, 0.35, 0], 1, () => {
        s.sheet(
          cloth(0xf4ead2),
          (u, v) => {
            const a = u * TAU * 5;
            const r = 0.8 + u * 1.55;
            return [cos(a) * r, sin(a) * r, (v - 0.5) * 5];
          },
          170,
          3,
          0.2,
        );
        s.ring(orange, 2.42, 0.1, [0, 0, 0], [HALF, 0, 0]);
        s.box(orange, [0.16, 1.1, 5.04], [2.42, 0, 0]);
      });
      s.part('pad', () => {
        s.group([2.1, 0, 0.3], [0, -0.3, 0], 1, () => {
          s.box(cloth(0xf0dcb4), [5.4, 0.9, 6.4], [0, 0.45, 0], undefined, 0.4);
          s.box(fibre(0xd9a54e), [3.4, 0.5, 4], [0, 1, 0], undefined, 0.24);
          for (const x of [-2.2, 2.2])
            for (let i = 0; i < 9; i++)
              s.box(paint(0xb98a4a), [0.5, 0.07, 0.12], [x, 0.93, -2.6 + i * 0.65]);
          s.box(ivory, [2, 0.1, 0.9], [-0.9, 1.3, 1], undefined, 0.04);
        });
      });
      s.part('end', () => {
        s.sheet(
          cloth(0xf4ead2),
          (u, v) => [-1 + u * 4.2, 0.35 + 0.3 * sin(u * 5), 3.4 + (v - 0.5) * 3 + u * 0.8],
          20,
          6,
          0.14,
        );
      });
    },
  ],
  itm_heat_pack: [
    0.25,
    (s) => {
      s.group([0, 4.6, 0], [-0.3, 0, 0], 1, () => {
        pouch(s, gloss(0xe8652a), 7.4, 9, 2.6);
        for (const y of [-1, 1])
          for (let i = 0; i < 4; i++)
            s.box(
              metal(0xd9dfe0, 0.35),
              [7.3, 0.17, 0.34],
              [0, y * (4.4 - i * 0.24), 0],
              undefined,
              0.05,
            );
        // A window over what is hot in it, and a strip to break.
        s.group([0, 0.4, 1.34], [0, 0, 0], 1, () => {
          s.rod(light(0xffb24a, 0.85), 1.5, 0.24, [0, 0, 0], [HALF, 0, 0]);
          s.ring(ivory, 1.55, 0.2, [0, 0, 0.08], [HALF, 0, 0]);
          for (let i = 0; i < 3; i++)
            s.hose(light(0xfff0b8, 1.2), 0.11, [
              [-0.7 + i * 0.7, -0.8, 0.2],
              [-0.45 + i * 0.7, -0.25, 0.24],
              [-0.85 + i * 0.7, 0.25, 0.24],
              [-0.6 + i * 0.7, 0.8, 0.2],
            ]);
        });
        s.box(ivory, [4.4, 0.75, 0.3], [0, -2.55, 1.16], [0.3, 0, 0], 0.08);
        s.box(ivory, [1.1, 1.9, 0.12], [2.9, 4.9, 0], [0, 0, -0.2], 0.05);
      });
      s.part('stand', () => {
        s.box(dark, [5, 0.7, 2.6], [0, 0.35, 0.2], undefined, 0.3);
      });
    },
  ],
  itm_air_flask: [
    0.29,
    (s) => {
      s.lathe(brushed(0x8ecbe0, 0.3), [
        [0, 0],
        [1.6, 0],
        [2.3, 0.35],
        [2.6, 1],
        [2.6, 6.2],
        [2.35, 7.1],
        [1.7, 7.8],
        [0.95, 8.1],
        [0.95, 8.5],
      ]);
      for (const y of [1.5, 5.8])
        s.lathe(dark, [
          [2.55, y - 0.35],
          [2.85, y - 0.3],
          [2.85, y + 0.3],
          [2.55, y + 0.35],
        ]);
      s.box(ivory, [2.6, 2.3, 0.2], [0, 3.65, 2.58], undefined, 0.08);
      s.box(orange, [2.6, 0.5, 0.24], [0, 4.4, 2.58], undefined, 0.08);
      for (let i = 0; i < 3; i++)
        s.box(slate, [1.8 - i * 0.4, 0.14, 0.06], [-0.2 - i * 0.2, 3.8 - i * 0.4, 2.7]);
      s.rod(steel, 1.15, 1.2, [0, 8.9, 0]);
      s.rod(chrome, 0.6, 1.5, [1.4, 9, 0], [0, 0, HALF]);
      s.rod(orange, 0.95, 0.5, [2.3, 9, 0], [0, 0, HALF]);
      // The mouthpiece, on a short hose of its own.
      s.hose(rubber(0x222c33), 0.42, [
        [0, 9.6, 0],
        [0, 10.7, 0.1],
        [-0.6, 11.3, 0.9],
        [-0.9, 11, 2],
      ]);
      s.box(rubber(0x39505c), [2, 1, 0.8], [-1, 10.9, 2.3], [0.5, -0.3, 0], 0.35);
      s.group([-1.75, 9, 0.2], [0, -0.5, HALF], 1, () => {
        s.rod(brass, 0.85, 0.5);
        s.rod(paint(0xf6f2e6), 0.68, 0.1, [0, 0.26, 0]);
        s.box(orange, [0.1, 0.05, 0.6], [0, 0.34, 0.15], [0, 0.7, 0]);
      });
    },
  ],
  itm_ember_flask: [
    0.26,
    (s) => {
      s.rod(stone(0x4a3a34), 3, 0.9, [0, 0.45, 0]);
      s.rod(light(0xff5a1c, 1.1), 1.25, 5.4, [0, 4, 0], undefined, 0.6, 6);
      s.lathe(glass(0xffb48a), [
        [2.05, 0.9],
        [2.05, 7],
      ]);
      // Six-sided tiles all round it, one of them left out to look in through.
      for (let row = 0; row < 3; row++)
        s.round(
          8,
          (_a, i) => {
            if ((i === 0 || i === 7) && row === 1) return;
            s.slab(
              stone(i % 3 ? 0xe3a27f : 0xd08c66, 0.55),
              many(6, 1.12, 0.12, PI / 6),
              0.55,
              [0, 1.9 + row * 1.95, 2.55],
              undefined,
              0.12,
            );
          },
          (row % 2) * (PI / 8),
        );
      s.rod(stone(0x4a3a34), 3, 0.9, [0, 7.7, 0]);
      s.rod(brass, [1.7, 1.3], 0.8, [0, 8.5, 0]);
      s.ring(cloth(0x3a4a52), 1.5, 0.27, [0, 9.6, 0], [HALF, 0, 0]);
      for (const y of [0.95, 7.2]) s.ring(brass, 2.95, 0.14, [0, y, 0]);
    },
  ],
  itm_field_ration: [
    0.27,
    (s) => {
      s.group([0, 1.3, 0], [0, 0.35, 0], 1, () => {
        s.box(paint(0xd8c79a, 0.7), [7.2, 2.4, 4.6], [1.4, 0, 0], undefined, 0.4);
        s.box(metal(0xd7dcd8, 0.35), [0.9, 2.55, 4.75], [-2.3, 0, 0], undefined, 0.3);
        s.part('bar', () => {
          // What is in it, with a corner bitten off.
          s.box(fibre(0x7f9040), [3.4, 1.9, 4], [-3.6, 0, 0], undefined, 0.3);
          for (let i = 0; i < 26; i++)
            s.ball(
              fibre([0x94a64e, 0x6a7c34, 0xb7b06a, 0xe6dcae][i % 4] ?? 0),
              [s.chance(0.24, 0.6), s.chance(0.1, 0.26), s.chance(0.2, 0.5)],
              [s.chance(-5.2, -2.9), 0.9 + s.chance(-0.05, 0.08), s.chance(-1.8, 1.8)],
              [0, s.chance(0, 3), 0],
            );
          for (let i = 0; i < 12; i++)
            s.ball(
              fibre(i % 2 ? 0x94a64e : 0x5f7030),
              [0.14, s.chance(0.2, 0.5), s.chance(0.3, 0.6)],
              [-5.3, s.chance(-0.6, 0.7), s.chance(-1.6, 1.6)],
            );
        });
        s.sheet(
          metal(0xe3e7e2, 0.3),
          (u, v) => [
            -2.6 - v * (1.6 + 0.5 * sin(u * 19)),
            1.25 + v * 0.7 + 0.12 * sin(u * 30),
            (u - 0.5) * 4.7,
          ],
          40,
          5,
          0.06,
        );
        s.box(orange, [1.5, 2.46, 4.66], [3.2, 0, 0], undefined, 0.42);
        s.box(navy, [2.6, 0.1, 2.6], [0.8, 1.2, 0], undefined, 0.04);
        for (let i = 0; i < 3; i++)
          s.box(ivory, [1.7 - i * 0.4, 0.05, 0.2], [0.6 - i * 0.2, 1.27, -0.6 + i * 0.5]);
        rope(
          s,
          [0xc97b4c, 0xe0a87c],
          0.22,
          (t) => [2.1, 1.55 * sin(t * TAU + 0.8) * 0.95, 2.6 * cos(t * TAU + 0.8)],
          24,
          90,
        );
      });
    },
  ],
  itm_suit_patch: [
    0.25,
    (s) => {
      const disc = (tint: number, at: Triple, turn: Triple, lift: number) =>
        s.group(at, turn, 1, () => {
          s.sheet(
            cloth(tint),
            (u, v) => [
              cos(u * TAU) * 3.9 * v,
              lift * max(0, cos(u * TAU) * v - 0.2) ** 2,
              sin(u * TAU) * 3.9 * v,
            ],
            40,
            9,
            0.24,
            undefined,
            undefined,
            true,
          );
          s.round(26, (a) => {
            const x = sin(a) * 3.4;
            s.box(
              gloss(0xfff0e0),
              [0.42, 0.1, 0.13],
              [0, 0.15 + lift * max(0, x / 3.9 - 0.2) ** 2, 3.4],
              undefined,
              0.04,
            );
          });
        });
      s.part('pile', () => {
        disc(0xe58fb0, [0, 0.2, 0], [0, 0, 0], 0);
        disc(0xf2a6c4, [0.4, 0.55, -0.2], [0, 1, 0], 0);
        disc(0xffb9d5, [-0.2, 0.95, 0.1], [0, -0.5, 0], 4);
        // The paper that comes off its back, and lacquer in a tube to set it with.
        s.sheet(
          paint(0xf3ecda, 0.6),
          (u, v) => [1.1 + 3.4 * v, 1.2 + 3.4 * v * v, (u - 0.5) * 4.6 * (1 - 0.35 * v)],
          8,
          12,
          0.08,
        );
        s.group([-1.2, 0.95, 4.6], [HALF, 0, 1.35], 0.95, () => {
          s.lathe(metal(0xd6dcd9, 0.32), [
            [0, -2.4],
            [0.75, -2.4],
            [0.8, 1],
            [0.35, 1.5],
            [0.35, 1.8],
          ]);
          s.rod(navy, 0.52, 0.8, [0, 2.1, 0]);
          s.rod(paint(0x8fd6b0), 0.83, 1.5, [0, -0.6, 0]);
        });
      });
    },
  ],
  itm_breath_bulb: [
    0.26,
    (s) => {
      s.group([0, 3.4, 0], [0, 0, 0.12], 1, () => {
        const skin = glass(0x8fd0ae, 0.25);
        s.lathe(
          { ...skin, clear: false, rough: 0.28 },
          Array.from({ length: 22 }, (_, i): Pair => {
            const t = i / 21;
            return [3.3 * sin(PI * t) ** 0.72 * (1 - 0.28 * t) + 0.01, -3.3 + t * 7];
          }),
        );
        // Veins, that hold it in shape.
        s.round(9, (_a, i) =>
          s.hose(
            gloss(0x5c9a7c),
            0.12,
            Array.from({ length: 9 }, (_, k): Triple => {
              const t = 0.08 + k * 0.1;
              const r = 3.3 * sin(PI * t) ** 0.72 * (1 - 0.28 * t);
              return [0.3 * sin(k + i), -3.3 + t * 7, r + 0.02];
            }),
          ),
        );
        s.rod(paint(0xe6cf96, 0.6), [1.2, 0.85], 1.4, [0, 4, 0]);
        s.round(12, (_a, i) =>
          s.ring(paint(0xf0dfb0, 0.6), 0.36, 0.09, [0, 3.7 + (i % 2) * 0.62, 1.12], [HALF, 0, 0]),
        );
        s.box(paint(0xf0dfb0, 0.55), [2, 1.5, 0.75], [0, 5.3, 0], undefined, 0.35);
        s.box(black, [1.2, 0.2, 0.3], [0, 6, 0]);
      });
      s.part('stand', () => {
        rope(
          s,
          [0xe6cf96, 0xc9ad72],
          0.24,
          (t) => [0.6 + 3.9 * sin(t * PI) * 1, 7.6 - t * 6.6, 0.6 + 1.4 * sin(t * PI)],
          16,
          90,
        );
        s.ring(dark, 1.9, 0.4, [0, 0.35, 0]);
      });
    },
  ],
  itm_squeezebox: [0.34, squeezebox],
  itm_bell_line: [
    0.3,
    (s) => {
      const cord = [0xd8d0b4, 0xb7ad8c];
      // A reel lying on its side, wound nearly full.
      s.group([0, 4.1, 0], [0, 0.5, 0], 1, () => {
        for (const side of [-1, 1]) {
          s.ring(orange, 3.7, 0.3, [side * 1.9, 0, 0], [0, 0, HALF]);
          for (let i = 0; i < 5; i++) {
            const a = (i / 5) * TAU + 0.3;
            s.hose(orange, 0.24, [
              [side * 1.9, 0.6 * sin(a), 0.6 * cos(a)],
              [side * 2, 2.2 * sin(a), 2.2 * cos(a)],
              [side * 1.9, 3.6 * sin(a), 3.6 * cos(a)],
            ]);
          }
        }
        s.rod(steel, [0.75, 0.75], 5, [0, 0, 0], [0, 0, HALF]);
        s.rod(fibre(0x9f977c), [2.5, 2.5], 3.5, [0, 0, 0], [0, 0, HALF]);
        rope(
          s,
          cord,
          0.36,
          (t) => {
            const a = t * TAU * 9;
            return [-1.55 + 3.1 * t, 2.72 * sin(a), 2.72 * cos(a)];
          },
          60,
          320,
        );
        // The crank it is wound in with.
        s.hose(steel, 0.26, [
          [2.5, 0, 0],
          [3, 0, 0],
          [3.1, 1.2, 0],
          [3.1, 2.2, 0],
        ]);
        s.rod(black, [0.5, 0.42], 1.7, [3.9, 2.3, 0], [0, 0, HALF]);
      });
      // The free end, with the first of the bells on it.
      const tail = (t: number): Triple => [
        -2.2 - 2.6 * t + 0.7 * sin(t * 5),
        0.3 + 1.6 * (1 - t) ** 3,
        3.1 + 1.5 * sin(t * 3.4),
      ];
      rope(s, cord, 0.3, tail, 16, 90);
      for (const [i, t] of [0.35, 0.68, 0.98].entries()) {
        const [x, y, z] = tail(t);
        s.group([x, y + 0.45, z + 0.5], [-1.15, i * 0.9 - 0.8, 0], [0.8, 1, 0.8], () => {
          s.lathe(gloss(0xc58ea6), [
            [0.05, 0.6],
            [0.6, 0.02],
            [0.9, -0.54],
            [0.99, -0.5],
            [0.76, 0.2],
            [0.58, 0.85],
            [0.05, 1.05],
          ]);
          s.ball(light(0xffe0a0, 1.2), 0.5, [0, -0.45, 0]);
        });
      }
    },
  ],
  itm_drift_lamp: [
    0.33,
    (s) => {
      const y = 6.2;
      s.ball(light(0xffd070, 1.1), 1.7, [0, y, 0]);
      s.ball(glass(0xffe9b8), 2.4, [0, y, 0]);
      s.round(7, () =>
        s.hose(
          brass,
          0.16,
          Array.from({ length: 11 }, (_, i): Triple => {
            const a = -1.25 + i * 0.25;
            return [0, y + sin(a) * 2.9, cos(a) * 2.8];
          }),
        ),
      );
      s.ring(brass, 2.8, 0.17, [0, y, 0]);
      for (const side of [-1, 1]) s.ring(brass, 2.1, 0.13, [0, y + side * 1.95, 0]);
      s.rod(navy, [1.3, 0.9], 0.9, [0, y + 2.95, 0]);
      s.rod(navy, [0.9, 1.3], 0.9, [0, y - 2.95, 0]);
      s.ring(steel, 0.6, 0.16, [0, y + 3.95, 0], [HALF, 0, 0]);
      rope(
        s,
        [0xc97b4c, 0xe0a87c],
        0.24,
        (t) => [0.4 * sin(t * 9) * (1 - t), y - 3.4 - t * 1.6, 0.3 * cos(t * 8) * (1 - t)],
        5,
        40,
      );
      s.lathe(stone(0x6d7a80), [
        [0, 0],
        [2.2, 0],
        [2.7, 0.4],
        [2.1, 1.3],
        [0.7, 1.5],
        [0, 1.5],
      ]);
      s.ring(orange, 2.55, 0.13, [0, 0.62, 0]);
      rope(
        s,
        [0xc97b4c, 0xe0a87c],
        0.22,
        (t) => [
          3.4 + cos(t * TAU * 2.2) * (1.3 + 0.1 * t),
          0.2 + t * 0.5,
          1.8 + sin(t * TAU * 2.2) * 1.3,
        ],
        26,
        130,
      );
    },
  ],
  itm_gold_salve: [
    0.22,
    (s) => {
      s.lathe(
        brushed(0xc9a254, 0.32),
        vessel(
          [
            [3.5, 0],
            [3.8, 0.3],
            [3.8, 1.9],
          ],
          0.25,
        ),
      );
      s.lathe(gloss(0xffb52e), [
        [3.5, 1.4],
        [2.9, 1.65],
        [2.3, 1.5],
        [1.7, 1.75],
        [1.1, 1.6],
        [0.5, 1.95],
        [0, 2.3],
      ]);
      // Where two fingers went through it.
      s.coil(gloss(0xffcf62), [2.6, 0.5], 0.24, 0.35, 1.7, [0.1, 1.75, 0]);
      s.part('lid', () => {
        s.group([3.1, 3.1, -2.2], [-1.05, 0, -0.5], 1, () => {
          s.lathe(brushed(0xd9b464, 0.28), [
            [0, 0.4],
            [3.6, 0.4],
            [3.95, 0.1],
            [3.95, -0.9],
            [3.7, -0.9],
            [3.7, 0],
            [0, 0.1],
          ]);
          s.ring(paint(0x7a4a22), 2.6, 0.09, [0, 0.42, 0]);
          s.round(6, () => s.ball(paint(0x7a4a22), [0.34, 0.07, 0.8], [0, 0.42, 1.2]));
        });
        for (let i = 0; i < 9; i++)
          s.ball(fibre(i % 2 ? 0x8aa06a : 0xa9bb84), s.chance(0.25, 0.5), [
            -3.6 + s.chance(-0.9, 0.9),
            0.3,
            3 + s.chance(-0.7, 0.7),
          ]);
      });
    },
  ],
  itm_deep_flask: [
    0.33,
    (s) => {
      s.ball(glass(0xb6e6f2, 0.03), [3.5, 3.5, 3.5], [0, 4.4, 0]);
      s.ball(light(0x8fdcf2, 0.32), 2.5, [0, 4.4, 0]);
      // A cage for a flask that is squeezed from all sides.
      for (const y of [1.7, 7.1])
        s.lathe(brushed(0x9aa8b0), [
          [1.9, y - 0.3],
          [2.6, y - 0.3],
          [2.6, y + 0.3],
          [1.9, y + 0.3],
          [1.9, y - 0.3],
        ]);
      s.round(4, () => {
        s.hose(
          brushed(0xaab6bc),
          0.34,
          Array.from({ length: 9 }, (_, i): Triple => {
            const a = -0.92 + i * 0.23;
            return [0, 4.4 + sin(a) * 3.8, cos(a) * 3.95];
          }),
        );
        s.box(orange, [0.9, 1.2, 0.5], [0, 4.4, 4.05], undefined, 0.18);
        s.screw(chrome, 0.26, [0, 4.4, 4.35]);
      });
      s.rod(steel, 1.5, 1.8, [0, 8.2, 0]);
      s.ring(copper, 1.52, 0.18, [0, 7.8, 0]);
      s.ring(copper, 1.52, 0.18, [0, 8.5, 0]);
      s.rod(glass(0xe6fbff), 1.05, 0.5, [0, 9.3, 0]);
      s.rod(dark, [1.5, 1.25], 0.6, [0, 9.3, 0]);
      s.hose(rubber(0x222c33), 0.42, [
        [0, 9.6, 0],
        [0.2, 10.7, 0],
        [1.4, 11.2, 0.4],
        [2.6, 10.6, 1],
      ]);
      s.box(rubber(0x39505c), [0.9, 1.1, 2], [2.9, 10.4, 1.1], [0, 0.3, 0.5], 0.35);
      s.rod(navy, [3.2, 2.5], 1.2, [0, 0.6, 0], undefined, 0.3);
    },
  ],
  itm_still_flask: [
    0.29,
    (s) => {
      // Four breaths, each in its own lobe.
      s.round(4, () => {
        s.ball({ ...gloss(0xf0a79e), rough: 0.3 }, [1.75, 3, 1.75], [0, 4.4, 1.55]);
        s.hose(
          gloss(0xc97a74),
          0.13,
          Array.from({ length: 9 }, (_, i): Triple => {
            const a = -1.3 + i * 0.32;
            return [0, 4.4 + sin(a) * 3.02, 1.55 + cos(a) * 1.77];
          }),
        );
      });
      const petals = (
        count: number,
        r: number,
        long: number,
        tint: number,
        y: number,
        lean: number,
        from: number,
      ) =>
        s.round(
          count,
          () =>
            s.sheet(
              { ...gloss(tint), rough: 0.35 },
              (u, v) => {
                const x = (u * 2 - 1) * 1.05 * sin(PI * (0.16 + 0.84 * v)) ** 0.7;
                return [x, long * v * cos(lean * v), r + long * v * sin(lean * v) - x * x * 0.22];
              },
              6,
              8,
              0.16,
              [0, y, 0],
            ),
          from,
        );
      petals(7, 1.5, 3.1, 0xfbe3dc, 0.5, 1.15, 0);
      petals(7, 1.3, 2.7, 0xf6cfc6, 0.7, 0.75, 0.45);
      s.rod(brass, [1.5, 1], 1, [0, 7.4, 0]);
      s.rod(ivory, 0.75, 1.3, [0, 8.4, 0]);
      s.box(ivory, [1.9, 1.1, 0.9], [0, 9.4, 0], undefined, 0.4);
      s.part('stand', () => {
        s.rod(dark, 2.4, 0.8, [0, 0.4, 0]);
      });
    },
  ],
  itm_thumper: [
    0.31,
    (s) => {
      s.lathe(brushed(0xc4835a, 0.4), [
        [2.6, 2.6],
        [3.7, 3.1],
        [4, 4.4],
        [4, 5.4],
        [3.8, 5.8],
      ]);
      s.lathe(paint(0x2c3a42), [
        [0, 2.5],
        [2.6, 2.6],
      ]);
      s.lathe({ ...fibre(0xe9d9b6), rough: 0.6 }, [
        [3.95, 5.7],
        [3.7, 5.95],
        [0, 6.05],
      ]);
      s.ring(paint(0x7a4a2c), 1.4, 0.06, [0, 6.05, 0]);
      s.ring(steel, 4.02, 0.25, [0, 5.65, 0]);
      s.round(10, () => {
        s.box(steel, [0.4, 1.9, 0.3], [0, 4.7, 4.1], undefined, 0.1);
        s.screw(chrome, 0.24, [0, 5.95, 4.05], [-HALF, 0, 0]);
      });
      s.round(3, () => {
        s.group([0, 2.7, 2.6], [-0.42, 0, 0], 1, () => {
          s.rod(slate, 0.42, 3.6, [0, -1.2, 0]);
          s.ball(rubber(0x1c262d), [0.85, 0.42, 0.85], [0, -2.75, 0.3]);
        });
      });
      // Two arms that take turns.
      s.both((side) => {
        s.box(slate, [0.8, 2.6, 1.3], [4.5, 5.4, 0], undefined, 0.24);
        s.group([4.5, 7, 0], [0, 0, side > 0 ? 0.12 : -0.5], 1, () => {
          s.rod(navy, 0.62, 1.6, undefined, [HALF, 0, 0]);
          s.box(steel, [3.6, 0.32, 0.42], [-1.7, 0, 0], undefined, 0.12);
          s.rod(orange, 0.8, 1.2, [-3.2, -0.2, 0], undefined, 0.35);
          s.rod(steel, 0.3, 1.5, [-3.2, 0, 0]);
        });
      });
      s.rod(light(0xffb26a, 1), 0.3, 0.3, [0, 4.2, 4.1], [HALF, 0, 0]);
    },
  ],
  itm_amber_tea: [
    0.23,
    (s) => {
      s.lathe(
        paint(0xe7dec3, 0.28),
        vessel(
          [
            [2.5, 0],
            [2.9, 0.3],
            [3.05, 5.6],
            [3, 5.8],
          ],
          0.34,
        ),
        undefined,
        undefined,
        48,
      );
      s.lathe(
        orange,
        [
          [3, 0.95],
          [3.08, 0.95],
          [3.1, 1.6],
          [3.02, 1.6],
        ],
        undefined,
        undefined,
        48,
      );
      s.part('fill', () => {
        s.lathe(gloss(0xc9701a), [
          [2.72, 4.9],
          [0, 4.95],
        ]);
      });
      s.hose(paint(0xe7dec3, 0.28), 0.42, [
        [2.8, 4.8, 0],
        [4.3, 5, 0],
        [5, 3.6, 0],
        [4.5, 1.9, 0],
        [2.8, 1.5, 0],
      ]);
      s.part('fill', () => {
        leaf(s, gloss(0x6f9a45), 3, 1.5, [-0.8, 5, -1.3], [0, 0.6, 0], 0.05);
        leaf(s, gloss(0x8fb85a), 2, 1.1, [0.2, 5.02, -0.6], [0, 2.2, 0], 0.04);
        s.ball(glass(0xffa52e, 0.05), [0.62, 0.4, 0.55], [1.2, 5.05, 1]);
      });
      s.part('saucer', () => {
        s.lathe(fibre(0x9a7350), [
          [0, -0.4],
          [4.4, -0.4],
          [4.5, -0.2],
          [4.4, 0],
          [0, 0],
        ]);
      });
    },
  ],
  itm_reef_broth: [
    0.27,
    (s) => {
      s.lathe(
        paint(0x35596b, 0.3),
        vessel(
          [
            [1.9, 0],
            [2.1, 0.5],
            [3.6, 1.5],
            [4.8, 3.2],
            [5, 3.5],
          ],
          0.32,
        ),
        undefined,
        undefined,
        54,
      );
      s.lathe(
        orange,
        [
          [4.6, 3],
          [4.72, 2.98],
          [5.02, 3.42],
          [4.9, 3.5],
        ],
        undefined,
        undefined,
        54,
      );
      s.part('fill', () => {
        s.lathe(
          gloss(0x7da24a),
          [
            [4.2, 2.75],
            [0, 2.82],
          ],
          undefined,
          undefined,
          48,
        );
        for (let i = 0; i < 5; i++)
          s.sheet(
            gloss(i % 2 ? 0x3f7a4a : 0x5d9a52),
            (u, v) => {
              const a = i * 1.3 + v * 2.1;
              const r = 1.4 + i * 0.42 + 0.3 * sin(v * 9);
              return [
                cos(a) * r,
                2.85 + 0.24 * sin(v * 12 + i) ** 2 + (u - 0.5) * 0.3,
                sin(a) * r + (u - 0.5) * 0.62,
              ];
            },
            3,
            30,
            0.1,
          );
        for (let i = 0; i < 12; i++)
          s.ring(gloss(0xd9e6a0), s.chance(0.1, 0.26), 0.035, [
            s.chance(-2.6, 2.6),
            2.84,
            s.chance(-2.6, 2.6),
          ]);
      });
      s.part('spoon', () => {
        s.group([1.2, 3.4, 0.4], [0, 0.5, 0.42], 1, () => {
          s.box(steel, [6.4, 0.2, 0.6], [3, 0.4, 0], undefined, 0.09);
          s.ball(steel, [1.1, 0.35, 0.8], [-0.6, 0.2, 0]);
        });
      });
    },
  ],
  itm_garden_stew: [
    0.27,
    (s) => {
      s.lathe(
        { ...stone(0xb5673a, 0.4) },
        vessel(
          [
            [2.9, 0],
            [3.7, 0.7],
            [4.2, 2.4],
            [4.1, 4],
            [4.3, 4.4],
          ],
          0.42,
        ),
        undefined,
        undefined,
        54,
      );
      s.lathe(
        paint(0xe7d3a8, 0.35),
        [
          [4.08, 2.9],
          [4.26, 2.9],
          [4.22, 3.7],
          [4.05, 3.7],
        ],
        undefined,
        undefined,
        54,
      );
      s.part('fill', () => {
        s.lathe(gloss(0xb5581c), [
          [3.75, 3.4],
          [2, 3.6],
          [0, 3.66],
        ]);
        for (let i = 0; i < 24; i++) {
          const [a, r] = [i * 2.4, 3.1 * Math.sqrt((i + 0.5) / 24)];
          const at: Triple = [cos(a) * r, 3.65 + s.chance(-0.05, 0.15), sin(a) * r];
          const turn: Triple = [s.chance(-0.6, 0.6), s.chance(0, 3), s.chance(-0.6, 0.6)];
          if (i % 4 === 0) s.box(gloss(0xf08a2c), [1, 0.62, 0.85], at, turn, 0.18);
          else if (i % 4 === 1) s.ball(gloss(0xe9d9a0), [0.62, 0.45, 0.5], at, turn);
          else if (i % 4 === 2) leaf(s, gloss(0x5f9440), 1.3, 0.85, at, [0, turn[1], 0], 0.15);
          else s.rod(gloss(0x86b84c), 0.36, 0.8, at, [HALF, turn[1], 0]);
        }
      });
      s.both(() => s.ring(stone(0x8f4c28), 0.8, 0.28, [4.3, 3, 0], [HALF, 0, 0]));
      s.part('spoon', () => {
        s.group([-1.2, 4.2, -0.6], [0, 2.4, 0.95], 1, () => {
          s.box(fibre(0xa87a4c), [5.4, 0.42, 0.7], [2.6, 0.2, 0], undefined, 0.18);
        });
      });
    },
  ],
};
