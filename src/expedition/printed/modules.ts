/** What is bolted to a vehicle. The big ones are printed small, as the fabricator has room for. */
import { many, rope } from './components';
import {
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
  iron,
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
import type { Models } from './models';
import { HALF, TAU, type Pair, type Smith, type Triple } from './smith';

const { abs, cos, min, sin, PI } = Math;

/** A lamp with a bowl behind its glass, looking along +Z. */
function lampHead(
  s: Smith,
  body: Finish,
  trim: Finish,
  core: number,
  r: number,
  at: Triple,
  turn: Triple = [0, 0, 0],
): void {
  s.group(at, turn, r, () => {
    s.group([0, 0, 0], [HALF, 0, 0], 1, () => {
      s.lathe(body, [
        [0, -1.3],
        [0.45, -1.3],
        [0.62, -1.1],
        [0.95, 0],
        [0.95, 0.25],
      ]);
      s.lathe(trim, [
        [0.8, 0.12],
        [1.02, 0.12],
        [1.07, 0.22],
        [1.07, 0.44],
        [0.98, 0.5],
        [0.86, 0.48],
        [0.8, 0.12],
      ]);
      s.lathe(chrome, [
        [0.88, 0.4],
        [0.62, 0.02],
        [0.25, -0.22],
        [0, -0.24],
      ]);
      s.ball(light(core, 1.2), 0.27, [0, 0, 0]);
      s.lathe(glass(core, 0.04), [
        [0.88, 0.36],
        [0.5, 0.52],
        [0, 0.57],
      ]);
    });
  });
}
/** Standing cell with a window, caps and a strip that says how full it is. */
function cell(s: Smith, tint: number, r: number, high: number, at: Triple): void {
  s.group(at, [0, 0, 0], 1, () => {
    s.rod(light(tint, 0.85), r * 0.62, high * 0.72, [0, high / 2, 0]);
    s.lathe(glass(tint, 0.05), [
      [r * 0.94, high * 0.1],
      [r * 0.94, high * 0.9],
    ]);
    for (const y of [0.08, 0.92])
      s.rod(navy, r, high * 0.17, [0, high * y, 0], undefined, r * 0.12);
    s.rod(gold, r * 0.34, high * 0.07, [0, high * 1.03, 0]);
    s.both(() =>
      s.box(ivory, [r * 0.3, high * 0.72, r * 0.5], [r * 0.93, high / 2, 0], undefined, r * 0.1),
    );
  });
}
/** A pearl on a bed of salt petals. */
function pearl(s: Smith, r: number, at: Triple): void {
  s.group(at, [0, 0, 0], r, () => {
    for (const [ring, count, lean, long, tint] of [
      [0, 9, 1.2, 1.55, 0xf0b8ae],
      [1, 7, 0.75, 1.45, 0xfbdcd4],
    ] as const)
      s.round(
        count,
        () =>
          s.sheet(
            { ...gloss(tint), rough: 0.36 },
            (u, v) => {
              const x = (u * 2 - 1) * (0.05 + 0.48 * abs(sin(PI * (0.18 + 0.82 * v))) ** 0.7);
              return [
                x,
                long * v * cos(lean * v * 1.05),
                0.5 + long * v * sin(lean * v * 1.05) - x * x * 0.4,
              ];
            },
            6,
            8,
            0.07,
          ),
        ring * 0.42,
      );
    s.ball({ ...light(0xeef0ff, 0.42), rough: 0.08 }, 0.9, [0, 1.05, 0]);
  });
}
/** A ring that somebody stands in, with whatever is set round it. `gap` is left open below. */
function hoop(
  s: Smith,
  finish: Finish,
  r: number,
  wide: number,
  thick: number,
  z: number,
  gap = 1.1,
  flat = 1,
): void {
  const from = -HALF + gap / 2;
  const reach = TAU - gap;
  s.sheet(
    finish,
    (u, v) => {
      const a = from + u * reach;
      return [cos(a) * r, sin(a) * r * flat, z + (v - 0.5) * wide];
    },
    48,
    2,
    thick,
  );
}
/** Along a hoop, at an angle from the right. Up is outwards. */
const onHoop = (s: Smith, r: number, a: number, z: number, make: () => void, flat = 1) =>
  s.group([cos(a) * r, sin(a) * r * flat, z], [0, 0, a - HALF], 1, make);

/** A fan in a duct that looks up and to the front. */
function fan(
  s: Smith,
  look: {
    readonly duct: Finish;
    readonly lip: Finish;
    readonly blade: Finish;
    readonly blades: number;
    readonly lean: number;
    readonly long?: number;
  },
  inside: () => void = () => undefined,
): void {
  const { duct, lip, blade, blades, lean, long = 3.4 } = look;
  s.lathe(
    duct,
    [
      [4.1, -long / 2],
      [4.7, -long / 2],
      [4.95, 0],
      [4.8, long / 2],
      [4.1, long / 2],
      [4.25, 0],
      [4.1, -long / 2],
    ],
    undefined,
    undefined,
    60,
  );
  s.ring(lip, 4.45, 0.36, [0, long / 2, 0]);
  s.lathe(navy, [
    [0, -1.6],
    [0.9, -1.5],
    [1.15, 0],
    [1, 1],
    [0.5, 1.7],
    [0, 1.85],
  ]);
  s.round(blades, () =>
    s.sheet(
      blade,
      (u, v) => {
        const w = (u - 0.5) * (1.5 + 0.9 * sin(v * PI * 0.8));
        const twist = 0.95 - 0.5 * v;
        return [w * cos(twist) + lean * v * v, 0.4 + w * sin(twist), 0.95 + v * 3.05];
      },
      6,
      9,
      0.13,
    ),
  );
  s.round(3, () => s.box(steel, [0.3, 0.5, 3.4], [0, -1.2, 2.5], undefined, 0.1), 0.5);
  inside();
}
/** Two of them on one mount, as they go into a wing. */
const twins = (s: Smith, mount: Finish, one: (side: number) => void) => {
  s.group([0, 5.4, 0], [0.75, 0, 0], 1, () => {
    s.both((side) =>
      s.group([5.2, 0, 0], [0, 0, 0], 1, () => {
        one(side);
      }),
    );
    s.box(mount, [2, 1.9, 5], [0, 0, 0], undefined, 0.5);
    s.box(orange, [0.7, 2, 3], [0, 0.05, 0], undefined, 0.2);
  });
  s.box(dark, [12, 0.8, 3.4], [0, 0.4, 0.4], undefined, 0.3);
  s.both(() => s.box(slate, [0.8, 3, 1], [2.4, 1.8, 0], [0.2, 0, 0], 0.2));
};

const strider: Models = {
  itm_light_bar: [
    0.42,
    (s) => {
      s.group([0, 3.2, 0], [0, 0, 0], 1, () => {
        for (let i = 0; i < 4; i++) {
          const x = (i - 1.5) * 4.3;
          s.box(navy, [3.9, 3.7, 1.6], [x, 0, -1.1], undefined, 0.5);
          lampHead(
            s,
            navy,
            i % 3 ? orange : ivory,
            0xffe2a8,
            1.65,
            [x, 0, 0.1],
            [0, (i - 1.5) * 0.07, 0],
          );
        }
        s.rod(brushed(0x8c999f), 0.42, 18.4, [0, 2.2, -1.2], [0, 0, HALF]);
        s.rod(brushed(0x8c999f), 0.42, 18.4, [0, -2.2, -1.2], [0, 0, HALF]);
        s.both(() => s.box(steel, [0.7, 5.6, 1.8], [9, 0, -1.2], undefined, 0.24));
      });
      s.both(() => {
        s.box(steel, [1.6, 2, 0.6], [6.4, 0.4, -1.4], [-0.2, 0, 0], 0.2);
        s.screw(chrome, 0.4, [6.4, 0.5, -1]);
      });
      s.hose(dark, 0.26, [
        [6.8, 1.2, -2],
        [8, 0.3, -2.6],
        [9.6, 0.3, -1.6],
        [10.4, 0.4, 0],
      ]);
    },
  ],
  itm_roof_rack: [
    0.42,
    (s) => {
      const rail = brushed(0xc9a15a, 0.35);
      s.both(() => {
        s.hose(
          rail,
          0.36,
          [
            [5.2, 0.5, -7],
            [5.4, 1.9, -7.2],
            [5.4, 2, -6],
            [5.4, 2, 6],
            [5.4, 1.9, 7.2],
            [5.2, 0.5, 7],
          ],
          undefined,
          undefined,
          false,
          6,
        );
        for (const z of [-3.6, 0, 3.6]) s.rod(rail, 0.3, 1.8, [5.4, 1.1, z]);
        s.box(dark, [1.3, 0.5, 15], [5.3, 0.25, 0], undefined, 0.2);
      });
      for (let i = 0; i < 7; i++) s.rod(rail, 0.3, 10.8, [0, 0.9, -6 + i * 2], [0, 0, HALF]);
      for (const z of [-7.1, 7.1]) s.rod(rail, 0.33, 10.6, [0, 1.9, z], [0, 0, HALF]);
      // Already loaded, for whoever wonders what it is for.
      s.box(ivory, [5, 3.2, 5.6], [-1.9, 2.9, -2.9], undefined, 0.5);
      s.box(orange, [5.1, 0.5, 5.7], [-1.9, 3.5, -2.9], undefined, 0.2);
      s.rod(cloth(0x3f6076), 1.7, 8.6, [0.4, 2.9, 3.2], [0, 0, HALF], 0.4);
      s.box(paint(0x4f6d50), [3, 3, 3.4], [2.8, 2.8, -3.2], [0, 0.12, 0], 0.4);
      for (const z of [-4.4, -1.6])
        rope(
          s,
          [0xc97b4c, 0xe0a87c],
          0.24,
          (t) => [5.4 - t * 10.8, 2 + 2.75 * sin(t * PI) ** 0.42, z + 0.2 * sin(t * 6)],
          20,
          60,
        );
      rope(
        s,
        [0xc97b4c, 0xe0a87c],
        0.24,
        (t) => [1.6 - t * 2.4, 2.9 + 1.9 * sin(t * PI) ** 0.6 - 0.9, 0.9 + 4.6 * t],
        9,
        40,
      );
    },
  ],
  itm_cell_rack: [
    0.4,
    (s) => {
      s.box(slate, [12, 1.2, 5], [0, 0.9, 0], undefined, 0.35);
      for (let i = 0; i < 3; i++) cell(s, 0x7fe0d2, 1.75, 6.4, [(i - 1) * 3.8, 1.3, 0]);
      s.both(() => {
        s.box(ivory, [0.8, 6.6, 5], [6, 4, 0], undefined, 0.3);
        s.box(dark, [1.4, 0.6, 5.6], [6, 0.3, 0], undefined, 0.2);
        s.hose(orange, 0.32, [
          [6, 7.2, -1.5],
          [6, 8.5, -1.3],
          [6, 8.5, 1.3],
          [6, 7.2, 1.5],
        ]);
      });
      s.box(steel, [12, 0.7, 0.8], [0, 6.2, 2.2], undefined, 0.2);
      s.box(steel, [12, 0.7, 0.8], [0, 6.2, -2.2], undefined, 0.2);
      for (let i = 0; i < 2; i++)
        s.hose(copper, 0.24, [
          [(i - 1) * 3.8, 8.2, 0],
          [(i - 1) * 3.8 + 0.9, 9, 0.2],
          [(i - 1) * 3.8 + 2.9, 9, 0.2],
          [i * 3.8, 8.2, 0],
        ]);
      for (let i = 0; i < 3; i++)
        s.rod(light(0x8dffe6, 1.2), 0.24, 0.2, [(i - 1) * 3.8, 1, 2.52], [HALF, 0, 0]);
    },
  ],
  itm_deep_treads: [
    0.36,
    (s) => {
      s.group([0, 6, 0], [HALF - 0.15, 0.2, 0], 1, () => {
        s.lathe(
          rubber(0x2a3034),
          [
            [4, -2.1],
            [4.9, -2.3],
            [5.2, -1.2],
            [5.2, 1.2],
            [4.9, 2.3],
            [4, 2.1],
            [4, -2.1],
          ],
          undefined,
          undefined,
          60,
        );
        // Tall lugs of weightstone, and the cord that holds them.
        s.round(16, () => {
          s.group([0, 1.05, 5.5], [0, 0, 0.42], 1, () =>
            s.box(stone(0x7d828c, 0.6), [0.95, 2.6, 1.5], undefined, undefined, 0.24),
          );
          s.group([0, -1.05, 5.5], [0, 0, -0.42], 1, () =>
            s.box(stone(0x6c717b, 0.6), [0.95, 2.6, 1.5], undefined, undefined, 0.24),
          );
        });
        for (const y of [-1.7, 1.7]) s.coil(fibre(0xc97b4c), 5.32, 0.17, 0.35, 1.02, [0, y, 0]);
        s.round(
          16,
          () => {
            s.hose(fibre(0xc97b4c), 0.14, [
              [-0.8, 2, 5],
              [0, 0, 5.4],
              [0.8, -2, 5],
            ]);
          },
          0.2,
        );
        s.lathe(
          brushed(0x98a5ac),
          [
            [3.2, -1.8],
            [4.1, -1.8],
            [4.1, 1.8],
            [3.2, 1.8],
            [3.2, -1.8],
          ],
          undefined,
          undefined,
          48,
        );
        s.round(5, () => s.box(brushed(0xaab7c4), [1.1, 0.8, 3], [0, 0.8, 2], undefined, 0.24));
        s.rod(navy, 1.2, 3);
        s.rod(orange, 0.6, 3.3);
      });
      s.both(() => s.box(dark, [0.9, 1.1, 5], [3, 0.5, 0], [0, 0, 0.45], 0.3));
    },
  ],
  itm_sprung_arms: [
    0.42,
    (s) => {
      const arm = (z: number, tilt: number) =>
        s.group([0, 0, z], [0, 0, 0], 1, () => {
          s.group([-5.6, 6.4, 0], [0, 0, tilt], 1, () => {
            for (const w of [-1.1, 1.1])
              s.box(brushed(0xe3a03a, 0.35), [10.6, 1.5, 0.5], [5, 0, w], undefined, 0.3);
            for (const x of [2.6, 5.6]) s.rod(steel, 0.36, 2.4, [x, 0, 0], [HALF, 0, 0]);
            s.rod(navy, 1.35, 3.2, [0, 0, 0], [HALF, 0, 0]);
            s.rod(steel, 0.7, 3.8, [0, 0, 0], [HALF, 0, 0]);
            s.rod(navy, 1.5, 3, [10.2, 0, 0], [HALF, 0, 0]);
            s.ring(orange, 1.1, 0.16, [10.2, 0, 1.55], [HALF, 0, 0]);
            s.screw(chrome, 0.6, [10.2, 0, 1.6]);
          });
          // One spring round the damper, and a second inside it.
          s.group([-0.8, 6.8, 0], [0, 0, 0.42], 1, () => {
            s.coil(metal(0xd6dee2, 0.2), 1.25, 0.24, 5, 7);
            s.coil(orange, 0.78, 0.15, 5, 10);
            s.rod(chrome, 0.36, 7.4);
            for (const y of [-2.8, 2.8]) s.rod(slate, 1.5, 0.5, [0, y, 0]);
            s.rod(steel, 0.6, 1.8, [0, 3.9, 0], [HALF, 0, 0]);
          });
        });
      arm(2.4, -0.42);
      arm(-2.4, -0.42);
      s.box(slate, [2.8, 7.2, 8.6], [-6.4, 6, 0], undefined, 0.6);
      s.box(ivory, [0.4, 4, 5.6], [-4.95, 7.4, 0], undefined, 0.15);
      s.box(dark, [13, 0.8, 8.6], [-0.4, 0.4, 0], undefined, 0.3);
      s.box(slate, [2, 2.6, 7], [-6.4, 1.8, 0], undefined, 0.3);
    },
  ],
  itm_sun_film: [
    0.42,
    (s) => {
      s.group([0, 4.6, 0], [-0.7, 0, 0], 1, () => {
        const bow = (x: number) => 0.7 * cos((x / 7) * HALF);
        s.sheet(
          { ...gloss(0x243f86), rough: 0.1 },
          (u, v) => [(u - 0.5) * 14, (v - 0.5) * 9, bow((u - 0.5) * 14)],
          24,
          4,
          0.3,
        );
        for (let i = 0; i < 6; i++)
          for (let k = 0; k < 4; k++) {
            const x = (i - 2.5) * 2.24;
            const a = -sin((x / 7) * HALF) * 0.157;
            s.box(
              { ...gloss(k % 2 === i % 2 ? 0x3a5fc0 : 0x2f4fa6), rough: 0.14 },
              [2.1, 2.06, 0.1],
              [x, (k - 1.5) * 2.16, bow(x) + 0.18],
              [0, -a, 0],
              0.04,
            );
            s.box(chrome, [0.06, 2.1, 0.05], [x - 0.35, (k - 1.5) * 2.16, bow(x) + 0.25]);
            s.box(chrome, [0.06, 2.1, 0.05], [x + 0.35, (k - 1.5) * 2.16, bow(x) + 0.25]);
          }
        s.both(() => s.box(brushed(0xaab6bc), [0.5, 9.4, 0.8], [7.05, 0, 0], undefined, 0.15));
        for (const y of [-4.65, 4.65])
          s.sheet(
            brushed(0xaab6bc),
            (u, v) => [(u - 0.5) * 14.4, y + (v - 0.5) * 0.5, bow((u - 0.5) * 14)],
            20,
            2,
            0.8,
          );
        s.box(ivory, [5, 2.6, 1.3], [0, -1.6, -0.9], undefined, 0.35);
      });
      s.box(dark, [11, 0.8, 5.4], [0, 0.4, -0.4], undefined, 0.3);
      s.both(() => s.rod(steel, 0.34, 6, [5, 3.2, -2.6], [0.16, 0, 0]));
      s.hose(orange, 0.24, [
        [1.6, 2.6, -1.6],
        [3, 1.3, -2.8],
        [6.4, 0.9, -2],
        [7.6, 0.4, 0.6],
      ]);
    },
  ],
  itm_wading_pipe: [
    0.42,
    (s) => {
      s.box(slate, [5, 3.4, 4], [-1.4, 1.9, 0], undefined, 0.6);
      s.box(orange, [5.1, 0.5, 2.6], [-1.4, 2.6, 0], undefined, 0.2);
      s.hose(
        paint(0xe7dec3, 0.35),
        1.25,
        [
          [0.6, 1.9, 0],
          [2.4, 2.1, 0],
          [3.1, 3.6, 0],
          [3.1, 7, 0],
          [3.1, 11, 0],
          [3, 13.4, 0],
          [1.9, 14.7, 0],
          [0.2, 14.7, 0],
        ],
        undefined,
        undefined,
        false,
        7,
      );
      s.lathe(
        navy,
        [
          [1.1, 0],
          [1.7, 0.1],
          [1.9, 1.3],
          [1.5, 1.3],
          [1.1, 0.2],
          [1.1, 0],
        ],
        [0.6, 14.7, 0],
        [0, 0, HALF],
      );
      for (let i = 0; i < 5; i++) s.box(dark, [0.12, 0.2, 2.8], [-0.6, 13.6 + i * 0.55, 0]);
      for (const y of [5, 8.4, 11.4]) {
        s.ring(steel, 1.3, 0.24, [3.1, y, 0]);
        s.box(steel, [0.7, 0.8, 0.7], [3.1, y, 1.5], undefined, 0.16);
      }
      s.box(brushed(0x8c999f), [0.6, 9, 1.4], [4.7, 8.4, 0], undefined, 0.2);
      // Seals for the bearings, six of them.
      for (let i = 0; i < 6; i++)
        s.group([-5.8 + (i % 2) * 0.3, 0.45 + i * 0.62, 2.6], [0, 0, 0], 1, () => {
          s.ring(i % 2 ? rubber(0x1c262d) : gloss(0xffc46b), 1.6, 0.36);
        });
      s.rod(steel, 0.4, 5, [-5.7, 2.5, 2.6]);
      s.part('stand', () => s.box(dark, [12, 0.5, 6.4], [-0.6, 0.2, 0.6], undefined, 0.2));
    },
  ],
};

const manta: Models = {
  itm_soft_ducts: [
    0.4,
    (s) => {
      twins(s, ivory, () => {
        fan(
          s,
          { duct: paint(0x5e8f4a, 0.5), lip: ivory, blade: steel, blades: 4, lean: 0.2, long: 4 },
          () => {
            // Lined with weed, in tufts.
            s.round(26, () => {
              for (const y of [1.3, 0, -1.2])
                s.lathe(
                  fibre(s.chance() > 0.5 ? 0x7fbf5a : 0x4f8a40),
                  [
                    [0, -0.5],
                    [0.55, -0.3],
                    [0.66, 0.1],
                    [0.4, 0.45],
                    [0, 0.55],
                  ],
                  [0, y + s.chance(-0.2, 0.2), 4.05],
                  undefined,
                  9,
                );
            });
            rope(
              s,
              [0xc97b4c, 0xe0a87c],
              0.3,
              (t) => [cos(t * TAU) * 4.45, 2.15, sin(t * TAU) * 4.45],
              24,
              120,
            );
          },
        );
      });
    },
  ],
  itm_wide_lamps: [
    0.42,
    (s) => {
      s.both(() => {
        lampHead(s, ivory, steel, 0xffe9a8, 3.6, [4.6, 5, 0], [-0.08, 0.16, 0]);
        s.box(ivory, [1, 4.2, 1.6], [1.3, 4.6, -1.4], undefined, 0.35);
        for (let i = 0; i < 4; i++)
          s.box(
            slate,
            [4.2 - i * 0.5, 0.3, 0.4],
            [4.6, 7.2 - i * 0.6, -2.4 - i * 0.55],
            undefined,
            0.1,
          );
      });
      s.box(slate, [3, 5, 2.6], [0, 4.4, -1.6], undefined, 0.6);
      s.box(orange, [1.2, 5.1, 2.7], [0, 4.4, -1.6], undefined, 0.3);
      s.box(dark, [8.4, 0.9, 4], [0, 0.45, -0.8], undefined, 0.35);
      s.box(slate, [2.4, 2, 1.8], [0, 1.6, -1.4], undefined, 0.3);
    },
  ],
  itm_cargo_pod: [
    0.42,
    (s) => {
      s.group([0, 4.2, 0], [0, 0.3, HALF], 1, () => {
        s.lathe(
          ivory,
          [
            [0, -8],
            [0.9, -7.8],
            [2.2, -6.6],
            [3, -4.6],
            [3.2, -2],
            [3.2, 2.4],
            [2.8, 5],
            [1.8, 7],
            [0.7, 7.9],
            [0, 8],
          ],
          undefined,
          undefined,
          48,
        );
        for (const y of [-3.6, 3.4]) s.ring(navy, 3.16, 0.3, [0, y, 0]);
        s.lathe(
          orange,
          [
            [3.18, -0.9],
            [3.3, -0.9],
            [3.3, 0.9],
            [3.18, 0.9],
          ],
          undefined,
          undefined,
          48,
        );
      });
      s.group([0, 4.2, 0], [0, 0.3, 0], 1, () => {
        // A door in its side with two catches, and the rail that it hangs from.
        s.sheet(
          paint(0xd8cda9, 0.4),
          (u, v) => {
            const a = -0.35 + v * 1;
            return [-2.6 + u * 5.2, sin(a) * 3.36, cos(a) * 3.36];
          },
          10,
          10,
          0.24,
        );
        s.both(() => s.box(steel, [0.8, 1.2, 0.4], [1.8, 2.05, 2.75], [-0.62, 0, 0], 0.12));
        s.box(dark, [1.8, 0.4, 0.4], [0, 0.4, 3.5], undefined, 0.15);
        for (const x of [-2.9, 2.9]) {
          s.box(steel, [1.1, 2.4, 1.6], [x, 3.6, 0], undefined, 0.3);
          s.screw(chrome, 0.3, [x, 3.9, 0.82]);
        }
        s.box(brushed(0x8c999f), [9.4, 0.8, 1.9], [0, 4.9, 0], undefined, 0.25);
        s.round(
          4,
          () => s.sheet(navy, (u, v) => [6.2 + v * 2.2, 0, 1.2 + u * (2.4 - 0.9 * v)], 4, 4, 0.2),
          0,
        );
        for (const x of [-4.2, 4.2]) s.box(dark, [1, 1.6, 5.4], [x, -3.5, 0], undefined, 0.35);
      });
    },
  ],
  itm_lacquered_hull: [
    0.4,
    (s) => {
      // Four coats, each let show under the next.
      s.group([0, 4.8, 0], [-0.35, 0, 0], 1, () => {
        for (const [i, tint] of [0xd9cfb6, 0x4f9a78, 0x74c49c, 0xa4ecc8].entries())
          s.sheet(
            i ? { ...gloss(tint), rough: 0.05 } : paint(tint),
            (u, v) => {
              const x =
                -6.6 +
                i * 2 +
                0.5 * sin(v * 7 + i) * Number(i > 0) +
                u * (13.2 - i * 2 - 0.5 * sin(v * 7 + i) * Number(i > 0));
              const y = (v - 0.5) * (9.4 - i * 0.2);
              return [x, y, 1.6 * (1 - (x / 9) ** 2 - (y / 9) ** 2) + i * 0.24];
            },
            26,
            20,
            0.24,
          );
        for (let i = 0; i < 40; i++) {
          const [x, y] = [s.chance(0.6, 6.2), s.chance(-4.2, 4.2)];
          s.ball(metal(0xf2fff8, 0.1), 0.07, [
            x,
            y,
            1.6 * (1 - (x / 9) ** 2 - (y / 9) ** 2) + 0.86,
          ]);
        }
      });
      s.part('stand', () => {
        s.box(dark, [9, 0.9, 4], [0, 0.45, 0.4], undefined, 0.35);
        s.both(() => s.rod(steel, 0.35, 5.4, [3.8, 2.8, -2.2], [0.1, 0, 0]));
      });
    },
  ],
  itm_long_cell: [
    0.38,
    (s) => {
      // Lying cells, one on two, in a rack that goes beside the seat.
      const lie = (y: number, z: number) =>
        s.group([-5.4, y, z], [0, 0, -HALF], 1, () => {
          s.group([0, 0, 0], [0, 0, 0], 1, () => {
            cell(s, 0x5fd0ff, 1.7, 10.6, [0, 0, 0]);
          });
        });
      lie(2.8, -2);
      lie(2.8, 2);
      lie(6, 0);
      for (const x of [-4.6, 0, 4.6]) {
        s.slab(
          ivory,
          [
            [-4.6, 0.6, 0.4],
            [4.6, 0.6, 0.4],
            [4.6, 3.4, 1.4],
            [2, 8, 1.6],
            [-2, 8, 1.6],
            [-4.6, 3.4, 1.4],
          ],
          0.7,
          [x, 0.2, 0],
          [0, HALF, 0],
          0.16,
          [
            [2, 2.6, 1.72],
            [-2, 2.6, 1.72],
            [0, 5.8, 1.72],
          ],
        );
      }
      s.box(slate, [11.6, 0.8, 9.6], [0, 0.4, 0], undefined, 0.3);
      s.hose(orange, 0.34, [
        [-3.4, 8.1, 0],
        [-3.2, 9.4, 0],
        [3.2, 9.4, 0],
        [3.4, 8.1, 0],
      ]);
    },
  ],
  itm_storm_cell: [
    0.38,
    (s) => {
      s.box(navy, [10.6, 1.4, 6.6], [0, 0.7, 0], undefined, 0.4);
      s.both(() => {
        s.group([2.7, 1.4, 0], [0, 0, 0], 1, () => {
          cell(s, 0x7fe0d2, 1.7, 7.6, [0, 0, 0]);
          s.coil(copper, 2.25, 0.27, 5, 8, [0, 3.8, 0]);
          s.rod(gloss(0x3f8f88), 2.5, 0.5, [0, 0.7, 0]);
          s.rod(gloss(0x3f8f88), 2.5, 0.5, [0, 6.9, 0]);
        });
      });
      // What jumps from one to the other.
      s.hose(
        light(0xbafff2, 1.5),
        0.11,
        [
          [-2.4, 9.8, 0],
          [-1.6, 10.3, 0.3],
          [-1.1, 9.7, -0.2],
          [-0.4, 10.4, 0.2],
          [0.3, 9.8, -0.1],
          [0.9, 10.4, 0.3],
          [1.6, 9.9, 0],
          [2.4, 9.8, 0],
        ],
        undefined,
        undefined,
        false,
        1,
      );
      s.box(ivory, [3, 0.9, 0.2], [0, 0.8, 3.3], undefined, 0.08);
      s.box(orange, [10.7, 0.3, 6.7], [0, 1.3, 0], undefined, 0.1);
      s.both(() => s.box(steel, [0.7, 2.2, 5], [5.4, 1.4, 0], undefined, 0.2));
    },
  ],
  itm_hull_armour: [
    0.4,
    (s) => {
      // A nose cap with two plates that lap behind it.
      const heavy = (r: number, from: number, to: number, z: number, tint: number, thick: number) =>
        s.sheet(
          metal(tint, 0.42),
          (u, v) => {
            const a = 0.06 * PI + u * PI * 0.88;
            const b = from + v * (to - from);
            return [cos(a) * r * sin(b) * 1.25, 0.6 + sin(a) * r * sin(b), z + cos(b) * r];
          },
          30,
          12,
          thick,
        );
      heavy(6, 0.05, 0.95, 0, 0x77709a, 0.95);
      heavy(6.7, 0.86, 1.3, -0.7, 0x625c82, 0.95);
      heavy(7.3, 1.2, 1.62, -1.2, 0x524d6e, 0.95);
      for (const [r, b, z] of [
        [6, 0.8, 0],
        [6.7, 1.2, -0.7],
        [7.3, 1.52, -1.2],
      ] as const)
        for (let i = 0; i < 9; i++) {
          const a = 0.11 * PI + (i / 8) * PI * 0.78;
          s.ball(steel, 0.3, [
            cos(a) * (r + 0.5) * sin(b) * 1.25,
            0.6 + sin(a) * (r + 0.5) * sin(b),
            z + cos(b) * (r + 0.5),
          ]);
        }
      // A stripe that says keep clear.
      for (let i = 0; i < 9; i++)
        s.sheet(
          paint(i % 2 ? 0x1c262d : 0xf0a02c),
          (u, v) => {
            const a = 0.24 * PI + ((i + u) / 9) * PI * 0.52;
            const b = 0.46 + v * 0.13;
            return [cos(a) * 6.52 * sin(b) * 1.25, 0.6 + sin(a) * 6.52 * sin(b), cos(b) * 6.52];
          },
          3,
          2,
          0.08,
        );
      s.box(dark, [13, 0.6, 9], [0, 0.3, 1], undefined, 0.24);
    },
  ],
  itm_pressure_frame: [
    0.4,
    (s) => {
      s.group([0, 5.6, 0], [0, 0.35, 0], 1, () => {
        for (let i = 0; i < 4; i++) {
          const z = (i - 1.5) * 3.2;
          const r = 5.4 - abs(i - 1.5) * 0.35;
          hoop(s, brushed(0xc08a5a, 0.4), r, 1.3, 0.35, z, 1.5);
          hoop(s, brushed(0x9a6a42, 0.45), r - 0.45, 0.4, 0.8, z, 1.5);
          for (let k = 0; k < 7; k++)
            onHoop(s, r + 0.2, -0.65 + k * 0.74, z, () => s.rod(steel, 0.24, 0.3));
        }
        for (const a of [-0.4, HALF - 0.8, HALF, HALF + 0.8, PI + 0.4])
          onHoop(s, 5.35, a, 0, () => s.box(ivory, [1, 0.6, 11.4], undefined, undefined, 0.2));
        s.both(() => s.box(slate, [2.4, 0.9, 11.8], [2.9, -5, 0], undefined, 0.3));
      });
    },
  ],
  itm_race_fans: [
    0.42,
    (s) => {
      twins(s, navy, (side) => {
        fan(
          s,
          {
            duct: brushed(0xb9c4c9, 0.25),
            lip: orange,
            blade: metal(0xe3e9eb, 0.2),
            blades: 9,
            lean: 1.5 * side,
            long: 2.6,
          },
          () => {
            s.round(
              3,
              () =>
                s.sheet(
                  orange,
                  (u, v) => [(u - 0.5) * 0.3, -1 + u * 2.2, 4.8 + v * 1.5 * u],
                  3,
                  3,
                  0.2,
                ),
              0.8,
            );
          },
        );
      });
    },
  ],
  itm_sounder: [
    0.36,
    (s) => {
      s.rod(navy, [3.4, 2.9], 1.6, [0, 0.8, 0], undefined, 0.4);
      s.ring(orange, 3.2, 0.16, [0, 1.35, 0]);
      s.rod(steel, 0.8, 2, [0, 2.4, 0]);
      s.group([0, 5.6, 0], [0.62, 0, 0], 1, () => {
        s.lathe(
          ivory,
          [
            [0, -2.4],
            [1.4, -2.3],
            [1.7, -1.4],
            [3.4, -0.5],
            [5.2, 1.2],
            [5.5, 1.8],
            [5.1, 1.7],
            [3.3, 0.1],
            [1.4, -0.7],
            [0, -0.9],
          ],
          undefined,
          undefined,
          60,
        );
        // Rings that sound one after another from the middle out.
        for (let i = 0; i < 5; i++)
          s.ring(i % 2 ? gloss(0x2f7f78) : light(0x79f2dc, 0.55), 1.2 + i * 0.86, 0.2, [
            0,
            -0.55 + (i * 0.66) ** 1.5 * 0.42,
            0,
          ]);
        s.round(6, () => s.box(steel, [0.2, 0.3, 4.4], [0, 0.55, 2.7], [-0.38, 0, 0], 0.07));
        s.rod(chrome, 0.24, 3.6, [0, 1, 0]);
        s.ball(light(0xb8fff0, 1.3), 0.6, [0, 2.9, 0]);
        s.round(12, () => s.box(navy, [0.5, 0.6, 0.6], [0, 1.6, 5.3], undefined, 0.15));
      });
      s.hose(dark, 0.3, [
        [1.4, 3.6, -1.6],
        [2.8, 2.6, -2.8],
        [3.6, 0.8, -2.6],
        [4.6, 0.4, -1.4],
      ]);
    },
  ],
  itm_hull_scanner: [
    0.4,
    (s) => {
      // The collar that is bolted to the hull stands on the bed, so it is printed upside down.
      s.rod(navy, [4.6, 4.2], 1.9, [0, 0.95, 0], undefined, 0.35);
      s.ring(orange, 4.25, 0.24, [0, 1.95, 0]);
      s.round(8, () => s.screw(steel, 0.32, [0, 0.95, 4.42]));
      s.rod(slate, [3.3, 3.6], 1, [0, 2.4, 0], undefined, 0.3);
      s.rod(steel, 1.1, 1.6, [0, 3.2, 0]);
      s.group([0, 5.2, 0], [0, 0.45, 0], 1, () => {
        // Two arms with a light inside each, as on the scanner that is held in a hand.
        const bow = (t: number): Pair => {
          const [r, arm] = [4, 3.1];
          const run = t * (PI * r + 2 * arm);
          if (run < arm) return [-r, arm - run];
          if (run > PI * r + arm) return [r, run - PI * r - arm];
          const a = (run - arm) / r;
          return [-r * cos(a), -r * sin(a)];
        };
        const line = (from: number, to: number, r: number): Triple[] =>
          Array.from({ length: 15 }, (_, i) => {
            const [x, z] = bow(from + ((to - from) * i) / 14);
            const away = Math.hypot(x, min(z, 0));
            return [(x * (away - r)) / away, 0, z < 0 ? (z * (away - r)) / away : z];
          });
        s.group([0, 0, 0], [0, 0, 0], [1, 1.45, 1], () => {
          s.hose(ivory, 0.86, line(0, 1, 0), undefined, undefined, false, 4);
        });
        for (const [from, to] of [
          [0.02, 0.17],
          [0.83, 0.98],
        ] as const)
          s.hose(light(0x7dffe4, 1.1), 0.22, line(from, to, 0.82));
        s.both(() => {
          s.ball(orange, [1.02, 1.42, 1.3], [4, 0, 3.2]);
          s.rod(steel, 0.5, 1.8, [2.9, 0, 0], [0, 0, HALF]);
          s.screw(chrome, 0.5, [4.82, 0, 0], [0, HALF, 0]);
        });
        s.group([0, 0, 0], [-0.12, 0, 0], 1, () => {
          s.ball(gloss(0x17222d), 2.5);
          s.group([0, 0, 0], [HALF, 0, 0], 1, () => {
            s.lathe(slate, [
              [1.9, 1.5],
              [2.1, 1.7],
              [1.72, 3.2],
              [1.5, 3.3],
              [1.45, 2.6],
            ]);
            s.ring(chrome, 1.62, 0.2, [0, 3.25, 0]);
            s.lathe(ivory, [
              [0, -2.75],
              [1.5, -2.6],
              [2.3, -1.6],
              [2.55, -0.9],
              [2.35, -0.8],
            ]);
            s.ball(light(0x7dffe4, 0.9), [1.1, 0.5, 1.1], [0, 2.6, 0]);
            s.lathe(glass(0x9ffbe9, 0.04), [
              [1.45, 3.1],
              [0.9, 3.45],
              [0, 3.6],
            ]);
          });
        });
      });
    },
  ],
  itm_timed_fans: [
    0.42,
    (s) => {
      twins(s, paint(0x4a3f73), (side) => {
        fan(
          s,
          {
            duct: paint(0xcdbdf0, 0.3),
            lip: gold,
            blade: gloss(0x8f78c8),
            blades: 6,
            lean: 0.8 * side,
            long: 3,
          },
          () => {
            // The marks that keep it in step with the other one.
            s.round(24, (_a, i) =>
              s.box(
                i % 6 ? gold : orange,
                [0.18, 0.3, i % 6 ? 0.4 : 0.8],
                [0, 1.6, 4.45],
                undefined,
                0.05,
              ),
            );
            s.ring(light(0xc9b3ff, 1), 1.02, 0.1, [0, 1.1, 0]);
          },
        );
      });
      s.group([0, 7.6, 1.2], [0.75, 0, 0], 1, () => {
        s.ring(gloss(0xb9a5ea), 1.1, 0.3);
        s.ring(gold, 1.42, 0.1);
      });
    },
  ],
  itm_trench_frame: [
    0.4,
    (s) => {
      s.group([0, 5.8, 0], [0, 0.35, 0], 1, () => {
        for (let i = 0; i < 5; i++) {
          const z = (i - 2) * 2.7;
          const r = 5.6 - (i - 2) ** 2 * 0.16;
          hoop(s, stone(0x46558f, 0.45), r, 1.1, 0.9, z, 1.2);
          // Heat tile between the ribs, a row of them.
          if (i < 4)
            for (let k = 0; k < 9; k++)
              onHoop(s, 5.35, -0.75 + k * 0.58, z + 1.35, () =>
                s.box(
                  stone(k % 2 ? 0xd8a184 : 0xc88f70, 0.6),
                  [2.8, 0.5, 1.3],
                  undefined,
                  undefined,
                  0.16,
                ),
              );
        }
        s.both(() => {
          s.box(iron, [2, 1.2, 13], [3, -4.9, 0], undefined, 0.35);
          s.box(orange, [0.6, 0.3, 11], [3, -4.2, 0], undefined, 0.1);
        });
      });
    },
  ],
  itm_draught_frame: [
    0.42,
    (s) => {
      s.group([0, 5.8, 0], [0, 0.35, 0], 1, () => {
        // Ribs of clear spar that all lean one way, laced to rails of wood.
        for (let i = 0; i < 7; i++) {
          const z = (i - 3) * 1.9;
          s.hose(
            { ...gloss(0xa8def2), rough: 0.08 },
            0.42,
            Array.from({ length: 19 }, (_, k): Triple => {
              const a = -0.95 + (k / 18) * (PI + 1.9);
              return [cos(a) * 5.4, sin(a) * 5.4, z + 1.9 * sin(a) - 0.6];
            }),
            undefined,
            undefined,
            false,
            3,
          );
        }
        for (const a of [-0.55, 0.35, HALF, PI - 0.35, PI + 0.55])
          onHoop(s, 5.1, a, 1.4 * sin(a) - 0.5, () => {
            s.box(fibre(0x8d6a45), [0.95, 0.8, 13.6], undefined, undefined, 0.3);
            for (let i = 0; i < 7; i++)
              s.ring(cloth(0xefe3c4), 0.62, 0.16, [0, 0.25, (i - 3) * 1.9], [HALF, 0, 0]);
          });
        s.both(() => s.box(gloss(0xb8324c), [1.3, 0.8, 13], [2.5, -5, -0.6], undefined, 0.3));
      });
    },
  ],
  itm_pearl_cell: [
    0.36,
    (s) => {
      s.lathe(
        paint(0xd6e0fa, 0.25),
        [
          [0, 0],
          [4.2, 0],
          [4.6, 0.5],
          [4.2, 1.8],
          [3, 2.2],
          [0, 2.2],
        ],
        undefined,
        undefined,
        48,
      );
      s.ring(gold, 4.45, 0.2, [0, 0.7, 0]);
      s.round(6, () =>
        s.box(light(0xcfdcff, 1), [1.1, 0.26, 0.2], [0, 1.25, 4.4], [-0.3, 0, 0], 0.08),
      );
      pearl(s, 2.5, [0, 2, 0]);
      s.round(3, () => {
        s.hose(gold, 0.26, [
          [0, 1.6, 4],
          [0, 4, 4.9],
          [0, 7, 4.2],
          [0, 9, 2.4],
          [0, 9.7, 0],
        ]);
      });
      s.rod(gold, 0.9, 0.7, [0, 9.8, 0]);
      s.ring(copper, 0.65, 0.16, [0, 10.7, 0], [HALF, 0, 0]);
    },
  ],
  itm_still_frame: [
    0.42,
    (s) => {
      s.group([0, 5.6, 0], [0, 0.35, 0], 1, () => {
        // Plates of peacock ore that close it all round, with salt in every joint.
        const tints = [0x3fb4ae, 0x3f86c8, 0x6a58c0, 0x4cc4a0, 0x2f9a9a];
        for (let row = 0; row < 5; row++)
          for (let k = 0; k < 9; k++) {
            const a = -0.72 + ((k + (row % 2) * 0.5) / 8.6) * (PI + 1.45);
            onHoop(s, 5.4, a, (row - 2) * 2.7, () =>
              s.slab(
                brushed(tints[(k * 2 + row) % 5] ?? 0, 0.2),
                many(6, 1.62, 0.2),
                0.6,
                [0, 0, 0],
                [HALF, 0, 0],
                0.18,
              ),
            );
          }
        hoop(s, { ...gloss(0xf3cfc6), rough: 0.45 }, 5.05, 13.4, 0.5, 0, 1.5);
        for (const z of [-6.8, 6.8]) hoop(s, brushed(0x2f8f8c, 0.3), 5.4, 0.9, 1.3, z, 1.4);
        s.both(() => s.box(fibre(0x8d6a45), [2.2, 1.1, 14], [3, -4.7, 0], undefined, 0.35));
      });
    },
  ],
};

/** The sphere that somebody sits in, for what goes round it. */
const canopy = (s: Smith, r: number, y: number) => {
  s.ball(glass(0x9fd0dc, 0.04), r, [0, y, 0]);
  s.lathe(
    slate,
    [
      [0, -r * 0.98],
      [r * 0.5, -r * 0.87],
      [r * 0.82, -r * 0.6],
      [r * 0.7, -r * 0.6],
      [0, -r * 0.7],
    ],
    [0, y, 0],
  );
};
const atlas: Models = {
  itm_lamp_crown: [
    0.4,
    (s) => {
      s.ring(slate, 5.6, 0.62, [0, 3, 0]);
      s.ring(orange, 5.6, 0.2, [0, 3.62, 0]);
      s.round(
        6,
        (_a, i) => {
          lampHead(s, ivory, brass, 0xffd98a, 1.75, [0, 3.2, 6], [-0.16, 0, 0]);
          s.box(slate, [1, 1.4, 1.6], [0, 3, 4.6], undefined, 0.3);
          if (i % 2) s.box(steel, [0.9, 3, 0.7], [0, 1.4, 4.8], [0.14, 0, 0], 0.2);
        },
        0,
      );
      s.ball(glass(0x9fd0dc, 0.04), [4.6, 3.4, 4.6], [0, 2.2, 0]);
      s.round(
        4,
        () =>
          s.hose(copper, 0.16, [
            [0.6, 3.7, 5.2],
            [1.8, 4.2, 5],
            [3.2, 3.8, 4.4],
          ]),
        0.2,
      );
      s.ring(dark, 5, 0.5, [0, 0.4, 0]);
    },
  ],
  itm_second_basket: [
    0.4,
    (s) => {
      const iron_ = brushed(0x9a9170, 0.45);
      for (const y of [0.9, 3.4, 6])
        for (const side of [-1, 1]) {
          s.rod(iron_, y > 5 ? 0.42 : 0.28, 12.4, [0, y, side * 3.9], [0, 0, HALF]);
          s.rod(iron_, y > 5 ? 0.42 : 0.28, 7.8, [side * 6.2, y, 0], [HALF, 0, 0]);
        }
      for (let i = 0; i < 9; i++)
        for (const side of [-1, 1]) s.rod(iron_, 0.2, 5.4, [-5.6 + i * 1.4, 3.4, side * 3.9]);
      for (let i = 0; i < 5; i++)
        for (const side of [-1, 1]) s.rod(iron_, 0.2, 5.4, [side * 6.2, 3.4, -2.8 + i * 1.4]);
      for (let i = 0; i < 9; i++)
        s.box(iron_, [0.9, 0.3, 7.6], [-5.4 + i * 1.35, 0.7, 0], undefined, 0.1);
      for (const x of [-6.2, 6.2])
        for (const z of [-3.9, 3.9]) {
          s.box(orange, [1.1, 1.3, 1.1], [x, 6, z], undefined, 0.3);
          s.box(dark, [1.2, 1.2, 1.2], [x, 0.7, z], undefined, 0.3);
        }
      // Lashed to its rails with cord.
      for (const x of [-3.5, 3.5]) {
        for (let i = 0; i < 4; i++)
          s.ring(
            fibre(i % 2 ? 0xc97b4c : 0xdb9a6c),
            0.68,
            0.2,
            [x - 0.6 + i * 0.4, 6, 3.9],
            [0, 0, HALF],
          );
        rope(
          s,
          [0xc97b4c, 0xe0a87c],
          0.24,
          (t) => [x + 0.7 * t, 5.6 - t * 3.6, 4.2 + 0.7 * sin(t * PI)],
          6,
          34,
        );
      }
      s.box(slate, [4.6, 3.4, 4.6], [-2.4, 2.6, 0], [0, 0.2, 0], 0.5);
      s.box(ivory, [4.7, 0.6, 4.7], [-2.4, 3.9, 0], [0, 0.2, 0], 0.2);
      s.ball(stone(0x77705f), [2, 1.5, 1.7], [3, 2.1, 0.6]);
      s.ball(stone(0x59606b), [1.4, 1.1, 1.3], [3.8, 1.9, -1.8]);
      s.both(() => s.box(brushed(0x8c999f), [0.7, 0.7, 11], [4.4, 6.2, 0], undefined, 0.2));
    },
  ],
  itm_twin_jets: [
    0.38,
    (s) => {
      s.box(ivory, [9, 4.4, 5], [0, 9.6, -0.6], undefined, 1.3);
      s.box(orange, [9.1, 0.6, 5.1], [0, 10.4, -0.6], undefined, 0.24);
      s.box(slate, [3, 3, 1], [0, 9.4, 2], undefined, 0.4);
      for (let i = 0; i < 4; i++) s.box(dark, [2.2, 0.26, 0.2], [0, 8.6 + i * 0.5, 2.5]);
      s.both(() => {
        s.lathe(
          brushed(0x8fb9c9, 0.3),
          [
            [1.3, 0],
            [1.9, 0],
            [1.75, 1.8],
            [1.2, 3.6],
            [1.3, 5],
            [2, 6.2],
            [2.1, 7.6],
            [0, 7.6],
          ].map(([a = 0, b = 0]): Pair => [a * 1.25, b + 0.9]),
          [2.7, 0, 0],
          undefined,
          48,
        );
        s.lathe(
          stone(0x2f2a28),
          [
            [1.2, 0],
            [0.9, 2.6],
            [0, 3],
          ].map(([a = 0, b = 0]): Pair => [a * 1.25, b + 0.95]),
          [2.7, 0, 0],
        );
        for (const [y, r] of [
          [1.4, 2.4],
          [2.6, 2.05],
          [3.7, 1.7],
        ] as const)
          s.ring(steel, r, 0.2, [2.7, y, 0]);
        s.round(1, () => {
          for (let i = 0; i < 14; i++) {
            const a = (i / 14) * TAU;
            s.box(
              stone(0xd8a184, 0.6),
              [0.7, 1, 0.3],
              [2.7 + cos(a) * 2.4, 6.6, sin(a) * 2.4],
              [0, HALF - a, 0],
              0.1,
            );
          }
        });
        s.hose(copper, 0.26, [
          [4.4, 9.4, 1.6],
          [5.6, 8, 1.8],
          [5.3, 5.8, 1.4],
          [4.2, 5, 0.9],
        ]);
        s.rod(light(0x8fe6ff, 0.9), 0.9, 0.2, [2.7, 1.5, 0]);
      });
      s.part('stand', () => s.box(dark, [10, 0.7, 5.4], [0, 0.35, 0], undefined, 0.3));
    },
  ],
  itm_deep_frame: [
    0.4,
    (s) => {
      canopy(s, 4.1, 5.8);
      s.group([0, 5.8, 0], [0, 0.3, 0], 1, () => {
        hoop(s, metal(0x77709a, 0.4), 4.6, 1.5, 0.7, 0, 0.9);
        hoop(s, metal(0x5f597e, 0.4), 5.7, 2.2, 0.7, 0, 0.9);
        for (let k = 0; k < 9; k++)
          onHoop(s, 5.15, -0.95 + k * 0.63, 0, () => {
            s.box(paint(k % 2 ? 0xf0a02c : 0x2a3338), [0.7, 0.9, 1.5], undefined, undefined, 0.15);
          });
        // The load goes round the glass and down the back.
        for (const a of [HALF - 0.75, HALF, HALF + 0.75])
          s.hose(metal(0x8a84aa, 0.35), 0.5, [
            [cos(a) * 5.7, sin(a) * 5.7, -0.8],
            [cos(a) * 5.2, sin(a) * 4.6, -3.2],
            [cos(a) * 3.6, sin(a) * 2, -5],
            [cos(a) * 2.4, -2.8, -5.2],
            [cos(a) * 2.2, -5, -4.4],
          ]);
        s.box(metal(0x5f597e, 0.4), [5.4, 1.4, 3], [0, -5, -4], undefined, 0.4);
      });
      s.box(dark, [9, 0.8, 7], [0, 0.4, -0.6], [0, 0.3, 0], 0.3);
    },
  ],
  itm_heavy_cutter: [
    0.42,
    (s) => {
      s.group([0, 5.8, 0], [0, 0.5, 0], 1, () => {
        s.group([0, 0, 0], [HALF, 0, 0], 1, () => {
          // Its crown looks to the front.
          s.lathe(
            brushed(0xc9531f, 0.35),
            [
              [2.6, 1.6],
              [5, 1.8],
              [5.4, 2.6],
              [5.4, 4.6],
              [4.7, 5.2],
              [3.4, 5],
              [2.6, 1.6],
            ],
            undefined,
            undefined,
            60,
          );
          s.round(14, (_a, i) => {
            s.lathe(
              { ...gloss(i % 2 ? 0x46579a : 0x2f3c74), rough: 0.08 },
              [
                [0, 0],
                [0.85, 0],
                [0.7, 1.2],
                [0, 2.6],
              ],
              [0, 4.6, 4.5],
              [0.22, 0, 0],
              6,
            );
            s.box(iron, [1.3, 1.3, 0.8], [0, 4.2, 5.4], undefined, 0.24);
          });
          s.round(
            7,
            () =>
              s.lathe(
                { ...gloss(0x5a6ab4), rough: 0.08 },
                [
                  [0, 0],
                  [0.6, 0],
                  [0, 1.7],
                ],
                [0, 4.4, 2.6],
                [-0.3, 0, 0],
                6,
              ),
            0.2,
          );
          s.rod(iron, 1.7, 3.4, [0, 3.4, 0]);
          s.lathe(brushed(0x8c999f), [
            [0, 6.6],
            [1.1, 5.4],
            [1.4, 4.6],
            [0, 4.6],
          ]);
          s.rod(slate, [3.6, 3.2], 4.4, [0, -0.6, 0], undefined, 0.5);
          for (let i = 0; i < 4; i++) s.ring(steel, 3.5, 0.22, [0, -2.2 + i, 0]);
          s.rod(navy, 2.5, 2.4, [0, -3.8, 0], undefined, 0.4);
        });
        s.box(orange, [2.4, 1.2, 3.4], [0, 3.7, -0.8], undefined, 0.35);
        s.both(() =>
          s.hose(dark, 0.36, [
            [2.4, 2, -3.6],
            [3.8, 2.8, -2],
            [4.2, 1.4, 0],
            [3.3, 0.6, 0.8],
          ]),
        );
      });
      s.box(dark, [8, 0.9, 7], [0, 0.45, -0.8], [0, 0.5, 0], 0.35);
      s.box(slate, [3, 2.4, 3.6], [-0.4, 1.7, -0.9], [0, 0.5, 0], 0.4);
    },
  ],
  itm_draught_brace: [
    0.42,
    (s) => {
      canopy(s, 3.6, 9.2);
      s.group([0, 9.2, 0], [0, 0.25, 0], 1, () => {
        s.ring(brushed(0xb8324c, 0.35), 4.7, 0.85, undefined, [HALF, 0, 0]);
        s.round(1, () => {
          for (let i = 0; i < 26; i++) {
            const a = (i / 26) * TAU;
            s.lathe(
              gloss(i % 2 ? 0xd8405c : 0x8f1f36),
              [
                [0, -0.5],
                [0.52, 0],
                [0, 0.5],
              ],
              [cos(a) * 4.75, sin(a) * 4.75, 0.72],
              [HALF, 0, 0],
              6,
            );
          }
        });
      });
      // Spars down both legs, that lean as it does.
      s.both(() => {
        for (let i = 0; i < 3; i++)
          s.hose({ ...gloss(0xa8def2), rough: 0.08 }, 0.36, [
            [3.6 + i * 0.6, 6 - i * 0.4, 1 - i],
            [4.6 + i * 0.4, 3.8, 1.5 - i * 1.3],
            [4.1 + i * 0.35, 1.4, 1.2 - i * 1.1],
          ]);
        s.lathe(
          metal(0x6f6a86, 0.4),
          [
            [1.4, -0.6],
            [1.9, -0.6],
            [1.9, 0.6],
            [1.4, 0.6],
          ],
          [4.5, 4, 0.1],
          [0, 0, 0.08],
        );
        s.lathe(
          metal(0x6f6a86, 0.4),
          [
            [1.5, -0.6],
            [2, -0.6],
            [2, 0.6],
            [1.5, 0.6],
          ],
          [4.4, 1.9, 0.1],
          [0, 0, 0.02],
        );
        s.box(slate, [3.8, 1.2, 5.4], [4.4, 0.6, 0.4], undefined, 0.45);
        rope(s, [0xe6cf96, 0xc9ad72], 0.24, (t) => [3 + 3 * t, 5.2 - 0.6 * t, 2 - t * 3.4], 10, 40);
      });
    },
  ],
  itm_pearl_bank: [
    0.42,
    (s) => {
      s.box(brushed(0x8d8468, 0.45), [15, 1.4, 5.6], [0, 0.9, 0], undefined, 0.5);
      for (let i = 0; i < 3; i++) {
        s.lathe(
          copper,
          [
            [1.7, 0],
            [2.2, 0],
            [2.3, 0.7],
            [1.8, 0.8],
          ],
          [(i - 1) * 4.7, 1.5, 0],
        );
        pearl(s, 1.5, [(i - 1) * 4.7, 1.8, 0]);
      }
      s.both(() => {
        s.box(brushed(0x8d8468, 0.45), [1, 5.6, 5.8], [7.4, 3.4, 0], undefined, 0.4);
        s.box(navy, [0.4, 2, 3], [7.95, 3.6, 0], undefined, 0.15);
        s.box(dark, [2, 0.5, 6], [6, 0.25, 0], undefined, 0.2);
      });
      for (const z of [-2.5, 2.5]) s.rod(copper, 0.3, 14.6, [0, 5.6, z], [0, 0, HALF]);
      for (let i = 0; i < 3; i++)
        s.box(light(0xffd9d0, 1), [1.6, 0.3, 0.1], [(i - 1) * 4.7, 0.95, 2.82]);
      s.both(() =>
        s.hose(orange, 0.34, [
          [7.4, 6, -1.6],
          [7.4, 7.2, -1.3],
          [7.4, 7.2, 1.3],
          [7.4, 6, 1.6],
        ]),
      );
    },
  ],
  itm_still_brace: [
    0.42,
    (s) => {
      // Chest, shoulders and knees, each a stack of plates on a bed of salt.
      const ore = (tint: number) => brushed(tint, 0.2);
      const salt: Finish = { ...gloss(0xf3cfc6), rough: 0.45 };
      canopy(s, 3.5, 9);
      s.group([0, 9, 0], [0, 0.2, 0], 1, () => {
        hoop(s, salt, 4, 2.2, 0.5, 0, 0.9);
        for (let k = 0; k < 9; k++)
          onHoop(s, 4.65, -1 + k * 0.64, 0, () =>
            s.slab(
              ore([0x3fb4ae, 0x3f86c8, 0x6a58c0][k % 3] ?? 0),
              many(6, 1.72, 0.2),
              0.8,
              undefined,
              [HALF, 0, 0],
              0.22,
            ),
          );
      });
      s.both(() => {
        for (const [y, r, tint] of [
          [6.6, 2.1, 0x3fb4ae],
          [4.6, 1.9, 0x3f86c8],
          [2.6, 2, 0x4cc4a0],
        ] as const) {
          s.lathe(
            ore(tint),
            [
              [r * 0.7, -0.75],
              [r * 1.05, -0.55],
              [r, 0.55],
              [r * 0.66, 0.75],
              [r * 0.7, -0.75],
            ],
            [4.6, y, 0],
            [0, 0, 0.05],
            8,
          );
          s.ring(salt, r * 0.82, 0.3, [4.6, y - 1, 0]);
        }
        s.rod(slate, 1.1, 6.4, [4.6, 4, 0]);
        s.box(ore(0x2f9a9a), [3.9, 1.3, 5.4], [4.6, 0.65, 0.5], undefined, 0.5);
        s.ball(ore(0x6a58c0), [1.1, 1.2, 0.8], [4.6, 3.8, 2]);
      });
      s.box(ore(0x2f9a9a), [7, 1.2, 2.6], [0, 5.2, -1.4], undefined, 0.4);
    },
  ],
};

const horizon: Models = {
  itm_flood_array: [
    0.44,
    (s) => {
      // Two rows of three on a brow that is swept back at its ends.
      const brow = (x: number) => -0.045 * x * x;
      s.sheet(
        navy,
        (u, v) => {
          const x = (u - 0.5) * 16.4;
          return [x, 1.2 + v * 7.4, brow(x) - 1.5];
        },
        20,
        4,
        1.4,
      );
      for (const y of [1.2, 4.9, 8.6])
        s.sheet(
          y === 4.9 ? orange : ivory,
          (u, v) => {
            const x = (u - 0.5) * 16.8;
            return [x, y + (v - 0.5) * 0.7, brow(x) - 1.2];
          },
          20,
          2,
          1.8,
        );
      for (let row = 0; row < 2; row++)
        for (let i = 0; i < 4; i++) {
          const x = (i - 1.5) * 3.9;
          lampHead(
            s,
            slate,
            steel,
            0xffe3b0,
            1.6,
            [x, 3.05 + row * 3.7, brow(x) - 0.1],
            [row ? 0 : 0.16, x * 0.075, 0],
          );
        }
      s.both(() => {
        s.coil(copper, 0.75, 0.16, 3.4, 8, [8.4, 5, -4.2]);
        s.rod(gloss(0x4f9f98), 0.6, 4.2, [8.4, 5, -4.2]);
        s.box(dark, [1.6, 1, 6], [5.4, 0.5, -3], undefined, 0.3);
      });
    },
  ],
  itm_long_cells: [
    0.44,
    (s) => {
      for (const [k, z] of [-2.6, 2.6].entries()) {
        s.group([k ? 0.7 : -0.7, 0.8, z], [0, 0, 0], 1, () => {
          s.box(slate, [15.4, 1, 4.6], [0, 0.5, 0], undefined, 0.3);
          for (let i = 0; i < 6; i++) {
            cell(s, i % 2 ? 0x5fd0ff : 0x7fe0d2, 1.05, 4.2, [-5.75 + i * 2.3, 0.9, 0]);
          }
          s.box(steel, [14.6, 0.5, 0.5], [0, 4.4, 1.35], undefined, 0.15);
          s.box(steel, [14.6, 0.5, 0.5], [0, 4.4, -1.35], undefined, 0.15);
          s.both(() => s.box(ivory, [0.9, 5, 4.4], [7.4, 3, 0], undefined, 0.35));
          for (let i = 0; i < 5; i++)
            s.hose(copper, 0.15, [
              [-5.75 + i * 2.3, 5.4, 0],
              [-4.6 + i * 2.3, 5.9, 0],
              [-3.45 + i * 2.3, 5.4, 0],
            ]);
        });
      }
      s.box(dark, [17, 0.8, 10.4], [0, 0.4, 0], undefined, 0.3);
      s.both(() =>
        s.hose(orange, 0.36, [
          [7.9, 4.6, -1.4],
          [8.9, 4.6, -1.2],
          [8.9, 4.6, 1.2],
          [7.9, 4.6, 1.4],
        ]),
      );
    },
  ],
  itm_silent_screws: [
    0.42,
    (s) => {
      s.group([0, 6.6, 0], [HALF - 0.3, 0.25, 0], 1, () => {
        s.lathe(brushed(0x6f8296, 0.3), [
          [0, -2.2],
          [1.2, -2.2],
          [1.6, -1],
          [1.6, 0.8],
          [1, 2.4],
          [0, 3.2],
        ]);
        s.ring(gold, 1.62, 0.12, [0, -0.4, 0]);
        s.round(7, () =>
          s.sheet(
            metal(0xa9bccd, 0.16),
            (u, v) => {
              // Long and thin, and swept back like a scythe.
              const r = 1.4 + v * 5.6;
              const wide = 1.5 * sin(PI * (0.16 + 0.82 * v)) ** 0.8 + 0.08;
              const a = 0.85 * v ** 1.6 + ((u - 0.5) * wide) / r;
              return [sin(a) * r, (u - 0.5) * wide * (1.15 - 0.8 * v) + 0.3 * v, cos(a) * r];
            },
            8,
            20,
            0.13,
          ),
        );
      });
      s.rod(steel, 0.6, 4, [0, 5.4, -2.4], [HALF - 0.3, 0, 0]);
      s.part('stand', () => {
        s.box(slate, [2.4, 6, 1.8], [0, 3.2, -3.4], [0.05, 0, 0], 0.4);
        s.box(dark, [7, 0.8, 5.4], [0, 0.4, -2], undefined, 0.3);
      });
    },
  ],
  itm_heavy_plating: [
    0.42,
    (s) => {
      // Slabs of keel iron in a stack, with wool between, and one stood up in front.
      const slab = (tint: number, at: Triple, turn: Triple) =>
        s.group(at, turn, 1, () => {
          s.slab(
            brushed(tint, 0.5),
            [
              [-6, -4, 1.2],
              [6, -4, 1.2],
              [6, 4, 1.2],
              [-6, 4, 1.2],
            ],
            1.5,
            undefined,
            undefined,
            0.35,
          );
          s.slab(
            brushed(tint, 0.5),
            [
              [-4.4, -2.6, 0.8],
              [4.4, -2.6, 0.8],
              [4.4, 2.6, 0.8],
              [-4.4, 2.6, 0.8],
            ],
            0.5,
            [0, 0, 0.85],
            undefined,
            0.2,
          );
          for (const x of [-5.1, 0, 5.1])
            for (const y of [-3.25, 3.25])
              s.rod(steel, 0.46, 0.5, [x, y, 0.85], [HALF, 0, 0], 0.14, 6);
        });
      slab(0x5b7683, [0, 1.1, -1.2], [-HALF, 0, 0]);
      s.box(fibre(0xb4babd), [11, 0.7, 7.2], [0, 2.4, -1.2], undefined, 0.24);
      slab(0x67838f, [0.3, 3.7, -1.2], [-HALF, 0, 0.1]);
      s.group([-0.6, 4.4, 4.4], [-0.32, 0.1, 0], 1, () => {
        slab(0x4d6976, [0, 0, 0], [0, 0, 0]);
        for (let i = 0; i < 5; i++)
          s.slab(
            paint(0xf0a02c),
            [
              [0, -0.6],
              [0.7, -0.6],
              [1.3, 0.6],
              [0.6, 0.6],
            ],
            0.08,
            [-3.2 + i * 1.3, -1.6, 1.14],
            undefined,
            0.01,
          );
        // The scratch that would have been a hole.
        s.hose(chrome, 0.07, [
          [-2.6, 1.7, 1.1],
          [0.4, 0.9, 1.12],
          [3.4, 0.9, 1.1],
        ]);
      });
    },
  ],
  itm_leaning_vanes: [
    0.42,
    (s) => {
      s.group([0, 6.8, 0], [HALF - 0.22, 0.25, 0], 1, () => {
        s.lathe(
          fibre(0x8d6a45),
          [
            [5.9, -1.1],
            [6.6, -1],
            [6.8, 0],
            [6.6, 1],
            [5.9, 1.1],
            [6, 0],
            [5.9, -1.1],
          ],
          undefined,
          undefined,
          64,
        );
        for (const y of [-1.05, 1.05]) s.ring(brass, 6.35, 0.2, [0, y, 0]);
        s.lathe(metal(0x6f6a86, 0.35), [
          [0, -1.6],
          [1.3, -1.5],
          [1.7, 0],
          [1.2, 1.4],
          [0, 2.1],
        ]);
        s.ring(gloss(0xb8324c), 1.66, 0.18, [0, 0.2, 0]);
        s.round(11, () => {
          s.sheet(
            { ...gloss(0xa8def2), rough: 0.06 },
            (u, v) => {
              const a = 0.42 * v;
              const r = 1.5 + v * 4.5;
              const w = (u - 0.5) * (1.5 + 0.5 * v);
              return [sin(a) * r + w * 0.55, w * 0.85, cos(a) * r - w * 0.12];
            },
            4,
            12,
            0.22,
          );
          s.box(brass, [0.9, 0.9, 0.6], [sin(0.42) * 6, 0, cos(0.42) * 6], [0, 0.42, 0], 0.2);
        });
      });
      s.box(slate, [5, 1.4, 3.4], [0, 0.9, 0], undefined, 0.4);
      s.part('stand', () => s.box(dark, [9, 0.7, 5], [0, 0.35, 0], undefined, 0.3));
    },
  ],
  itm_pressure_ribs: [
    0.44,
    (s) => {
      // They stand outside the plating, so a length of that is in there too.
      const lie = (r: number, a: number): Pair => [cos(a) * r * 1.2, sin(a) * r];
      s.sheet(
        paint(0xd8d0ba, 0.4),
        (u, v) => {
          const [y, z] = lie(5.6, u * PI);
          return [(v - 0.5) * 14, 0.5 + z, y];
        },
        36,
        6,
        0.35,
      );
      for (let i = 0; i < 9; i++) {
        const [y, z] = lie(5.8, 0.25 + i * 0.33);
        s.box(slate, [13.8, 0.08, 0.1], [0, 0.5 + z, y]);
      }
      for (let i = 0; i < 4; i++) {
        const x = (i - 1.5) * 3.7;
        s.sheet(
          brushed(0xb27a4c, 0.45),
          (u, v) => {
            const [y, z] = lie(6.5, u * PI);
            return [x + (v - 0.5) * 1.5, 0.5 + z, y];
          },
          40,
          2,
          0.5,
        );
        s.sheet(
          brushed(0x8a5c38, 0.5),
          (u, v) => {
            const [y, z] = lie(6.2, u * PI);
            return [x + (v - 0.5) * 0.5, 0.5 + z, y];
          },
          40,
          2,
          1,
        );
        // Wedges of night glass between the two.
        for (let k = 0; k < 7; k++) {
          const a = 0.24 + k * 0.444;
          const [y, z] = lie(6.75, a);
          s.box(
            { ...gloss(0x232c58), rough: 0.05 },
            [2.1, 0.8, 1],
            [x, 0.5 + z, y],
            [HALF - a, 0, 0],
            0.2,
          );
        }
        for (const side of [-1, 1])
          s.box(iron, [2.2, 1, 1.6], [x, 0.5, side * 7.7], undefined, 0.3);
      }
      s.box(light(0xffe2b4, 0.9), [3, 0.7, 0.1], [0, 3.6, 5.75], [-0.6, 0, 0], 0.2);
    },
  ],
};
export const modules: Models = { ...strider, ...manta, ...atlas, ...horizon };
