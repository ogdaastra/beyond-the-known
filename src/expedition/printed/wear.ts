/** What is worn: suits and what goes under or over them, packs, fins, soles and what is breathed through. */
import { suitLook, type SuitLook } from '../../contracts';
import { skimmerModel } from '../skimmer-model';
import { Mesh, TorusGeometry } from 'three';
import { many, rope } from './components';
import {
  brass,
  brushed,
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
  type Finish,
} from './finishes';
import type { Models } from './models';
import { HALF, TAU, type Pair, type Smith, type Triple } from './smith';
import { same } from './tools';

const { abs, cos, max, min, sin, PI } = Math;

/** Half across, half through and how far forward a body is at a height from 0 to 1. */
type Girth = (v: number) => readonly [across: number, through: number, forward?: number];
/** Values at even steps, with a smooth line through them. */
const along = (values: readonly number[]) => (v: number) => {
  const at = min(0.9999, max(0, v)) * (values.length - 1);
  const i = Math.floor(at);
  const t = at - i;
  const [a, b, c, d] = [
    values[i - 1] ?? values[i] ?? 0,
    values[i] ?? 0,
    values[i + 1] ?? 0,
    values[i + 2] ?? values[i + 1] ?? 0,
  ];
  return b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
};
/** A hollow length of clothing, upright from `low` to `high`. */
function trunk(
  s: Smith,
  finish: Finish,
  low: number,
  high: number,
  girth: Girth,
  folds = 0,
  rows = 26,
  thick = 0.24,
): void {
  s.sheet(
    finish,
    (u, v) => {
      const a = u * TAU;
      const [x, z, f = 0] = girth(v);
      const fold = folds * (sin(a * 7 + v * 5) + 0.6 * sin(a * 11 - v * 9)) * 0.5;
      return [cos(a) * (x + fold), low + v * (high - low), f - sin(a) * (z + fold)];
    },
    40,
    rows,
    thick,
    undefined,
    undefined,
    true,
  );
}
/** A sleeve or a leg along a line, with its width on the way. */
function limb(
  s: Smith,
  finish: Finish,
  line: (t: number) => Triple,
  wide: (t: number) => number,
  rows = 22,
  ribs = 0,
): void {
  s.sheet(
    finish,
    (u, v) => {
      const a = u * TAU;
      const [x, y, z] = line(v);
      const [x1, y1, z1] = line(v + 0.01);
      const long = Math.hypot(x1 - x, y1 - y, z1 - z) || 1;
      const [dx, dy] = [(x1 - x) / long, (y1 - y) / long];
      const flat = Math.hypot(dx, dy) || 1;
      const r = wide(v) * (1 + ribs * sin(v * 70));
      // Across the way that it runs, and towards the front.
      return [x + cos(a) * r * (-dy / flat), y + cos(a) * r * (dx / flat), z + sin(a) * r];
    },
    20,
    rows,
    0.2,
    undefined,
    undefined,
    true,
  );
}

/** Where a standing suit has its joints. It is 42 high. */
const armLine = (t: number): Triple => [
  5.6 + 3.3 * sin(t * 1.35),
  31 - t * 13.5,
  0.5 + 1.9 * t * t,
];
const legLine = (t: number): Triple => [2.35 + 0.95 * t, 17.5 - t * 15, 0.35 * sin(t * PI)];

/** What sets a suit apart from the next: how heavy it is, its helmet, and what is laid over it. */
interface Cut {
  readonly bulk: number;
  readonly helmet: (s: Smith, look: SuitLook) => void;
  readonly over: (s: Smith, look: SuitLook, bulk: number) => void;
}
/** One suit, standing empty on its own soles. */
function suit(s: Smith, name: string, { bulk, helmet, over }: Cut): void {
  const look = suitLook(name);
  s.unit = 3;
  const [skin, panel, pipe] = [rubber(look.neoprene), cloth(look.panel), paint(look.pipe)];
  const hard = metal(look.metal, 0.3);
  const chest = along([3.6, 4.2, 4.3, 3.7, 4.1, 5, 5.5, 5.2, 3]);
  const depth = along([2.6, 3, 3, 2.6, 2.9, 3.4, 3.4, 2.9, 2]);
  trunk(s, skin, 16.5, 33.6, (v) => [chest(v) * bulk, depth(v) * bulk], 0, 30);
  trunk(
    s,
    panel,
    19,
    29.5,
    (v) => [chest(0.15 + v * 0.62) * bulk + 0.16, depth(0.15 + v * 0.62) * bulk * 0.98 + 0.05],
    0,
    18,
  );
  s.both(() => {
    limb(s, skin, armLine, (t) => (2.05 - 0.75 * t) * bulk);
    s.ball(skin, 2.05 * bulk, armLine(0));
    limb(
      s,
      panel,
      (t) => armLine(0.08 + t * 0.3),
      (t) => (2.05 - 0.75 * (0.08 + t * 0.3)) * bulk + 0.14,
      8,
    );
    limb(s, skin, legLine, (t) => (2.75 - 1.05 * t + 0.25 * sin(t * PI)) * bulk);
    limb(
      s,
      panel,
      (t) => legLine(0.12 + t * 0.3),
      (t) => (2.75 - 1.05 * (0.12 + t * 0.3)) * bulk + 0.3,
      8,
    );
    // Bellows at the elbow and the knee.
    for (let i = 0; i < 4; i++) {
      const [ax, ay, az] = armLine(0.48 + i * 0.045);
      s.ring(rubber(look.rubber), 1.62 * bulk, 0.3, [ax, ay, az], [0.18, 0, 0.3]);
      const [lx, ly, lz] = legLine(0.47 + i * 0.045);
      s.ring(rubber(look.rubber), 2.18 * bulk, 0.32, [lx, ly, lz], [0, 0, 0.06]);
    }
    const [wx, wy, wz] = armLine(0.95);
    s.lathe(
      hard,
      [
        [1.25 * bulk, -0.6],
        [1.62 * bulk, -0.6],
        [1.62 * bulk, 0.6],
        [1.25 * bulk, 0.6],
      ],
      [wx, wy, wz],
      [0.28, 0, 0.1],
    );
    // The glove hangs a little open.
    s.group([wx + 0.1, wy - 0.7, wz + 0.2], [0.24, 0, 0.05], bulk, () => {
      s.box(skin, [1.1, 2.3, 1.9], [0, -1.1, 0], undefined, 0.5);
      for (let i = 0; i < 4; i++)
        s.hose(rubber(look.rubber), 0.34, [
          [0, -2, -0.75 + i * 0.52],
          [0.05, -3, -0.8 + i * 0.54],
          [-0.35, -3.9 + 0.12 * abs(i - 1.5), -0.8 + i * 0.52],
        ]);
      s.hose(rubber(look.rubber), 0.36, [
        [-0.1, -0.8, 0.8],
        [-0.4, -1.7, 1.5],
        [-0.8, -2.5, 1.5],
      ]);
    });
    const [fx] = legLine(1);
    s.box(skin, [2.9 * bulk, 2.6, 4.6 * bulk], [fx, 1.7, 0.7], undefined, 0.95);
    s.box(rubber(look.rubber), [3.2 * bulk, 0.8, 5.4 * bulk], [fx, 0.4, 0.7], undefined, 0.3);
    s.box(pipe, [3.0 * bulk, 0.35, 4.9 * bulk], [fx, 1.1, 0.7], undefined, 0.14);
    s.hose(hard, 0.24, [
      [1.9, 34.6, -1],
      [3.1, 32.6, 1.4 * bulk],
      [3, 30, 3 * bulk],
      [2.2, 28.2, 3.4 * bulk],
    ]);
  });
  // A belt, and what hangs on it.
  trunk(
    s,
    rubber(look.rubber),
    20.6,
    22,
    () => [chest(0.27) * bulk + 0.35, depth(0.27) * bulk + 0.35],
    0,
    3,
  );
  s.box(hard, [2.2, 1.9, 0.6], [0, 21.3, depth(0.27) * bulk + 0.6], undefined, 0.24);
  s.lathe(hard, [
    [2.5 * bulk, 33],
    [3.3 * bulk, 33.1],
    [3.4 * bulk, 34.1],
    [2.9 * bulk, 34.6],
    [2.4 * bulk, 34.6],
  ]);
  s.ring(pipe, 3.35 * bulk, 0.18, [0, 33.6, 0]);
  s.group([0, 38, 0], [0, 0, 0], bulk, () => {
    helmet(s, look);
  });
  over(s, look, bulk);
}
/** A round one with a wide window. */
const shell = (s: Smith, look: SuitLook, visor: number, size: Triple = [3.7, 3.9, 3.8]) => {
  s.ball(paint(look.shell, 0.3), size, [0, 0, -0.15]);
  s.ball(
    { ...gloss(visor), rough: 0.05 },
    [size[0] * 0.84, size[1] * 0.62, size[2] * 0.8],
    [0, 0.25, 1.05],
  );
};
/** A piece of armour that follows the front of the chest. */
function plate(
  s: Smith,
  finish: Finish,
  low: number,
  high: number,
  reach: number,
  bulk: number,
  out: number,
  taper = 0,
): void {
  const chest = along([3.6, 4.2, 4.3, 3.7, 4.1, 5, 5.5, 5.2, 3]);
  const depth = along([2.6, 3, 3, 2.6, 2.9, 3.4, 3.4, 2.9, 2]);
  s.sheet(
    finish,
    (u, v) => {
      const y = low + v * (high - low);
      const t = (y - 16.5) / 17.1;
      const a = (u - 0.5) * reach * (1 - taper * (1 - v));
      return [sin(a) * (chest(t) * bulk + out), y, cos(a) * (depth(t) * bulk + out)];
    },
    20,
    8,
    0.4,
  );
}
const onArm = (s: Smith, t: number, make: () => void) =>
  s.group(armLine(t), [0.12, 0, 0.32 - t * 0.25], 1, make);
const onLeg = (s: Smith, t: number, make: () => void) => s.group(legLine(t), [0, 0, 0.06], 1, make);

const suits: Models = {
  itm_pressure_suit: [
    0.42,
    (s) => {
      suit(s, 'itm_pressure_suit', {
        bulk: 1,
        helmet: (h, look) => {
          shell(h, look, 0x2f5f86);
          h.ring(orange, 3.15, 0.26, [0, 0.25, 1.9], [HALF, 0, 0]);
          h.both(() => h.rod(navy, 1.1, 0.9, [3.6, 0, 0], [0, 0, HALF]));
          h.box(light(0xfff0c8, 1), [1.6, 0.7, 0.8], [0, 3.6, 1.6], [-0.5, 0, 0], 0.24);
        },
        over: (h, look, bulk) => {
          plate(h, paint(look.shell, 0.35), 25.4, 31.4, 1.9, bulk, 0.5, 0.25);
          h.box(orange, [2.6, 0.55, 0.3], [0, 29.8, 4], [-0.05, 0, 0], 0.1);
          h.both(() => {
            onArm(h, 0.06, () => h.ball(paint(look.shell, 0.35), [2.5, 2.1, 2.5]));
            onArm(h, 0.76, () =>
              h.box(paint(look.shell, 0.35), [0.6, 3.6, 2.4], [1.45, 0, 0], undefined, 0.28),
            );
            onLeg(h, 0.55, () => h.ball(paint(look.shell, 0.35), [1.5, 1.8, 0.9], [0, 0, 2]));
            onLeg(h, 0.78, () =>
              h.box(paint(look.shell, 0.35), [2.1, 3.6, 0.6], [0, 0, 1.9], undefined, 0.28),
            );
          });
        },
      });
    },
  ],
  itm_trench_suit: [
    0.42,
    (s) => {
      suit(s, 'itm_trench_suit', {
        bulk: 1.08,
        helmet: (h, look) => {
          h.ball(paint(look.shell, 0.35), [3.8, 4, 3.9], [0, 0, -0.2]);
          h.box(gloss(0x28414a), [5.6, 1.7, 2.4], [0, 0.5, 2.7], undefined, 0.7);
          h.box(paint(look.edge), [6.2, 0.5, 2.5], [0, 1.65, 2.75], undefined, 0.2);
          h.box(paint(look.edge), [6.2, 0.5, 2.5], [0, -0.65, 2.75], undefined, 0.2);
          h.ball(paint(look.edge), [0.45, 1, 3.7], [0, 3.1, -0.3]);
          for (const x of [-0.9, 0, 0.9]) h.rod(dark, 0.26, 0.4, [x, -2.2, 3.1], [HALF, 0, 0]);
        },
        over: (h, look, bulk) => {
          // Ribs of weightstone, right round.
          for (let i = 0; i < 6; i++)
            plate(
              h,
              i % 2 ? paint(look.shell, 0.4) : stone(look.inlay),
              23.2 + i * 1.45,
              24.3 + i * 1.45,
              5.4,
              bulk,
              0.55 + 0.1 * (i % 2),
            );
          h.both(() => {
            for (let i = 0; i < 3; i++)
              onArm(h, 0.03 + i * 0.12, () =>
                h.ring(paint(look.shell, 0.4), (2.15 - i * 0.14) * bulk, 0.42),
              );
            for (let i = 0; i < 3; i++)
              onArm(h, 0.72 + i * 0.09, () =>
                h.ring(i % 2 ? stone(look.inlay) : paint(look.shell, 0.4), 1.6 * bulk, 0.36),
              );
            for (let i = 0; i < 4; i++)
              onLeg(h, 0.68 + i * 0.07, () =>
                h.ring(i % 2 ? stone(look.inlay) : paint(look.shell, 0.4), 2 * bulk, 0.4),
              );
          });
        },
      });
    },
  ],
  itm_fathom_suit: [
    0.42,
    (s) => {
      suit(s, 'itm_fathom_suit', {
        bulk: 1.12,
        helmet: (h, look) => {
          // An old diver's helmet, with a stone set over the window.
          h.ball(metal(look.shell, 0.34), [3.9, 4, 3.9]);
          h.rod({ ...gloss(0x111a3a), rough: 0.05 }, 2.1, 1, [0, 0.2, 3.4], [HALF, 0, 0]);
          h.ring(brass, 2.2, 0.38, [0, 0.2, 3.7], [HALF, 0, 0]);
          for (const [x, y] of many(8, 2.2))
            h.rod(brass, 0.24, 0.9, [x, y + 0.2, 3.75], [HALF, 0, 0]);
          h.both(() => {
            h.rod(brass, 1.3, 0.8, [3.5, 0.2, 0.4], [0, 0.1, HALF]);
            h.rod({ ...gloss(0x111a3a), rough: 0.05 }, 0.95, 0.9, [3.55, 0.2, 0.4], [0, 0.1, HALF]);
          });
          h.ball(gloss(0x9fb0ff), [0.8, 0.5, 0.8], [0, 3.75, 0.9], [0.3, 0, 0]);
        },
        over: (h, look, bulk) => {
          const gem = (r: number, at: Triple, turn: Triple) => {
            h.group(at, turn, r, () => {
              h.lathe(
                brass,
                [
                  [0.9, -0.3],
                  [1.25, -0.2],
                  [1.25, 0.25],
                  [1, 0.35],
                ],
                undefined,
                [HALF, 0, 0],
              );
              h.ball({ ...gloss(look.inlay), rough: 0.08 }, [1, 1, 0.55], [0, 0, 0.15]);
              h.ball(gloss(0xa9baff), [0.28, 0.2, 0.12], [-0.3, 0.35, 0.62]);
            });
          };
          plate(h, metal(look.shell, 0.36), 24.6, 31.6, 2.2, bulk, 0.5, 0.35);
          gem(1.7, [0, 28.6, 4.35 * bulk], [-0.05, 0, 0]);
          h.both(() => {
            onArm(h, 0.05, () => h.ball(metal(look.shell, 0.36), [2.6, 2.2, 2.6]));
            onArm(h, 0.05, () => {
              gem(0.95, [0.5, 0.4, 2.3], [-0.1, 0.2, 0]);
            });
            onArm(h, 0.55, () => {
              gem(0.95, [1.2, 0, 1.2], [0, 0.7, 0]);
            });
            onLeg(h, 0.56, () => {
              gem(1.25, [0, 0, 2.3], [0, 0, 0]);
            });
          });
        },
      });
    },
  ],
  itm_draught_suit: [
    0.42,
    (s) => {
      suit(s, 'itm_draught_suit', {
        bulk: 1.05,
        helmet: (h, look) => {
          h.ball(paint(look.shell, 0.3), [3.5, 4, 4.1], [0, 0, -0.3]);
          h.ball({ ...gloss(0x26506c), rough: 0.05 }, [2.9, 2.5, 3.2], [0, 0.4, 0.95]);
          // Spars swept back over it, as in a wing.
          for (const x of [-2, -1, 0, 1, 2])
            h.hose(gloss(look.edge), 0.24, [
              [x * 0.7, 2.2, 2.6],
              [x * 0.9, 3.8 - abs(x) * 0.35, 0.6],
              [x * 1.05, 3.5 - abs(x) * 0.4, -2.2],
              [x * 1.1, 2.6 - abs(x) * 0.3, -4.6],
            ]);
        },
        over: (h, look, bulk) => {
          const spar = gloss(look.shell);
          for (let i = 0; i < 6; i++) {
            const y = 24 + i * 1.5;
            h.both(() =>
              h.hose(spar, 0.3, [
                [0.35, y - 1.2, 3.75 * bulk],
                [2.2, y - 0.2, 3.6 * bulk],
                [4.4, y + 0.9, 2.2 * bulk],
                [5.6 * bulk, y + 1.5, -0.4],
              ]),
            );
          }
          h.box(paint(look.inlay), [0.9, 10, 0.6], [0, 26.8, 3.85 * bulk], undefined, 0.24);
          h.both(() => {
            for (let i = 0; i < 4; i++)
              onArm(h, 0.02, () =>
                h.hose(spar, 0.26, [
                  [1 - i * 0.7, 1.8, 1.4 - abs(i - 1.5) * 0.3],
                  [2 - i * 0.6, 0.6, 1.9 - i * 0.5],
                  [2.6 - i * 0.4, -3.6, 1 - i * 0.6],
                  [2.9 - i * 0.3, -5, 0.4 - i * 0.5],
                ]),
              );
            for (let i = 0; i < 3; i++)
              onLeg(h, 0.62, () =>
                h.hose(spar, 0.28, [
                  [i - 1, 2.6, 2.3],
                  [(i - 1) * 1.1, 0, 2.6],
                  [(i - 1) * 0.9, -4.6, 2],
                ]),
              );
          });
        },
      });
    },
  ],
  itm_kiln_suit: [
    0.42,
    (s) => {
      suit(s, 'itm_kiln_suit', {
        bulk: 1.15,
        helmet: (h, look) => {
          h.ball(brushed(look.shell, 0.4), [3.8, 4.1, 3.9]);
          // A visor that comes down, gilded against the heat.
          h.sheet(
            { ...metal(0xffd27a, 0.08) },
            (u, v) => {
              const a = (u - 0.5) * 2.5;
              const b = -0.55 + v * 1.25;
              return [sin(a) * cos(b) * 4.1, sin(b) * 4.2 + 0.2, cos(a) * cos(b) * 4.25];
            },
            22,
            12,
            0.3,
          );
          for (let i = 0; i < 3; i++)
            h.sheet(
              brushed(i % 2 ? look.edge : look.shell, 0.4),
              (u, v) => {
                const a = (u - 0.5) * 2.7;
                const b = 0.62 + i * 0.26 + v * 0.3;
                return [
                  sin(a) * cos(b) * (4.2 - i * 0.05),
                  sin(b) * 4.35 + 0.2,
                  cos(a) * cos(b) * 4.35,
                ];
              },
              20,
              3,
              0.26,
            );
          h.both(() => h.rod(metal(look.metal), 0.8, 0.7, [3.85, 0.6, 0.2], [0, 0, HALF]));
        },
        over: (h, look, bulk) => {
          // Bands that slide over each other from the neck down to the knees.
          for (let i = 0; i < 7; i++)
            plate(
              h,
              brushed(i % 2 ? look.edge : look.shell, 0.42),
              20.8 + i * 1.55,
              22.9 + i * 1.55,
              4.4,
              bulk,
              0.75 - i * 0.05,
            );
          h.both(() => {
            for (let i = 0; i < 4; i++)
              onArm(h, i * 0.1, () =>
                h.lathe(
                  brushed(i % 2 ? look.edge : look.shell, 0.42),
                  [
                    [2.35 * bulk - i * 0.12, -0.8],
                    [2.1 * bulk - i * 0.12, 0.7],
                  ],
                  undefined,
                  undefined,
                  30,
                  TAU,
                ),
              );
            for (let i = 0; i < 4; i++)
              onArm(h, 0.68 + i * 0.075, () =>
                h.lathe(brushed(i % 2 ? look.edge : look.shell, 0.42), [
                  [1.75 * bulk, -0.6],
                  [1.55 * bulk, 0.5],
                ]),
              );
            for (let i = 0; i < 5; i++)
              onLeg(h, 0.06 + i * 0.085, () =>
                h.lathe(brushed(i % 2 ? look.edge : look.shell, 0.42), [
                  [2.95 * bulk - i * 0.12, -0.9],
                  [2.65 * bulk - i * 0.12, 0.7],
                ]),
              );
          });
        },
      });
    },
  ],
  itm_still_suit: [
    0.42,
    (s) => {
      suit(s, 'itm_still_suit', {
        bulk: 1.18,
        helmet: (h, look) => {
          h.ball(metal(look.shell, 0.22), [3.8, 4, 3.8]);
          h.ball({ ...gloss(0x2a1f5c), rough: 0.04 }, [3, 2.2, 3.1], [0, 0.1, 1.15]);
          // Scales over the crown, in three rows, and salt round the window.
          for (let row = 0; row < 4; row++)
            for (let i = 0; i < 9; i++) {
              const a = ((i - 4 + (row % 2) * 0.5) / 9) * 4.8;
              const b = 0.62 + row * 0.24;
              h.group(
                [sin(a) * cos(b) * 3.9, sin(b) * 4.1, -cos(a) * cos(b) * 3.9],
                [0, PI - a, 0],
                1,
                () => {
                  h.ball(
                    metal([0x4cc4bc, 0x3f8fd0, 0x7a5fd0][(i + row) % 3] ?? 0, 0.18),
                    [0.85, 0.75, 0.24],
                    undefined,
                    [-b, 0, 0],
                  );
                },
              );
            }
          for (let i = 0; i < 20; i++) {
            const a = (i / 20) * TAU;
            h.ball(
              gloss(0xf6d8d0),
              [0.36, 0.3, 0.4],
              [cos(a) * 2.95, 0.15 + sin(a) * 2.3, 2.6 - 0.9 * abs(cos(a)) ** 2],
            );
          }
        },
        over: (h, look, bulk) => {
          const tints = [look.shell, 0x3f8fd0, 0x7a5fd0, 0x5fd0b0];
          for (let row = 0; row < 7; row++)
            for (let i = 0; i < 7; i++) {
              const y = 23.4 + row * 1.32;
              const a = (i - 3 + (row % 2) * 0.5) * 0.36;
              const [x, z] = [
                sin(a) * (4.4 + row * 0.12) * bulk,
                cos(a) * (3.4 + 0.1 * row) * bulk + 0.35,
              ];
              h.ball(
                metal(tints[(i * 3 + row) % 4] ?? 0, 0.18),
                [0.95, 1.1, 0.26],
                [x, y, z],
                [-0.24, a, 0],
              );
            }
          h.both(() => {
            for (let row = 0; row < 4; row++)
              for (let i = 0; i < 5; i++)
                onArm(h, 0.02 + row * 0.085, () => {
                  const a = -0.5 + i * 0.6;
                  h.ball(
                    metal(tints[(i + row) % 4] ?? 0, 0.18),
                    [0.8, 1, 0.24],
                    [sin(a) * 2.5 * bulk, 0.4, cos(a) * 2.4 * bulk],
                    [-0.2, a, 0],
                  );
                });
            onLeg(h, 0.56, () => h.ball(metal(look.shell, 0.2), [1.7, 1.9, 0.8], [0, 0, 2.3]));
            for (const t of [0.52, 0.95])
              onArm(h, t, () => h.ring({ ...gloss(0xf6d8d0), rough: 0.4 }, 1.65 * bulk, 0.4));
          });
        },
      });
    },
  ],
};

/** A shape to hang clothes on, as in a shop. */
function stand(s: Smith, high: number): void {
  s.rod(steel, 0.4, high, [0, high / 2, 0]);
  s.rod(dark, [3.2, 2.7], 0.8, [0, 0.4, 0], undefined, 0.24);
  s.ball(paint(0xb98a5a, 0.5), [1, 0.9, 1], [0, high + 0.2, 0]);
}
/** The upper half of somebody, as clothes that nobody is in still have it. */
function jacket(s: Smith, finish: Finish, low: number, flare: number, sleeve: number): void {
  s.unit = 1.7;
  const across = along([4.4 + flare, 4.2 + flare * 0.55, 3.9 + flare * 0.2, 4.4, 5, 5.3, 4.9, 2.4]);
  const through = along([3.1 + flare, 3 + flare * 0.5, 2.7 + flare * 0.2, 3, 3.3, 3.2, 2.7, 2]);
  trunk(s, finish, low, 21, (v) => [across(v), through(v)], 0.12, 30, 0.6);
  s.both(() => {
    limb(
      s,
      finish,
      (t) => [4.6 + t * 2.7 * sleeve, 18.8 - t * 10.4 * sleeve, 0.3 + t * 1.2],
      (t) => 1.9 - 0.45 * t,
      18,
    );
    s.ball(finish, [2, 1.96, 1.96], [4.55, 18.75, 0.3]);
  });
}

const garments: Models = {
  itm_thermal_lining: [
    0.36,
    (s) => {
      stand(s, 21.5);
      const quilt = cloth(0xd98a5a);
      jacket(s, quilt, 6, 0, 1);
      // Quilted in chevrons, and a zip down the front.
      for (let i = 0; i < 7; i++)
        s.both(() =>
          s.hose(cloth(0xb5673a), 0.16, [
            [0.5, 7.2 + i * 1.9, 3.45 + 0.05 * i - (i > 4 ? (i - 4) * 0.1 : 0)],
            [2.4, 8.3 + i * 1.9, 3],
            [4.3, 9.2 + i * 1.75, 1.5],
          ]),
        );
      s.box(brass, [0.36, 12.6, 0.3], [0, 12.9, 3.36], [-0.012, 0, 0], 0.1);
      s.box(brass, [0.6, 1.3, 0.26], [0, 18.6, 3.5], undefined, 0.1);
      trunk(s, rubber(0x35545e), 20.4, 23, (v) => [2.5 - 0.15 * v, 2.2 - 0.1 * v], 0, 6, 0.5);
      trunk(s, rubber(0x35545e), 5.4, 6.6, () => [4.6, 3.35], 0, 3, 0.4);
      s.both(() => {
        s.ring(rubber(0x35545e), 1.45, 0.34, [7.2, 8.7, 1.45], [0.1, 0, 0.26]);
        s.box(ivory, [1.7, 1, 0.16], [2.3, 17.5, 3.12], [0, 0.45, 0], 0.06);
      });
    },
  ],
  itm_crest_coat: [
    0.4,
    (s) => {
      stand(s, 21.5);
      const silk = { ...cloth(0xa587cf), rough: 0.7 };
      jacket(s, silk, 1.4, 1.3, 1.02);
      // Rolls of warm oil go round it. A wide collar stands up at the back.
      for (let i = 0; i < 9; i++) {
        const v = i / 9;
        const across = along([5.7, 4.9, 4.2, 4.4, 5, 5.3, 4.9])(v);
        const through = along([4.4, 3.65, 3, 3, 3.3, 3.2, 2.7])(v);
        s.sheet(
          silk,
          (u, w) => {
            const a = 0.13 + u * (TAU - 0.26);
            const b = w * TAU;
            return [
              sin(a) * (across + 0.35 + 0.42 * cos(b)),
              2.6 + i * 1.75 + 0.78 * sin(b),
              cos(a) * (through + 0.35 + 0.42 * cos(b)),
            ];
          },
          40,
          9,
          0.12,
        );
      }
      s.sheet(
        fibre(0xf3e6d2),
        (u, v) => {
          const a = 0.5 + u * (TAU - 1);
          const r = 2.7 + 1.1 * sin(v * PI * 0.9);
          return [sin(a) * r, 19.8 + v * 4.2 * (0.72 + 0.28 * -cos(a)), cos(a) * r * 0.9];
        },
        30,
        10,
        0.8,
      );
      for (let i = 0; i < 5; i++) {
        s.rod(
          gold,
          0.5,
          0.36,
          [0.7, 4.5 + i * 3.2, 3.9 + (i === 0 ? 0.9 : i === 1 ? 0.2 : 0)],
          [HALF, 0, 0],
        );
        s.hose(gold, 0.13, [
          [0.6, 4.5 + i * 3.2, 4 + (i === 0 ? 0.9 : i === 1 ? 0.2 : 0)],
          [-0.9, 4.6 + i * 3.2, 4 + (i === 0 ? 0.9 : i === 1 ? 0.2 : 0)],
        ]);
      }
      s.both(() => s.ring(fibre(0xf3e6d2), 1.55, 0.6, [7.3, 8.5, 1.5], [0.1, 0, 0.26]));
    },
  ],
  itm_hush_wrap: [
    0.38,
    (s) => {
      stand(s, 20.5);
      // Strips of weed and fibre in loose rows, each over the one below.
      const greens = [0x6f8f56, 0x4f7048, 0x8aa566, 0x9a8a5c, 0x5d7d52];
      for (let row = 0; row < 9; row++) {
        const y = 19.2 - row * 1.85;
        const r = 2.4 + 3.9 * sin(min(1, (row + 1.4) / 7) * HALF);
        const count = 15 + row;
        s.round(
          count,
          () => {
            const long = s.chance(3.4, 5.6);
            const wide = s.chance(1, 1.7);
            const [lean, wave] = [s.chance(-0.5, 0.5), s.chance(0, 6)];
            const tint = greens[Math.floor(s.chance(0, 4.99))] ?? 0;
            s.sheet(
              row % 3 === 2 ? fibre(tint) : { ...cloth(tint), rough: 0.6 },
              (u, v) => [
                (u - 0.5) * wide * (1 - 0.75 * v ** 2.4) + lean * v * v,
                y - long * v,
                r * (0.72 + 0.28 * min(1, v * 2.2)) +
                  0.5 * v +
                  0.16 * sin(v * 7 + wave) +
                  0.18 * row * 0.1,
              ],
              3,
              9,
              0.1,
            );
          },
          row * 0.31,
        );
      }
      // The hood lies open.
      s.sheet(
        cloth(0x5d7d52),
        (u, v) => {
          const a = 0.75 + u * (TAU - 1.5);
          const r = 2.3 + 1.3 * sin(v * 2.6);
          return [sin(a) * r, 18.8 + v * 6 * (0.62 + 0.38 * -cos(a)), cos(a) * r * 0.95 - 0.6 * v];
        },
        30,
        12,
        0.34,
      );
      rope(
        s,
        [0x9a8a5c, 0x6f6440],
        0.34,
        (t) => {
          const a = 0.4 + t * (TAU - 0.8);
          return [sin(a) * 2.75, 18.9 + 0.3 * -cos(a), cos(a) * 2.6];
        },
        14,
        80,
      );
      s.both(() => {
        rope(
          s,
          [0x9a8a5c, 0x6f6440],
          0.3,
          (t) => [0.9 + t * 0.5, 18.6 - t * 5, 2.9 + sin(t * 2) * 2.4],
          6,
          40,
        );
      });
    },
  ],
};

/** A strap for a shoulder, from the top of the pack to its foot. */
const strap = (s: Smith, tint: Finish, x: number, top: number, z: number) =>
  s.sheet(
    tint,
    (u, v) => [x + (u - 0.5) * 1.5 + 0.8 * v, top - v * (top - 2.6), z + 3 * sin(v * PI) ** 0.8],
    4,
    20,
    0.36,
  );
/** A bag with a flap, a buckle and soft sides. */
function bag(s: Smith, body: Finish, flap: Finish, size: Triple, at: Triple): void {
  const [w, h, d] = size;
  s.group(at, [0, 0, 0], 1, () => {
    s.sheet(
      body,
      (u, v) => {
        const a = u * TAU;
        const sq = (c: number) => Math.sign(c) * abs(c) ** 0.5;
        const puff = 1 + 0.05 * sin(v * PI) + 0.012 * sin(a * 6 + v * 8);
        return [sq(cos(a)) * w * 0.5 * puff, (v - 0.5) * h, -sq(sin(a)) * d * 0.5 * puff];
      },
      36,
      10,
      0.3,
      undefined,
      undefined,
      true,
    );
    s.box(body, [w * 0.98, 0.5, d * 0.98], [0, -h / 2, 0], undefined, 0.22);
    s.box(flap, [w * 1.05, 0.7, d * 1.08], [0, h / 2, 0], undefined, 0.3);
    s.box(flap, [w * 1.03, h * 0.32, 0.4], [0, h * 0.34, d * 0.53], undefined, 0.18);
    for (const x of w > 5 ? [-w * 0.28, w * 0.28] : [0]) {
      s.box(dark, [0.7, h * 0.62, 0.2], [x, h * 0.12, d * 0.53 + 0.26], undefined, 0.08);
      s.box(steel, [1.1, 0.8, 0.3], [x, h * 0.04, d * 0.53 + 0.36], undefined, 0.1);
    }
  });
}

const packs: Models = {
  itm_pack_frame: [
    0.38,
    (s) => {
      s.unit = 1.6;
      const tube = brushed(0xc79a62, 0.34);
      s.both(() => {
        s.hose(
          tube,
          0.42,
          [
            [3.1, 0.4, -0.4],
            [3.2, 6, 0],
            [3.2, 13, 0],
            [3, 16.6, 0],
            [2.2, 17.4, 0],
            [0, 17.6, 0],
          ],
          undefined,
          undefined,
          false,
          6,
        );
        bag(s, cloth(0xb98246), cloth(0x8f5f30), [3, 8, 3.8], [5, 7.2, 1]);
        strap(s, cloth(0x2f4450), 1.5, 14.6, -3.4);
        s.box(orange, [1, 1, 0.4], [3.2, 14.6, 0.2], undefined, 0.16);
      });
      for (const y of [2.2, 5.6, 9, 12.4]) s.rod(tube, 0.32, 6.4, [0, y, 0], [0, 0, HALF]);
      bag(s, cloth(0xc99a5c), cloth(0x9a6a36), [5.6, 7.4, 3.4], [0, 8.8, 2]);
      // A mat, lashed on over the top.
      s.rod(fibre(0x3f6076), 1.5, 8.4, [0, 14.9, 1.7], [0, 0, HALF], 0.3);
      for (const x of [-2.5, 2.5]) s.ring(cloth(0xf06a2c), 1.56, 0.2, [x, 14.9, 1.7], [0, 0, HALF]);
      s.box(tube, [6.8, 0.5, 4], [0, 4.4, 1.9], undefined, 0.2);
    },
  ],
  itm_wide_frame: [
    0.42,
    (s) => {
      s.unit = 1.6;
      const tube = brushed(0xb9a6e4, 0.3);
      s.both(() => {
        s.hose(
          tube,
          0.4,
          [
            [4.6, 0.4, -0.4],
            [5.2, 6, 0],
            [5.4, 13, 0],
            [4.8, 17.4, 0],
            [3, 18.8, 0],
            [0, 19.2, 0],
          ],
          undefined,
          undefined,
          false,
          6,
        );
        bag(s, cloth(0x7d6fa6), cloth(0x57497e), [3.2, 6.4, 4], [7, 11.6, 1.2]);
        bag(s, cloth(0x8d7fb6), cloth(0x57497e), [3.4, 5, 4.2], [7, 4.6, 1.2]);
        strap(s, cloth(0x2c2a44), 2, 16, -3.4);
      });
      // Strung with floss in place of rungs, so that it weighs nothing.
      for (let i = 0; i < 13; i++) {
        const y = 2 + i * 1.2;
        s.hose(
          gloss(0xe6dcff),
          0.09,
          [
            [-5, y, 0],
            [0, y + 0.8, 0.12],
            [5, y, 0],
          ],
          undefined,
          undefined,
          false,
          4,
        );
        s.hose(
          gloss(0xe6dcff),
          0.09,
          [
            [-4.6 + i * 0.77, 1, 0.1],
            [-4.6 + i * 0.77, 17.5 - 0.09 * (i - 6) ** 2, 0.1],
          ],
          undefined,
          undefined,
          false,
          4,
        );
      }
      bag(s, cloth(0x9d8fc8), cloth(0x57497e), [8, 9.6, 4], [0, 9.4, 2.4]);
      bag(s, cloth(0x7d6fa6), cloth(0x57497e), [6.4, 3, 3.4], [0, 16.2, 2]);
      s.box(tube, [10, 0.5, 4.6], [0, 4, 2.2], undefined, 0.2);
      s.box(ivory, [2.6, 1.2, 0.16], [0, 7, 4.62], undefined, 0.06);
    },
  ],
  itm_silk_frame: [
    0.42,
    (s) => {
      // Hoops of wood with silk between them, which floats up.
      s.unit = 1.6;
      const wood = fibre(0x9a6a42);
      for (const [i, y] of [1.6, 5.4, 9.4, 13.4].entries()) {
        const r = [5.2, 6, 5.55, 4.1][i] ?? 4;
        s.ring(wood, r, 0.36, [0, y, 1]);
      }
      const width = along([4, 4.6, 5.3, 5.3, 4.9, 4.2, 3.3]);
      s.sheet(
        { ...cloth(0xffdcb6), rough: 0.55 },
        (u, v) => {
          const a = u * TAU;
          const r = width(v) + 0.1 + 0.34 * abs(sin(v * PI * 3)) + 0.1 * sin(a * 9);
          return [cos(a) * r, 1.4 + v * 13, 1 - sin(a) * r];
        },
        54,
        30,
        0.2,
        undefined,
        undefined,
        true,
      );
      s.sheet(
        { ...cloth(0xfff0dc), rough: 0.5 },
        (u, v) => {
          const a = u * TAU;
          const r = 3.4 * (1 - v) ** 0.5 + 0.15;
          return [
            cos(a) * r + 0.9 * v * v,
            14.2 + 4.8 * v ** 0.8 + 0.25 * sin(a * 5) * v,
            1 - sin(a) * r,
          ];
        },
        40,
        14,
        0.18,
        undefined,
        undefined,
        true,
      );
      s.round(
        6,
        () =>
          s.hose(
            wood,
            0.26,
            Array.from({ length: 9 }, (_, i): Triple => [0, 0.8 + i * 1.65, width(i / 8) + 0.8]),
          ),
        0.3,
      );
      for (let i = 0; i < 3; i++)
        s.sheet(
          { ...cloth(0xffe6c8), rough: 0.5 },
          (u, v) => [
            -1.6 + i * 1.6 + (u - 0.5) * (0.9 - 0.6 * v) + 0.6 * sin(v * 5 + i),
            17.6 + v * (4 + i * 0.7),
            1 + 0.7 * sin(v * 4 + i * 2),
          ],
          3,
          14,
          0.09,
        );
      s.both(() => strap(s, cloth(0x6a4a34), 2, 13.4, -6.4));
      s.ring(brass, 3.7, 0.2, [0, 14.2, 1]);
    },
  ],
  itm_sail_mantle: [
    0.46,
    (s) => {
      // One wing is folded and one half open.
      const rib = brushed(0x7d6da8, 0.35);
      s.box(rib, [3.4, 9.6, 1.6], [0, 7, 0], undefined, 0.6);
      s.box(paint(0x56477e), [2.4, 7.4, 0.5], [0, 7, 0.8], undefined, 0.2);
      s.ring(brass, 0.95, 0.2, [0, 9, 1.15], [HALF, 0, 0]);
      s.rod(light(0xe3d4ff, 0.7), 0.6, 0.3, [0, 9, 1.1], [HALF, 0, 0]);
      const wing = (side: number, spread: number) => {
        const tips = Array.from({ length: 6 }, (_, i): Triple => {
          const a = HALF - 0.12 - i * spread;
          const long = 13 - i * 0.9;
          return [
            side * (1.6 + cos(a) * long),
            10.6 + sin(a) * long,
            -0.3 - i * 0.22 * (spread < 0.2 ? 1 : 0.5),
          ];
        });
        const root: Triple = [side * 1.5, 10.6, -0.2];
        for (const tip of tips)
          s.hose(
            rib,
            0.22,
            [
              root,
              [(root[0] + tip[0]) / 2, (root[1] + tip[1]) / 2 + 0.6, (root[2] + tip[2]) / 2 + 0.35],
              tip,
            ],
            undefined,
            undefined,
            false,
            5,
          );
        for (let i = 0; i + 1 < tips.length; i++) {
          const [p, q] = [tips[i] ?? root, tips[i + 1] ?? root];
          s.sheet(
            { ...cloth(i % 2 ? 0xd6c5f6 : 0xc3acee), rough: 0.6 },
            (u, v) => {
              const sag = 1 - 0.16 * sin(u * PI) * v;
              const at = (k: 0 | 1 | 2) => root[k] + (p[k] + (q[k] - p[k]) * u - root[k]) * v * sag;
              return [
                at(0),
                at(1) + 0.55 * sin(v * PI) * (1 - 0.4 * sin(u * PI)),
                at(2) - 0.5 * sin(u * PI) * v + 0.33 * sin(v * PI),
              ];
            },
            8,
            14,
            0.09,
          );
        }
      };
      wing(1, 0.42);
      wing(-1, 0.13);
      s.both(() => {
        strap(s, cloth(0x3a3154), 0.8, 11, -3);
        s.box(orange, [0.7, 1.2, 0.4], [1.2, 4, 0.9], undefined, 0.14);
      });
      s.box(dark, [6, 1, 3.4], [0, 1.9, 0], undefined, 0.35);
    },
  ],
};

/** One fin, standing on its heel strap with the blade up. */
function fin(s: Smith, foot: Finish, blade: (s: Smith) => void): void {
  s.sheet(
    foot,
    (u, v) => {
      const a = u * TAU;
      const r = 1.75 + 0.25 * sin(v * PI);
      return [cos(a) * r, 0.4 + v * 5.4, 0.2 - sin(a) * r * (0.78 - 0.32 * v)];
    },
    24,
    12,
    0.34,
    undefined,
    undefined,
    true,
  );
  s.hose(rubber(0x2a353b), 0.34, [
    [1.7, 1.5, -0.3],
    [1.6, 0.6, -2],
    [0, 0.4, -2.7],
    [-1.6, 0.6, -2],
    [-1.7, 1.5, -0.3],
  ]);
  s.both(() => s.box(orange, [0.5, 1.3, 1], [1.95, 1.5, -0.3], undefined, 0.2));
  blade(s);
}
const pair = (s: Smith, one: () => void) => {
  s.group([-3.5, 0, 0.6], [-0.1, 0.12, 0.09], 1, one);
  s.group([3.4, 0, -0.6], [-0.1, -0.16, -0.12], 1, one);
};

const feet: Models = {
  itm_swim_fins: [
    0.4,
    (s) => {
      pair(s, () => {
        fin(s, dark, () => {
          const width = along([1.7, 2.1, 2.5, 2.85, 3.1, 3.2]);
          s.sheet(
            { ...rubber(0x35a8c4), rough: 0.4 },
            (u, v) => {
              const x = u * 2 - 1;
              return [
                x * width(v),
                5.2 + v * 11.6 - 0.9 * v * x * x + (v > 0.95 ? 0.5 * abs(x) : 0),
                0.35 * cos(x * PI * 2) * (0.3 + v * 0.5) + 1.1 * v * v,
              ];
            },
            26,
            20,
            0.34,
          );
          s.both(() =>
            s.hose(
              rubber(0x1c262d),
              0.36,
              Array.from({ length: 8 }, (_, i): Triple => {
                const v = i / 7;
                return [width(v), 5 + v * 11, 0.3 * (0.3 + v * 0.5) + 1.1 * v * v];
              }),
            ),
          );
          for (const x of [-0.33, 0.33])
            s.hose(
              rubber(0x2486a3),
              0.22,
              Array.from({ length: 7 }, (_, i): Triple => {
                const v = 0.05 + i * 0.12;
                return [x * width(v), 5.2 + v * 11.6, 0.2 + 1.1 * v * v];
              }),
            );
          s.box(orange, [2.6, 0.8, 0.5], [0, 6.4, 0.42], undefined, 0.2);
        });
      });
    },
  ],
  itm_lace_fins: [
    0.44,
    (s) => {
      pair(s, () => {
        fin(s, rubber(0x6a5638), () => {
          const width = along([1.6, 2.4, 3.1, 3.6, 3.5, 2.4]);
          const at = (x: number, v: number): Triple => [
            x * width(v),
            5 + v * 13 - 1.5 * v * x * x,
            1.3 * v * v,
          ];
          for (const x of [-1, -0.5, 0, 0.5, 1])
            s.hose(
              gloss(0xbfe4f0),
              0.26 - 0.05 * abs(x),
              Array.from({ length: 10 }, (_, i): Triple => at(x, i / 9)),
            );
          // Lace between the ribs: loops that hang on each other.
          for (let row = 0; row < 13; row++)
            for (let i = 0; i < 8; i++) {
              const v = 0.05 + row * 0.072;
              const x = -0.875 + i * 0.25 + (row % 2) * 0.125;
              if (abs(x) > 0.95) continue;
              const [px, py, pz] = at(x, v);
              s.add(
                loop(0.125 * width(v) + 0.09, 0.52),
                paint(0xf0deae, 0.55),
                [px, py, pz],
                [-2.2 * v * 0.09, 0, 0],
              );
            }
          s.box(gold, [2.8, 0.7, 0.5], [0, 5.6, 0.2], undefined, 0.2);
        });
      });
    },
  ],
  itm_trail_soles: [
    0.33,
    (s) => {
      const outline = (grow: number): Pair[] =>
        Array.from({ length: 40 }, (_, i): Pair => {
          const a = (i / 40) * TAU;
          const y = sin(a);
          const wide = 1.75 + 0.42 * sin(y * 1.9 + 0.1) + (y < -0.3 ? 0.1 : 0);
          return [cos(a) * abs(cos(a)) ** -0.25 * (wide + grow) + 0.35 * y * y, y * (5.8 + grow)];
        });
      // One shows its spring, the other its grip.
      s.group([-2.6, 0.4, 0.6], [0, 0.14, 0], 1, () => {
        s.slab(rubber(0x9c5732), outline(0), 1, [0, 0.55, 0], [-HALF, 0, 0], 0.2);
        s.slab(metal(0xc3ced4, 0.25), outline(-0.35), 0.24, [0, 1.35, 0], [-HALF, 0, 0], 0.06);
        for (const z of [-3.8, -2.5, 2.6, 3.9])
          s.sheet(
            steel,
            (u, v) => [(u - 0.5) * 2, 1.45 + 0.75 * sin(v * PI), z + (v - 0.5) * 1.5],
            3,
            10,
            0.16,
          );
        s.slab(cloth(0xc97b4c), outline(-0.1), 0.5, [0, 2.4, 0], [-HALF, 0, 0], 0.18);
        s.slab(orange, many(30, 1), 0.1, [0.1, 2.7, 3.7], [-HALF, 0, 0], 0.03);
        for (const z of [-2.8, 1.2])
          s.sheet(
            cloth(0x3a4a52),
            (u, v) => {
              const a = v * PI;
              return [cos(a) * 2.4, 2 + sin(a) * 2.5, z + (u - 0.5) * 1.3];
            },
            3,
            20,
            0.24,
          );
        s.box(steel, [1, 0.4, 1.6], [0.8, 4.45, -2.8], [0, 0, -0.35], 0.12);
      });
      s.group([3, 5.4, -1.6], [0.35 - HALF * 0.35, -0.3, 0.12], 1, () => {
        s.slab(rubber(0x9c5732), outline(0), 1, [0, 0, 0], undefined, 0.2);
        for (let row = 0; row < 9; row++)
          for (const side of [-1, 1]) {
            const y = -4.7 + row * 1.16;
            if (abs(y) < 0.7) continue;
            s.box(
              rubber(0xc97b4c),
              [1.35, 0.55, 0.62],
              [side * 0.92 + 0.3 * (y / 6) ** 2, y, 0.72],
              [0, 0, side * 0.4],
              0.12,
            );
          }
        s.box(ivory, [1.8, 0.6, 0.2], [0.05, 0, 0.55], undefined, 0.08);
      });
    },
  ],
};
/** One loop of lace: a flat ring that is a little taller than wide. */
const loop = (r: number, high: number) => new TorusGeometry(r, 0.09, 5, 12).scale(1, high / r, 1);

const breathing: Models = {
  itm_rebreather: [
    0.34,
    (s) => {
      // The mask, and the box with its two canisters behind it.
      s.sheet(
        dark,
        (u, v) => {
          const a = u * TAU;
          const r = 1 + 0.16 * sin(v * PI);
          return [
            cos(a) * 3.6 * r * (1 - 0.1 * v),
            7.4 + sin(a) * 2.7 * r * (1 - 0.1 * v) - (sin(a) < 0 ? abs(cos(a)) ** 3 * -0.4 : 0),
            2 + v * 2.2,
          ];
        },
        40,
        8,
        0.4,
        undefined,
        undefined,
        true,
      );
      s.slab(
        glass(0xb7e6e2, 0.04),
        many(36, 1).map(([x, y]) => [x * 3.1, y * 2.25] as const),
        0.3,
        [0, 7.4, 4.1],
        undefined,
        0.08,
      );
      s.slab(
        orange,
        many(36, 1).map(([x, y]) => [x * 3.5, y * 2.62] as const),
        0.36,
        [0, 7.4, 3.95],
        undefined,
        0.12,
        [],
      );
      s.slab(
        paint(0x1b3038),
        many(36, 1).map(([x, y]) => [x * 2.95, y * 2.1] as const),
        0.1,
        [0, 7.4, 4.12],
        undefined,
        0.02,
      );
      s.rod(steel, 1.15, 1.4, [0, 4.4, 4], [HALF, 0, 0]);
      s.round(1, () => {
        for (let i = 0; i < 4; i++) s.box(dark, [1.4, 0.13, 0.1], [0, 3.95 + i * 0.3, 4.7]);
      });
      s.both(() => {
        s.rod(paint(0x7fd6c2, 0.35), 1.4, 6, [4.4, 3.6, -1.6], undefined, 0.4);
        for (const y of [1.6, 5.6]) s.ring(navy, 1.42, 0.2, [4.4, y, -1.6]);
        s.rod(steel, 0.8, 0.8, [4.4, 6.8, -1.6]);
        // Ribbed hoses, one to breathe in by and one to breathe out.
        const line = (t: number): Triple => [
          4.4 - 3.4 * t * t,
          7.2 + 1.6 * sin(t * PI) - 2.8 * t,
          -1.6 + 5.4 * t,
        ];
        s.hose(
          rubber(0x2c3a42),
          0.5,
          Array.from({ length: 9 }, (_, i) => line(i / 8)),
        );
        for (let i = 1; i < 14; i++) {
          const [x, y, z] = line(i / 14);
          const [x1, y1, z1] = line(i / 14 + 0.01);
          s.group([x, y, z], [0, Math.atan2(x1 - x, z1 - z), 0], 1, () =>
            s.ring(rubber(0x1c262d), 0.52, 0.12, undefined, [
              HALF - Math.atan2(y1 - y, Math.hypot(x1 - x, z1 - z)),
              0,
              0,
            ]),
          );
        }
      });
      s.box(ivory, [6.6, 5.6, 2.4], [0, 3.4, -1.7], undefined, 0.7);
      s.box(light(0x8df1e0, 0.8), [1.8, 0.4, 0.1], [0, 5.6, -0.48]);
      s.sheet(
        cloth(0x3a4a52),
        (u, v) => {
          const a = 0.15 + v * (PI - 0.3);
          return [cos(a) * 3.9, 7.8 + (u - 0.5) * 0.9 + 0.5 * sin(a), 2 - sin(a) * 4.4];
        },
        3,
        26,
        0.24,
      );
    },
  ],
  itm_long_breather: [
    0.36,
    (s) => {
      s.group([0, 5.8, 1.6], [0, 0, 0], 1, () => {
        s.sheet(
          { ...gloss(0x5f8f7a), rough: 0.35 },
          (u, v) => {
            const a = u * TAU;
            const r = 1 - 0.32 * v;
            return [cos(a) * 3.2 * r, sin(a) * 2.9 * r - 0.3, v * 2.8];
          },
          36,
          10,
          0.4,
          undefined,
          undefined,
          true,
        );
        s.rod(brass, 1.9, 0.9, [0, -0.3, 3], [HALF, 0, 0]);
        s.lathe(
          brass,
          [
            [0, 0],
            [1.3, 0],
            [1.3, 0.3],
            [0, 0.35],
          ],
          [0, -0.3, 3.4],
          [HALF, 0, 0],
        );
        s.round(1, () => {
          for (let i = 0; i < 6; i++)
            s.hose(
              gold,
              0.09,
              [
                [0, -0.3, 3.8],
                [cos(i * 1.047) * 0.6, -0.3 + sin(i * 1.047) * 0.6, 3.8],
                [cos(i * 1.047 + 0.4) * 1.15, -0.3 + sin(i * 1.047 + 0.4) * 1.15, 3.75],
              ],
              undefined,
              undefined,
              false,
              3,
            );
        });
      });
      // Two lungs of skin that fill in turn, and warm stone between them.
      s.both((side) => {
        const full = side > 0 ? 1 : 0.8;
        s.ball({ ...gloss(0x93cfae), rough: 0.35 }, [2 * full, 3.5, 1.8 * full], [4.5, 4, -2]);
        for (let i = 0; i < 5; i++)
          s.ring(gloss(0x5c9a7c), 1.94 * full * Math.sqrt(1 - ((i - 2) / 3.1) ** 2), 0.13, [
            4.5,
            4 + (i - 2) * 1.1,
            -2,
          ]);
        s.rod(brass, 0.95, 0.7, [4.5, 7.5, -2]);
        const line = (t: number): Triple => [
          4.5 - 2.2 * t * t,
          7.8 + 1.9 * sin(t * PI) - 1.7 * t,
          -2 + 4.2 * t,
        ];
        s.hose(
          fibre(0xb98a5a),
          0.55,
          Array.from({ length: 9 }, (_, i) => line(i / 8)),
        );
        for (let i = 0; i < 7; i++) s.ball(brass, 0.62, line(0.06 + i * 0.145));
      });
      s.rod(stone(0xb85a34, 0.6), 1.7, 6, [0, 3.6, -2.4], undefined, 0.4);
      for (const y of [1.6, 3.6, 5.6]) s.ring(brass, 1.74, 0.2, [0, y, -2.4]);
      s.box(light(0xff9a52, 0.9), [0.5, 3, 0.2], [0, 3.6, -0.72], undefined, 0.08);
      s.box(rubber(0x35454c), [9.6, 0.7, 4], [0, 0.35, -2], undefined, 0.3);
      s.sheet(
        cloth(0x5a4632),
        (u, v) => {
          const a = 0.1 + v * (PI - 0.2);
          return [cos(a) * 3.4, 6.4 + (u - 0.5) * 0.9 + 1.6 * sin(a), 1.8 - sin(a) * 3.2];
        },
        3,
        26,
        0.24,
      );
    },
  ],
};

/** The real one: its body, its strip of lamps and its blades. */
function skimmer(s: Smith, long: boolean): void {
  const model = skimmerModel(long);
  s.group([0, 0.12, 0], [0.24, 0, 0], 1, () => {
    const [frame] = model.root.children;
    for (const part of frame?.children ?? []) {
      if (!(part instanceof Mesh)) continue;
      const shape = (part as Mesh).geometry.clone();
      const at = part.position.toArray();
      const turn: Triple = [0, HALF + 0.35, 0];
      s.group([0, 0, 0], turn, 1, () => {
        if (shape.hasAttribute('normal')) same(s, shape, at);
      });
    }
  });
  model.dispose();
  s.box(navy, [0.3, 0.02, 0.2], [0, 0.0, 0], [0, 0.35, 0], 0.008);
  s.box(slate, [0.05, 0.09, 0.12], [0, 0.045, 0], [0, 0.35, 0], 0.012);
}
const drives: Models = {
  itm_skimmer: [
    0.4,
    (s) => {
      skimmer(s, false);
    },
  ],
  itm_long_skimmer: [
    0.42,
    (s) => {
      skimmer(s, true);
      // Magnets round its bearings, and the board and second cell that make it go further.
      s.group([0, 0.12, 0], [0.24, 0, 0], 1, () => {
        s.group([0, 0, 0], [0, 0.35, 0], 0.01, () => {
          s.both(() => {
            s.group([17, 0, -7], [HALF, 0, 0], 1, () => {
              s.round(10, () => s.box(copper, [2.6, 3.4, 1.1], [0, 0, 10.2], undefined, 0.3));
              s.ring(steel, 10.6, 0.35, [0, 2.2, 0]);
              s.ring(steel, 10.6, 0.35, [0, -2.2, 0]);
            });
          });
          s.box(navy, [7, 3.4, 13], [0, 6.6, -8], [0.1, 0, 0], 1.1);
          s.box(light(0x67d8ff, 0.9), [4.6, 0.3, 1.2], [0, 8.4, -3.6], [0.1, 0, 0], 0.1);
          for (let i = 0; i < 4; i++)
            s.box(slate, [7.3, 0.6, 1], [0, 8, -7 - i * 1.9], [0.1, 0, 0], 0.2);
        });
      });
    },
  ],
  itm_pearl_skimmer: [
    0.44,
    (s) => {
      s.group([0, 5.4, 0], [0.3, 0.3, 0], 1, () => {
        // Along Z, with its nose away from whoever holds it.
        s.ball(paint(0xe9eefa, 0.18), [1.9, 1.4, 6.6], [0, 0, 0.6]);
        s.ball(metal(0xb8324c, 0.25), [1.3, 0.9, 2.6], [0, -0.35, 5]);
        s.box(gold, [0.36, 0.3, 8], [0, 1.3, 0.4], undefined, 0.12);
        s.both(() => {
          s.group([5.4, 0, 0.8], [HALF, 0, 0], 1, () => {
            s.lathe(
              paint(0xd6e0fa, 0.2),
              [
                [2.3, -2.2],
                [2.75, -2.1],
                [3.05, -0.6],
                [2.9, 1.3],
                [2.6, 2.2],
                [2.35, 2],
                [2.4, -0.2],
                [2.3, -2.2],
              ],
              undefined,
              undefined,
              48,
            );
            s.ring(gold, 2.62, 0.18, [0, 2.15, 0]);
            s.ring(gold, 2.55, 0.18, [0, -2.15, 0]);
            // The pearl turns, and leaning vanes turn with it.
            s.ball({ ...light(0xf2f4ff, 0.35), rough: 0.08 }, 1.05);
            s.round(7, () =>
              s.sheet(
                gloss(0x9fb6e6),
                (u, v) => [(u - 0.5) * 1.1, (u - 0.5) * (1.6 - 0.6 * v), 0.95 + v * 1.4],
                4,
                5,
                0.12,
              ),
            );
          });
          s.hose(paint(0xe9eefa, 0.18), 0.55, [
            [1.2, 0.2, 0.4],
            [2.2, 0.55, 0.6],
            [3, 0.3, 0.8],
          ]);
          s.hose(gold, 0.3, [
            [1.5, 0.3, -2.6],
            [2.9, 0.7, -4],
            [3.4, -0.6, -4.6],
          ]);
          s.hose(rubber(0x27304a), 0.55, [
            [3.4, -0.2, -4.6],
            [3.45, -1.4, -4.7],
            [3.4, -2.8, -4.6],
          ]);
        });
        for (let i = 0; i < 7; i++)
          s.box(
            light(0xbfd4ff, 1),
            [0.28, 0.2, 0.6],
            [-0.95 + i * 0.32, 1.2 - 0.2 * abs(i - 3) * 0.4, -4],
            [-0.4, 0, 0],
          );
      });
      s.box(navy, [7, 0.7, 5], [0, 0.35, 0.4], [0, 0.3, 0], 0.3);
      s.box(slate, [1.4, 3.6, 2.6], [0, 2.2, 0.2], [0, 0.3, 0], 0.4);
    },
  ],
};

export const wear: Models = { ...suits, ...garments, ...packs, ...feet, ...breathing, ...drives };
