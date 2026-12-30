/** What is salvaged or picked, and so is never printed, as one of it lies on the ground. */
import {
  black,
  brass,
  chrome,
  copper,
  dark,
  fibre,
  glass,
  gloss,
  iron,
  ivory,
  light,
  metal,
  paint,
  rubber,
  slate,
  steel,
  stone,
} from './finishes';
import type { Models } from './models';
import { HALF, TAU, type Pair, type Smith, type Triple } from './smith';

const { cos, sin, PI, sqrt } = Math;

/** A thin leaf from its stem at the origin along +X, with a fold down its middle. */
function leaf(s: Smith, colour: number, long: number, wide: number, lift: number): void {
  s.sheet(
    { colour, rough: 0.5 },
    (u, v) => {
      const half = wide * sin(PI * (0.06 + 0.94 * u) ** 0.8) * (1 + 0.09 * sin(u * 34));
      const across = (v - 0.5) * 2;
      const y =
        lift * sin(u * 2.2) + 0.34 * half * across * across + 0.1 * sin(u * 17 + across * 2);
      return [u * long, y, across * half];
    },
    26,
    8,
    0.07,
  );
}

export const loose: Models = {
  itm_servo_joint: [
    0.21,
    (s) => {
      const amber = paint(0xe0a94a);
      for (const [x, turn] of [
        [-3.4, 0],
        [3.4, PI],
      ] as const)
        s.group([x, 0, 0], [0, turn, 0], 1, () => {
          s.box(amber, [4.4, 2.6, 3.2], [-0.9, 2, 0], undefined, 0.5);
          s.box(slate, [0.5, 2.9, 3.5], [-2.7, 2, 0], undefined, 0.15);
          for (const z of [-1, 1]) s.screw(chrome, 0.34, [-3, 2.8, z], [0, -HALF, 0]);
        });
      s.rod(steel, 2.2, 4.4, [0, 2.3, 0], [HALF, 0, 0], 0.3);
      s.rod(iron, 1.5, 5, [0, 2.3, 0], [HALF, 0, 0], 0.2);
      s.rod(brass, 0.6, 5.5, [0, 2.3, 0], [HALF, 0, 0], 0.15);
      s.group([0, 2.3, 2.35], [HALF, 0, 0], 1, () => {
        s.round(18, () => s.box(steel, [0.36, 0.5, 0.5], [0, 0, 2.3], undefined, 0.08));
      });
    },
  ],
  itm_heat_tile: [
    0.23,
    (s) => {
      const six = (r: number) =>
        Array.from({ length: 6 }, (_, i) => {
          const a = (i / 6) * TAU;
          return [cos(a) * r, sin(a) * r, 0.5] as const;
        });
      s.slab(stone(0xd8cbb4, 0.8), six(5), 1.1, [0, 0.55, 0], [-HALF, 0, 0], 0.2);
      s.slab(stone(0x37302b, 0.95), six(4.86), 0.35, [0, 1.2, 0], [-HALF, 0, 0], 0.12);
      for (let i = 0; i < 26; i++) {
        const [a, r] = [s.chance(0, TAU), 4 * sqrt(s.chance())];
        const wide = s.chance(0.2, 0.75);
        const at: Triple = [cos(a) * r, 1.37, sin(a) * r];
        s.ball(stone(i % 3 ? 0x231e1b : 0x776253, 0.95), [wide, 0.07, wide * 0.7], at, [0, a, 0]);
      }
    },
  ],
  itm_camera_eye: [
    0.18,
    (s) => {
      s.box(iron, [5.4, 0.7, 5.4], [0, 0.35, 0], undefined, 0.2);
      s.lathe(dark, [[0, 0.6], [2.6, 0.6], [2.6, 3.4], [2.2, 3.8], [2.2, 4.6], [0, 4.6]]); // prettier-ignore
      for (const y of [1.3, 1.9, 2.5]) s.ring(steel, 2.62, 0.12, [0, y, 0]);
      s.rod(brass, 2.75, 0.6, [0, 4.1, 0], undefined, 0.12);
      s.rod(black, 2.4, 1.6, [0, 5.1, 0], undefined, 0.15);
      s.ring(chrome, 2.2, 0.24, [0, 5.95, 0]);
      s.ball(gloss(0x2c6f9c), [2, 0.75, 2], [0, 5.75, 0]);
      s.ball(gloss(0x7cd0f0), [0.8, 0.3, 0.8], [0.5, 6.28, 0.4]);
      for (const x of [-1, 1])
        for (const z of [-1, 1]) s.screw(chrome, 0.32, [x * 2.2, 0.75, z * 2.2], [-HALF, 0, 0]);
    },
  ],
  itm_wheel_hub: [
    0.34,
    (s) => {
      s.group([0, 1.5, 0], [0, 0, 0], 1, () => {
        s.ring(steel, 5, 0.24, [0, 1.1, 0]);
        s.ring(steel, 5, 0.24, [0, -1.1, 0]);
        s.round(26, (_, i) => {
          s.hose(steel, 0.09, [
            [0, 1.1, 5],
            [i % 2 ? 0.6 : -0.6, 0, 5.35],
            [0, -1.1, 5],
          ]);
        });
        s.round(6, () => s.box(iron, [0.7, 0.4, 3.6], [0, 0, 3.1], undefined, 0.12));
        s.rod(iron, 1.6, 2.4, undefined, undefined, 0.25);
        s.rod(brass, 0.9, 2.8, undefined, undefined, 0.15);
        s.round(6, () => s.rod(chrome, 0.2, 2.6, [0, 0, 1.25]));
      });
    },
  ],
  itm_mast_coil: [
    0.26,
    (s) => {
      s.rod(ivory, 1.25, 8.6, [0, 2.5, 0], [0, 0, HALF], 0.1);
      for (const x of [-4, 4]) s.rod(slate, 2.45, 0.55, [x, 2.5, 0], [0, 0, HALF], 0.15);
      s.coil(copper, 1.72, 0.42, 7, 9, [0, 2.5, 0], [0, 0, HALF]);
      s.hose(copper, 0.22, [
        [3.4, 4.1, 0],
        [4.1, 4.8, 0.4],
        [5, 4.4, 1],
        [5.4, 3.4, 1.2],
      ]);
    },
  ],
  itm_hull_panel: [
    0.4,
    (s) => {
      const bent = (u: number, v: number, up: number): Triple => {
        const a = (v - 0.5) * 1.1;
        return [(u - 0.5) * 10, up + 6 * cos(a) - 5.05, sin(a) * 6];
      };
      s.sheet(paint(0xe7dec3, 0.4), (u, v) => bent(u, v, 0.14), 20, 16, 0.24);
      s.sheet(stone(0x3a332f, 0.95), (u, v) => bent(0.02 + 0.3 * u, 0.04 + 0.92 * v, 0.28 - 0.1 * u), 8, 16, 0.05); // prettier-ignore
      s.sheet(paint(0xf06a2c), (u, v) => bent(0.62 + 0.09 * u, v, 0.18), 3, 16, 0.24);
      for (let i = 0; i < 6; i++)
        for (const v of [0.05, 0.95]) {
          const [x, y, z] = bent(0.08 + i * 0.168, v, 0.32);
          s.ball(steel, [0.2, 0.12, 0.2], [x, y, z]);
        }
    },
  ],
  itm_wiring_loom: [
    0.26,
    (s) => {
      const colours = [0xe06030, 0xe8c04a, 0x3f7f9c, 0xe7dec3, 0x5c9a5a, 0x30343a];
      colours.forEach((colour, i) => {
        const a = (i / colours.length) * TAU;
        const line = Array.from({ length: 24 }, (_, k): Triple => {
          const t = k / 23;
          const round = t * TAU * 1.35;
          const spread = 0.42 + 1.1 * Math.max(0, (t - 0.86) / 0.14) + 0.8 * Math.max(0, (0.1 - t) / 0.1); // prettier-ignore
          const r = 3.4 + cos(a + t * 9) * spread;
          return [cos(round) * r * 1.25, 0.75 + sin(a + t * 9) * 0.42 + t * 0.7, sin(round) * r];
        });
        s.hose(rubber(colour), 0.27, line, undefined, undefined, false, 3);
      });
      for (const t of [0.22, 0.55]) {
        const round = t * TAU * 1.35;
        const at: Triple = [cos(round) * 4.25, 0.95, sin(round) * 3.4];
        s.box(chrome, [1.9, 1.7, 0.7], at, [0, -round, 0], 0.2);
      }
    },
  ],
  itm_cracked_cell: [
    0.21,
    (s) => {
      s.group([0, 2, 0], [0, 0, HALF], 1, () => {
        s.rod(paint(0x6d8fa3), 2, 6.4, undefined, undefined, 0.3);
        s.rod(steel, 2.12, 0.7, [0, 3.3, 0], undefined, 0.16);
        s.rod(steel, 2.12, 0.7, [0, -3.3, 0], undefined, 0.16);
        s.rod(brass, 0.7, 0.6, [0, 3.9, 0], undefined, 0.12);
        // It has split along one side, and something has dried in the split.
        const split = Array.from({ length: 9 }, (_, i): Triple => {
          const a = 0.7 + 0.2 * sin(i * 2.3);
          return [cos(a) * 2, 2.6 - i * 0.62, sin(a) * 2];
        });
        s.hose(black, 0.17, split);
        s.hose(stone(0xcfe0d8, 0.9), 0.1, split.map(([x, y, z]): Triple => [x * 1.06, y, z * 1.06])); // prettier-ignore
      });
    },
  ],
  itm_drive_motor: [
    0.24,
    (s) => {
      s.group([0, 2.6, 0], [0, 0, HALF], 1, () => {
        s.rod(paint(0xc9d3d8), 2.4, 5.2, undefined, undefined, 0.3);
        s.round(14, () => s.box(paint(0xaab6bc), [0.26, 4.4, 0.6], [0, 0, 2.5], undefined, 0.08));
        s.rod(iron, 2.55, 0.7, [0, 2.8, 0], undefined, 0.16);
        s.rod(iron, 2.55, 0.7, [0, -2.8, 0], undefined, 0.16);
        s.rod(chrome, 0.55, 2.6, [0, 4.2, 0], undefined, 0.12);
        s.rod(brass, 1.1, 0.5, [0, 3.3, 0], undefined, 0.1);
      });
      s.box(iron, [4.6, 0.6, 4.2], [0, 0.3, 0], undefined, 0.15);
      s.hose(rubber(0xe06030), 0.24, [
        [-2.6, 4.2, 1],
        [-3.6, 4.4, 1.4],
        [-4.5, 3, 1.8],
        [-4.8, 1, 2.2],
      ]);
    },
  ],
  itm_fan_silk: [
    0.26,
    (s) => {
      // One lock of it, tied by nothing but its own curl.
      for (let i = 0; i < 46; i++) {
        const spread = s.chance(-1, 1);
        const [long, high] = [s.chance(8, 10.5), s.chance(0.25, 1.5)];
        const colour = [0xff9ac8, 0xffb8d8, 0xe8719f][i % 3] ?? 0xff9ac8;
        const line = Array.from({ length: 9 }, (_, k): Triple => {
          const t = k / 8;
          const out = spread * (0.35 + 2.7 * t ** 1.4);
          return [
            t * long - 5,
            high * (0.5 + sin(t * PI) * 0.9) * (1 - 0.6 * t) + 0.15,
            out + 0.5 * sin(t * 6 + i),
          ];
        });
        s.hose({ colour, rough: 0.35 }, 0.1, line, undefined, undefined, false, 2);
      }
      s.ball({ colour: 0xc95a86, rough: 0.5 }, [0.8, 0.75, 0.8], [-4.9, 0.75, 0]);
    },
  ],
  itm_bell_film: [
    0.24,
    (s) => {
      const fold = (u: number, v: number): Triple => {
        const [x, z] = [(u - 0.5) * 10, (v - 0.5) * 7.5];
        const y = 0.9 + 0.62 * sin(x * 1.15 + z * 0.35) + 0.36 * sin(z * 1.7 - x * 0.4);
        return [x + 0.4 * sin(z * 1.3), y, z + 0.3 * sin(x)];
      };
      s.sheet({ colour: 0xb8e6ff, rough: 0.08, metal: 0.25 }, fold, 30, 24, 0.06);
      // Its own colours, where it is folded.
      for (const [v, colour] of [
        [0.24, 0xf3b6e6],
        [0.5, 0xc6f7c8],
        [0.74, 0xffe0a0],
      ] as const)
        s.sheet(
          { colour, rough: 0.08, metal: 0.25 },
          (u, w) => {
            const [x, y, z] = fold(0.03 + 0.94 * u, v + (w - 0.5) * 0.09);
            return [x, y + 0.05, z];
          },
          30,
          3,
          0.05,
        );
    },
  ],
  itm_brood_egg: [
    0.37,
    (s) => {
      const half = (y: number) => 3.9 * sqrt(1 - (y / 5) ** 2) * (1 - 0.05 * y * 0.2);
      const outline = Array.from({ length: 33 }, (_, i): Pair => {
        const y = -5 * cos((i / 32) * PI);
        return [Math.max(0, half(y)), y + 5];
      });
      s.lathe(paint(0xe6d6c4, 0.5), outline, undefined, undefined, 40);
      // Freckles, most of them round the blunt end.
      for (let i = 0; i < 90; i++) {
        const a = s.chance(0, TAU);
        const y = -4.4 + 8.6 * s.chance() ** 0.6;
        const [r, wide] = [half(y) - 0.02, s.chance(0.08, 0.32)];
        const slope = (half(y - 0.05) - half(y + 0.05)) / 0.1;
        s.ball(
          paint(i % 4 ? 0x7f6b8e : 0xa98fa4, 0.55),
          [wide, 0.05, wide * s.chance(0.6, 1)],
          [cos(a) * r, y + 5, -sin(a) * r],
          [0, a, Math.atan(slope) - HALF],
        );
      }
    },
  ],
  itm_wick_light: [
    0.13,
    (s) => {
      s.ball(glass(0xfff0c0), 3, [0, 3, 0]);
      s.ball(light(0xffd66b, 1.4), [1.15, 1.5, 1.15], [0, 2.8, 0]);
      s.ball(light(0xfff4cc, 1.8), 0.55, [0, 2.9, 0]);
      s.rod(brass, 1.1, 0.7, [0, 5.9, 0], undefined, 0.15);
      s.ring(brass, 0.6, 0.14, [0, 6.7, 0], [HALF, 0, 0]);
    },
  ],
  itm_shell_lacquer: [
    0.19,
    (s) => {
      // Set in the half of a shell that it was gathered in.
      s.sheet(
        gloss(0x6fae8c),
        (u, v) => {
          const a = (v - 0.5) * 2.7;
          const r = 0.2 + 6 * u * (1 - 0.14 * Math.abs(a) ** 2.2) * (1 + 0.02 * cos(a * 15));
          return [cos(a) * r - 3, 0.2 + 2.3 * u ** 2.4 * (0.75 + 0.25 * cos(a)), sin(a) * r];
        },
        16,
        46,
        0.16,
      );
      const pool: readonly Pair[] = [
        [0, 0.7],
        [2.2, 0.75],
        [2.75, 0.95],
        [2.7, 1.05],
        [0, 1.12],
      ];
      s.lathe(gloss(0x9ff0c4), pool, [0.4, 0, 0]);
      s.ball(gloss(0xc9ffe0), [1, 0.16, 0.7], [0.9, 1.12, 0.6]);
    },
  ],
  itm_garden_greens: [
    0.25,
    (s) => {
      for (let i = 0; i < 9; i++) {
        const turn = (i - 4) * 0.17 + s.chance(-0.05, 0.05);
        const colour = [0x8fc05c, 0x6fa444, 0xa9d274][i % 3] ?? 0x8fc05c;
        s.group([-4.2, 0.25 + i * 0.13, 0], [0, turn, 0], 1, () => {
          s.hose(fibre(0xdfe9b4), 0.24, [[-1.6, 0, 0], [0.4, 0.12, 0], [4, 0.6, 0]]); // prettier-ignore
          leaf(s, colour, s.chance(7.4, 9.2), s.chance(1.2, 1.7), s.chance(0.5, 1.1));
        });
      }
      s.ring(metal(0xc97b4c, 0.6), 0.85, 0.2, [-4.7, 0.8, 0], [0, 0, HALF]);
    },
  ],
};
