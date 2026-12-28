import type { BufferGeometry } from 'three';
import { crystal, halo, inCorner, onFloor, paints, pull, type Triple } from './cabin-bits';
import { front } from './cabin-kitchen';
import { Forge } from './forge';
import { Joiner, made, rounded, TAU, through, type Look } from './joinery';

/**
 * The bench where finds are looked into, and the table that shows them in light. What hands do with
 * the wheel of the microscope and the rim of the table is in home-grasps.ts.
 */
interface Fitting {
  readonly cabin: BufferGeometry;
  readonly glow: BufferGeometry;
}
const { cos, PI, sin } = Math;
const { cream, pale, orange, grey, steel, brass, rubber, oak, dark, iron, hide, sea } = paints;
const out: Triple = [0, 0, -PI / 2];
const across: Triple = [PI / 2, 0, 0];
const black: Look = { tint: 0x22292e, of: made.enamel, gloss: 0.55 };
const lens: Look = { tint: 0x0d1b22, of: made.enamel, gloss: 0.95 };
const clear: Look = { tint: 0xcfe0de, of: made.enamel, gloss: 0.95 };

/** A heavy foot, an arm that bends over the stage, and a nose with three lenses. */
function microscope(j: Joiner, g: Forge): void {
  const paint: Look = { ...cream, gloss: 0.6 };
  const foot = rounded(
    [
      [-0.105, -0.06, 0.02],
      [0.02, -0.085, 0.04],
      [0.105, -0.07, 0.03],
      [0.105, 0.07, 0.03],
      [0.02, 0.085, 0.04],
      [-0.105, 0.06, 0.02],
    ],
    4,
  );
  j.board(black, foot, 0.032, {
    at: [-0.035, 0.917, 0],
    turn: [-PI / 2, 0, 0],
    edge: 0.007,
  });
  const arm = rounded(
    [
      [-0.139, 0.93],
      [-0.09, 0.93],
      [-0.086, 1.07, 0.06],
      [-0.03, 1.165, 0.02],
      [-0.03, 1.226, 0.02],
      [-0.078, 1.226, 0.05],
      [-0.136, 1.13, 0.08],
    ],
    5,
  );
  j.board(paint, arm, 0.048, { edge: 0.006 });
  // The wheels that move the stage: a large one for the way there, and a small one for the rest.
  j.turned(
    black,
    [
      [0, -0.052],
      [0.024, -0.051],
      [0.0265, -0.047],
      [0.0265, -0.032],
      [0.02, -0.029],
      [0.02, 0.029],
      [0.0265, 0.032],
      [0.0265, 0.047],
      [0.024, 0.051],
      [0, 0.052],
    ],
    { at: [-0.115, 1.04, 0], turn: across, sides: 24 },
  );
  j.turned(
    brass,
    [
      [0, -0.0625],
      [0.011, -0.062],
      [0.0135, -0.059],
      [0.0135, 0.059],
      [0.011, 0.062],
      [0, 0.0625],
    ],
    { at: [-0.115, 1.04, 0], turn: across, sides: 18 },
  );
  // The stage, and a slide held down by two clips.
  j.block(black, [0.12, 0.013, 0.13], { at: [-0.018, 1.0055, 0], edge: 0.004 });
  j.block(black, [0.04, 0.03, 0.036], { at: [-0.08, 0.994, 0], edge: 0.004 });
  j.block(clear, [0.028, 0.0025, 0.082], { at: [-0.01, 1.0133, 0], edge: 0, bare: '-y' });
  j.block({ tint: 0x7a3d52, of: made.enamel, gloss: 0.9 }, [0.014, 0.0006, 0.016], {
    at: [-0.01, 1.0149, 0],
    edge: 0,
    bare: '-y',
  });
  for (const side of [-1, 1]) {
    j.block(steel, [0.05, 0.0014, 0.006], { at: [-0.032, 1.0158, side * 0.033], edge: 0 });
    j.turned(
      steel,
      [
        [0.0055, 0],
        [0.0055, 0.005],
        [0, 0.006],
      ],
      { at: [-0.058, 1.012, side * 0.033], sides: 10 },
    );
  }
  j.turned(
    black,
    [
      [0.018, 0],
      [0.022, 0.006],
      [0.022, 0.03],
      [0.026, 0.034],
    ],
    { at: [-0.012, 0.966, 0], sides: 18 },
  );
  // The lamp that shines up through it.
  j.turned(
    brass,
    [
      [0.031, 0],
      [0.031, 0.006],
      [0.028, 0.009],
      [0.022, 0.009],
    ],
    { at: [-0.012, 0.932, 0], sides: 22 },
  );
  g.tube(0xdff6ff, 0.0225, 0.0225, 0.004, 18, { at: [-0.012, 0.9385, 0], grain: 0 });
  // The nose.
  const nose: Triple = [-0.012, 1.14, 0];
  j.turned(
    paint,
    [
      [0.024, 0.026],
      [0.036, 0.034],
      [0.037, 0.05],
      [0.037, 0.082],
      [0.033, 0.088],
      [0, 0.089],
    ],
    { at: nose, sides: 26 },
  );
  j.turned(
    black,
    [
      [0, 0.002],
      [0.026, 0.004],
      [0.034, 0.014],
      [0.034, 0.026],
      [0.028, 0.03],
    ],
    { at: nose, sides: 24 },
  );
  for (const [i, [long, tint]] of (
    [
      [0.07, 0xd8622f],
      [0.044, 0xc79245],
      [0.054, 0x4a7f9a],
    ] as const
  ).entries()) {
    const a = (i / 3) * TAU;
    j.group(
      {
        at: [-0.012 + cos(a) * 0.018, 1.148, sin(a) * 0.018],
        turn: [-sin(a) * 0.24, 0, cos(a) * 0.24],
      },
      () => {
        j.turned(
          steel,
          [
            [0, -long],
            [0.005, -long],
            [0.0075, -long + 0.012],
            [0.011, -long + 0.018],
            [0.011, 0],
          ],
          { sides: 14 },
        );
        j.turned(
          { tint, of: made.enamel, gloss: 0.5 },
          [
            [0.0114, -long + 0.024],
            [0.0114, -long + 0.031],
          ],
          { sides: 14 },
        );
      },
    );
  }
  // Two eyepieces, tipped towards whoever sits there.
  j.block(paint, [0.078, 0.046, 0.092], {
    at: [-0.002, 1.247, 0],
    edge: 0.016,
    steps: 3,
    bare: '-y',
  });
  for (const z of [-0.026, 0.026])
    j.group({ at: [0.015, 1.256, z], turn: [0, 0, -0.75] }, () => {
      j.turned(
        paint,
        [
          [0.0185, 0],
          [0.0165, 0.06],
        ],
        { sides: 18 },
      );
      j.turned(
        steel,
        [
          [0.0145, 0.06],
          [0.0145, 0.07],
        ],
        { sides: 18 },
      );
      j.turned(
        black,
        [
          [0.0155, 0.07],
          [0.019, 0.074],
          [0.02, 0.092],
          [0.018, 0.096],
          [0.014, 0.094],
          [0.012, 0.088],
        ],
        { sides: 18 },
      );
      j.turned(
        lens,
        [
          [0.012, 0.088],
          [0, 0.09],
        ],
        { sides: 18 },
      );
    });
}

/** Six tubes in a rack of oak, each with something else at the bottom. */
function tubes(j: Joiner, g: Forge): void {
  const [x, z] = [-0.14, 0.42];
  for (const [y, thick] of [
    [0.908, 0.016],
    [1.0, 0.01],
  ] as const)
    j.block(oak, [0.075, thick, 0.37], { at: [x, y, z], edge: 0.003 });
  for (const side of [-1, 1])
    j.block(oak, [0.075, 0.12, 0.014], { at: [x, 0.96, z + side * 0.185], edge: 0.004 });
  for (const [i, tint] of [0x62f2d0, 0xffad42, 0x59b8ff, 0xf0c63c, 0xd98a56, 0xbfeaf2].entries()) {
    const at: Triple = [x, 0, 0.28 + i * 0.056];
    g.tube(tint, 0.0165, 0.012, 0.012, 10, { at: [x, 0.926, at[2]], grain: 0 });
    g.tube(tint, 0.0165, 0.0165, 0.036 + ((i * 5) % 4) * 0.01, 10, {
      at: [x, 0.95 + ((i * 5) % 4) * 0.005, at[2]],
      grain: 0,
    });
    j.turned(
      clear,
      [
        [0.0163, 0.94],
        [0.0163, 1.085],
        [0.0195, 1.089],
        [0.0195, 1.094],
        [0.0145, 1.094],
      ],
      { at, sides: 12 },
    );
    j.turned(
      { tint: 0x7f9592, dim: 0.6 },
      [
        [0.0145, 1.093],
        [0, 1.075],
      ],
      { at, sides: 12 },
    );
  }
}

/** The screen that draws what the bench has found. */
function screen(j: Joiner, g: Forge): void {
  const [y, z] = [1.36, -0.42];
  j.block({ ...iron, gloss: 0.45 }, [0.06, 0.52, 0.64], {
    at: [-0.36, y, z],
    edge: 0.018,
    steps: 2,
    cells: [1, 2, 2],
    bare: '-x',
  });
  j.block({ tint: 0x0b1519, dim: 0.7 }, [0.003, 0.444, 0.564], {
    at: [-0.3295, y + 0.014, z],
    edge: 0,
    bare: '-x',
  });
  const rim = rounded(
    [
      [-0.285, -0.225, 0.02],
      [0.285, -0.225, 0.02],
      [0.285, 0.225, 0.02],
      [-0.285, 0.225, 0.02],
    ],
    3,
  ).map(([w, h]): Triple => [-0.329, y + 0.014 + h, z - w]);
  const [first] = rim;
  if (first) rim.push(first);
  j.tube(steel, rim, 0.0065, { sides: 6, ring: true });
  g.box(0x0d3a44, [0.004, 0.42, 0.54], { at: [-0.328, y + 0.014, z], grain: 0 });
  for (let i = 1; i < 6; i++)
    g.box(0x155663, [0.001, 0.0016, 0.5], { at: [-0.3257, 1.2 + i * 0.062, z], grain: 0 });
  for (let i = 0; i < 9; i++)
    g.box(i % 4 === 2 ? 0xffdc97 : 0x7fe9d0, [0.004, 0.05 + ((i * 7) % 5) * 0.055, 0.03], {
      at: [-0.3245, 1.22 + ((i * 7) % 5) * 0.0275, -0.64 + i * 0.055],
      grain: 0,
    });
  g.box(0x7fe9d0, [0.002, 0.002, 0.5], { at: [-0.3245, 1.193, z], grain: 0 });
  for (const [i, tint] of [orange, brass, brass].entries())
    j.turned(
      tint,
      [
        [0.009, 0],
        [0.0085, 0.01],
        [0, 0.012],
      ],
      { at: [-0.331, 1.121, z - 0.2 + i * 0.034], turn: out, sides: 12 },
    );
}

/** What was brought home, no two filled as high, each with a lid and a paper label. */
function jars(j: Joiner): void {
  j.block(oak, [0.23, 0.026, 0.74], { at: [-0.27, 1.5, 0.36], edge: 0.007, steps: 2, bare: '-x' });
  for (const z of [0.08, 0.64]) {
    j.tube(
      brass,
      through(
        [
          [-0.38, 1.4, z],
          [-0.34, 1.41, z],
          [-0.22, 1.47, z],
          [-0.2, 1.488, z],
        ],
        8,
      ),
      0.0055,
      { sides: 8 },
    );
    j.block(brass, [0.006, 0.11, 0.02], { at: [-0.383, 1.435, z], edge: 0.002, bare: '-x' });
  }
  for (const [i, tint] of [0x7a5f86, 0xc98a4a, 0x4e6a4a, 0xb98a3e, 0x34566b].entries()) {
    const [r, high] = i % 2 ? [0.038, 0.16] : [0.05, 0.12];
    const full = high * ([0.7, 0.45, 0.8, 0.6, 0.35][i] ?? 0.5);
    const at: Triple = [-0.27, 1.513, 0.09 + i * 0.135];
    j.turned(
      { tint, of: made.enamel, gloss: 0.8 },
      [
        [r * 0.9, 0],
        [r, 0.006],
        [r, full],
      ],
      { at, sides: 16 },
    );
    j.turned(
      clear,
      [
        [r, full],
        [r, high - 0.014],
        [r * 0.84, high],
        [r * 0.84, high + 0.006],
      ],
      { at, sides: 16 },
    );
    j.turned(
      i % 2 ? { ...orange, tint: 0xc9562a } : { ...dark, tint: 0x9a7350 },
      [
        [r * 0.92, high + 0.004],
        [r * 0.94, high + 0.008],
        [r * 0.94, high + 0.022],
        [r * 0.86, high + 0.027],
        [0, high + 0.028],
      ],
      { at, sides: 16 },
    );
    // Bent round the glass.
    const [low, tall] = [high * 0.24, 0.042];
    j.turned(
      { tint: 0xefe6d0 },
      [
        [r + 0.0006, low],
        [r + 0.0006, low + tall],
      ],
      { at, sides: 5, from: -0.62, to: 0.62 },
    );
    for (const [up, wide] of [
      [0.028, 0.4],
      [0.017, 0.28],
    ] as const)
      j.turned(
        { tint: 0x5b554c },
        [
          [r + 0.0011, low + up],
          [r + 0.0011, low + up + 0.0035],
        ],
        { at, sides: 4, from: -wide, to: wide },
      );
  }
}

/** Its pages lie open where somebody was writing. */
function notes(j: Joiner): void {
  j.group({ at: [0.12, 0.9, -0.4], turn: [0, 0.25, 0] }, () => {
    j.block(hide, [0.225, 0.006, 0.33], { at: [0, 0.0035, 0], edge: 0.002, bare: '-y' });
    const lift = (z: number) =>
      0.0075 + 0.012 * Math.exp(-Math.abs(z) / 0.05) * (1 - Math.exp(-Math.abs(z) / 0.006));
    for (const side of [-1, 1])
      j.sheet(
        { tint: 0xefe7d2, dim: (_x, _y, z) => 0.72 + 0.28 * Math.min(1, Math.abs(z) / 0.02) },
        (u, v) => {
          const z = side > 0 ? 0.155 * (1 - u) : -0.155 * u;
          return [0.103 - v * 0.206, lift(z), z];
        },
        side > 0 ? [0, 0.3, 0.55, 0.75, 0.88, 0.95, 1] : [0, 0.05, 0.12, 0.25, 0.45, 0.7, 1],
        1,
      );
    for (let i = 0; i < 9; i++)
      for (const side of [-1, 1]) {
        // The left page has a drawing in its middle.
        if (side > 0 && i > 1 && i < 7) continue;
        const long = 0.1 - ((i * 7) % 4) * 0.014;
        j.block({ tint: 0x6a6860 }, [0.0014, 0.0004, long], {
          at: [-0.08 + i * 0.02, 0.0105, side * 0.092 + (side * (long - 0.1)) / 2],
          edge: 0,
          bare: '-y',
        });
      }
    for (const [r, shift] of [
      [0.034, 0],
      [0.022, 0.006],
      [0.011, 0.01],
    ] as const)
      j.tube(
        { tint: 0x3f6a72 },
        Array.from({ length: 17 }, (_, i): Triple => {
          const a = (i / 16) * TAU;
          return [cos(a) * r * 0.8 + shift, 0.0105, 0.09 + sin(a) * r];
        }),
        0.0008,
        { sides: 3, ring: true },
      );
    j.tube(
      { tint: 0xd8a03a, of: made.enamel, gloss: 0.4 },
      [
        [-0.05, 0.0155, -0.13],
        [0.09, 0.0155, -0.06],
      ],
      0.0038,
      { sides: 6 },
    );
    j.tube(
      { tint: 0xdcb98a },
      [
        [0.09, 0.0155, -0.06],
        [0.103, 0.0145, -0.0535],
      ],
      (t) => 0.0037 * (1 - 0.85 * t),
      { sides: 6 },
    );
  });
}

/** A place to find out what things are. */
export function lab(): Fitting {
  const j = new Joiner();
  const g = new Forge(0);
  const shell: Look = { ...grey, tint: 0x6f858d };
  for (const z of [-0.52, 0.52]) {
    j.block(rubber, [0.54, 0.07, 0.46], { at: [-0.1, 0.035, z], edge: 0, bare: '-x-y+y' });
    j.block(shell, [0.606, 0.775, 0.5], {
      at: [-0.082, 0.4575, z],
      edge: 0.01,
      cells: [2, 3, 1],
      bare: '-x-y+y',
    });
    j.block({ tint: 0x181d20, dim: 0.5 }, [0.003, 0.73, 0.456], {
      at: [0.222, 0.457, z],
      edge: 0,
      bare: '-x',
    });
    for (const [y, high] of [
      [0.728, 0.18],
      [0.504, 0.256],
      [0.231, 0.278],
    ] as const) {
      front(j, cream, [high, 0.452], { at: [0.237, y, z] });
      pull(j, brass, 0.12, { at: [0.25, y + high / 2 - 0.062, z] });
    }
  }
  // Between them a rail, a wall at the back and a stool that is pushed in.
  j.block(sea, [0.02, 0.5, 0.56], { at: [-0.35, 0.58, 0], edge: 0, cells: [1, 2, 2], bare: '-x' });
  j.tube(
    steel,
    [
      [-0.2, 0.2, -0.275],
      [-0.2, 0.2, 0.275],
    ],
    0.012,
    { sides: 10, open: true },
  );
  const seat: Triple = [0.06, 0, 0];
  j.turned(
    hide,
    [
      [0.145, 0.49],
      [0.164, 0.496],
      [0.172, 0.514],
      [0.168, 0.534],
      [0.15, 0.546],
      [0.09, 0.551],
      [0, 0.552],
    ],
    { at: seat, sides: 28, uv: ([x, , z]) => [x, z] },
  );
  j.turned(
    brass,
    [
      [0.171, 0.505],
      [0.1735, 0.507],
      [0.1735, 0.512],
      [0.171, 0.514],
    ],
    { at: seat, sides: 28 },
  );
  j.turned(
    black,
    [
      [0.03, 0.47],
      [0.12, 0.488],
      [0.146, 0.491],
    ],
    { at: seat, sides: 24 },
  );
  j.turned(
    steel,
    [
      [0.17, 0.006],
      [0.172, 0.014],
      [0.16, 0.024],
      [0.06, 0.042],
      [0.036, 0.056],
      [0.03, 0.08],
      [0.03, 0.27],
      [0.026, 0.276],
      [0.019, 0.278],
      [0.019, 0.475],
    ],
    { at: seat, sides: 28 },
  );
  j.turned(
    rubber,
    [
      [0.174, 0],
      [0.175, 0.008],
      [0.17, 0.012],
    ],
    { at: seat, sides: 28 },
  );
  // The top: one white slab with its front worn round, and a lip against the wall.
  j.block({ ...pale, gloss: 0.55 }, [0.745, 0.05, 1.58], {
    at: [-0.0575, 0.875, 0],
    edge: 0.013,
    steps: 2,
    cells: [3, 1, 6],
    bare: '-x',
  });
  j.block({ ...pale, gloss: 0.55 }, [0.03, 0.06, 1.56], {
    at: [-0.385, 0.925, 0],
    edge: 0.01,
    cells: [1, 1, 4],
    bare: '-x-y',
  });
  j.block(brass, [0.004, 0.008, 1.55], { at: [0.3155, 0.875, 0], edge: 0, bare: '-x' });
  // The board behind it, with holes for hooks.
  j.block({ tint: 0x4d6d7a, of: made.enamel, gloss: 0.35 }, [0.05, 0.86, 1.5], {
    at: [-0.41, 1.35, 0],
    edge: 0.008,
    cells: [1, 5, 8],
    bare: '-x',
  });
  for (let row = 0; row < 8; row++)
    for (let i = 0; i < 15; i++) {
      const [y, z] = [1.005 + row * 0.1, (i - 7) * 0.1];
      if ((z < -0.09 && y > 1.09 && y < 1.63) || (z > 0 && Math.abs(y - 1.505) < 0.05)) continue;
      j.block({ tint: 0x18272e, dim: 0.6 }, [0.0008, 0.0085, 0.0085], {
        at: [-0.3848, y, z],
        turn: [PI / 4, 0, 0],
        edge: 0,
        bare: '-x-y+y-z+z',
      });
    }
  // Pinned to it, a drawing of something found.
  j.sheet(
    { tint: 0xefe6cf },
    (u, v) => [-0.381 + 0.012 * (1 - v) ** 3, 1.13 + v * 0.2, 0.26 - u * 0.15],
    1,
    4,
    { both: true },
  );
  for (let i = 0; i < 3; i++)
    j.tube(
      { tint: [0xb5623a, 0x3f6a72, 0x6b6a5c][i] ?? 0x3f6a72 },
      Array.from({ length: 13 }, (_, k): Triple => {
        const a = (k / 12) * PI * 1.8 + i;
        const r = 0.016 + i * 0.012;
        return [-0.3785 + (i === 2 ? 0.0006 : 0), 1.245 + sin(a) * r, 0.185 + cos(a) * r];
      }),
      0.0011,
      { sides: 3, open: true },
    );
  j.turned(
    orange,
    [
      [0.007, 0],
      [0.006, 0.006],
      [0, 0.008],
    ],
    { at: [-0.381, 1.318, 0.185], turn: out, sides: 10 },
  );
  // A hook with a pair of tongs.
  j.tube(
    brass,
    through(
      [
        [-0.386, 1.21, 0.42],
        [-0.36, 1.208, 0.42],
        [-0.352, 1.222, 0.42],
      ],
      6,
    ),
    0.0028,
    { sides: 6 },
  );
  for (const side of [-1, 1])
    j.tube(
      steel,
      through(
        [
          [-0.362, 1.213, 0.42],
          [-0.362, 1.17, 0.42 + side * 0.014],
          [-0.364, 1.1, 0.42 + side * 0.011],
          [-0.364, 1.045, 0.42 + side * 0.002],
        ],
        8,
      ),
      0.003,
      { sides: 6 },
    );
  microscope(j, g);
  tubes(j, g);
  screen(j, g);
  jars(j);
  notes(j);
  // A plate for whatever is being tried, with a crystal on it.
  const plate: Triple = [0.08, 0.9, 0.4];
  j.turned(
    steel,
    [
      [0.088, 0],
      [0.092, 0.004],
      [0.092, 0.012],
      [0.086, 0.017],
      [0.07, 0.018],
    ],
    { at: plate, sides: 28 },
  );
  j.turned(
    lens,
    [
      [0.07, 0.018],
      [0, 0.018],
    ],
    { at: plate, sides: 28 },
  );
  halo(g, 0x7fd8ff, [0.071, 0.0745], [plate[0], plate[1] + 0.0186, plate[2]], 28);
  crystal(j, { tint: 0x6fc0f2, of: made.enamel, gloss: 0.95 }, 0.03, 0.082, {
    at: [plate[0], plate[1] + 0.017, plate[2]],
    turn: [0.12, 0.4, 0.1],
  });
  crystal(j, { tint: 0x9ed8f8, of: made.enamel, gloss: 0.95 }, 0.017, 0.045, {
    at: [plate[0] + 0.026, plate[1] + 0.016, plate[2] + 0.012],
    turn: [0.3, 0.2, -0.55],
  });
  // Light from a hood over it all.
  j.block(shell, [0.13, 0.035, 1.46], {
    at: [-0.33, 1.785, 0],
    edge: 0.01,
    cells: [1, 1, 4],
    bare: '-x',
  });
  g.box(0xf0fbff, [0.05, 0.01, 1.3], { at: [-0.31, 1.764, 0], grain: 0 });
  return {
    cabin: inCorner(
      j,
      ...[-0.5, 0, 0.5].map((z) => ({
        at: [-0.16, 1.66, z] as Triple,
        colour: 0xd8f0f6,
        power: 0.55,
        reach: 0.7,
      })),
    ),
    glow: g.build(0.001),
  };
}

/** A round table with a lens let into it. What it shows stands over it, in light. */
export function holoTable(): Fitting {
  const j = new Joiner();
  const g = new Forge(0);
  j.turned(
    rubber,
    [
      [0.352, 0],
      [0.356, 0.01],
      [0.35, 0.02],
    ],
    { sides: 36 },
  );
  j.turned(
    { ...iron, gloss: 0.45 },
    [
      [0.35, 0.018],
      [0.352, 0.03],
      [0.34, 0.046],
      [0.27, 0.066],
      [0.255, 0.076],
    ],
    { sides: 40 },
  );
  j.turned(
    brass,
    [
      [0.262, 0.07],
      [0.262, 0.082],
      [0.252, 0.088],
      [0.24, 0.088],
    ],
    { sides: 36 },
  );
  j.turned(
    { ...grey, tint: 0x6f858d },
    [
      [0.245, 0.086],
      [0.232, 0.1],
      [0.19, 0.18],
      [0.162, 0.3],
      [0.152, 0.42],
      [0.152, 0.5],
    ],
    { sides: 36 },
  );
  j.behind([-0.1, 0.08, -0.1], [0.1, 0.6, 0.1]);
  j.turned(
    brass,
    [
      [0.153, 0.5],
      [0.158, 0.503],
      [0.158, 0.517],
      [0.153, 0.52],
    ],
    { sides: 32 },
  );
  j.turned(
    cream,
    [
      [0.15, 0.52],
      [0.158, 0.556],
      [0.2, 0.596],
      [0.29, 0.622],
      [0.38, 0.636],
      [0.425, 0.656],
      [0.446, 0.688],
      [0.45, 0.722],
    ],
    { sides: 48 },
  );
  // Six ribs carry the bowl.
  for (let i = 0; i < 6; i++) {
    const rib = rounded(
      [
        [0.145, 0.4],
        [0.165, 0.4, 0.02],
        [0.2, 0.52, 0.12],
        [0.39, 0.622, 0.05],
        [0.4, 0.642],
        [0.3, 0.632],
        [0.19, 0.6, 0.05],
        [0.145, 0.53],
      ],
      5,
    );
    j.board(orange, rib, 0.026, { turn: [0, ((i + 0.5) / 6) * TAU, 0], edge: 0.006 });
  }
  // The rim is one ring of oak, where hands lie. Brass keeps it off the lens.
  j.turned(
    { ...oak, tint: 0xa87b52 },
    [
      [0.447, 0.716],
      [0.459, 0.722],
      [0.463, 0.735],
      [0.459, 0.748],
      [0.448, 0.7545],
      [0.42, 0.7555],
      [0.411, 0.752],
      [0.409, 0.744],
    ],
    { sides: 48 },
  );
  j.turned(
    brass,
    [
      [0.41, 0.7485],
      [0.4, 0.7485],
      [0.397, 0.746],
      [0.397, 0.74],
    ],
    { sides: 48 },
  );
  j.turned(
    lens,
    [
      [0.4, 0.742],
      [0.3, 0.7425],
      [0.06, 0.743],
    ],
    { sides: 48 },
  );
  j.turned(
    brass,
    [
      [0.066, 0.7425],
      [0.066, 0.747],
      [0.062, 0.749],
      [0.056, 0.748],
    ],
    { sides: 24 },
  );
  halo(g, 0x7ff5e6, [0.38, 0.388], [0, 0.7445, 0], 48);
  halo(g, 0x3fb7b0, [0.238, 0.242], [0, 0.7445, 0], 40);
  halo(g, 0x276f70, [0.15, 0.1525], [0, 0.7447, 0], 32);
  g.tube(0xcffff6, 0.056, 0.056, 0.004, 24, { at: [0, 0.745, 0], grain: 0 });
  for (let i = 0; i < 24; i++) {
    const turn = (i / 24) * TAU;
    g.box(i % 6 ? 0x3fb7b0 : 0xffc27a, [i % 6 ? 0.022 : 0.04, 0.002, 0.004], {
      at: [cos(turn) * 0.33, 0.7445, -sin(turn) * 0.33],
      turn: [0, turn, 0],
      grain: 0,
    });
  }
  // On two sides a small plate with a knob to turn the picture and two lamps.
  for (const turn of [0, PI])
    j.group({ turn: [0, turn, 0] }, () => {
      j.group({ at: [0.4475, 0.692, 0], turn: [0, 0, -0.12] }, () => {
        j.block(brass, [0.006, 0.042, 0.15], { edge: 0.002, bare: '-x' });
        j.turned(
          black,
          [
            [0.0165, 0],
            [0.0165, 0.003],
            [0.0135, 0.006],
            [0.0125, 0.018],
            [0, 0.02],
          ],
          { at: [0.003, 0, 0.04], turn: out, sides: 18 },
        );
        for (const [z, tint] of [
          [-0.005, 0x9af0d8],
          [-0.03, 0x9af0d8],
          [-0.055, 0xffcf7d],
        ] as const)
          j.turned(
            { tint, of: made.enamel, gloss: 0.8 },
            [
              [0.0065, 0],
              [0.005, 0.004],
              [0, 0.005],
            ],
            { at: [0.003, 0, z], turn: out, sides: 10 },
          );
      });
    });
  return {
    cabin: onFloor(j, { at: [0, 1.0, 0], colour: 0x7ff5e6, power: 0.45, reach: 0.4 }),
    glow: g.build(0.001),
  };
}
