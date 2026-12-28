import type { BufferGeometry } from 'three';
import { blade, grip, inCorner, paints, pull, unlit, type Triple } from './cabin-bits';
import { Forge } from './forge';
import { dice, Joiner, made, rounded, TAU, through, type Look, type Placing } from './joinery';

/**
 * Where a home cooks and where it grows its salad. Both stand with their backs to -X and face +X,
 * on a floor at 0. What a hand takes hold of there is in home-grasps.ts.
 */
interface Fitting {
  readonly cabin: BufferGeometry;
  readonly glow: BufferGeometry;
}
const { abs, cos, max, PI, sign, sin } = Math;
const { cream, orange, grey, steel, brass, rubber, oak, dark, iron, rust, soil, leaf } = paints;
/** Upright things laid down along X, and along Z. */
const out: Triple = [0, 0, -PI / 2];
const across: Triple = [PI / 2, 0, 0];
const gap: Look = { tint: 0x181d20, dim: 0.5 };

/** The front of a door or a drawer that faces +X, with a field pressed into it to keep it stiff. */
export function front(
  j: Joiner,
  look: Look,
  [high, wide]: readonly [number, number],
  placing: Placing,
): void {
  j.group(placing, () => {
    j.block(look, [0.026, high, wide], { edge: 0.008, cells: [1, 2, 2], bare: '-x' });
    const [w, h] = [wide / 2 - 0.036, high / 2 - 0.036];
    const line = rounded(
      [
        [-w, -h, 0.026],
        [w, -h, 0.026],
        [w, h, 0.026],
        [-w, h, 0.026],
      ],
      2,
    ).map(([z, y]): Triple => [0.0118, y, -z]);
    const [first] = line;
    if (first) line.push(first);
    j.tube({ ...look, dim: 0.86 }, line, 0.0045, { sides: 4, ring: true });
  });
}

/** A mug that hangs by its handle from a hook at 0, with its mouth to one side. */
function hung(j: Joiner, look: Look, placing: Placing): void {
  j.group(placing, () => {
    const hang: Placing = { at: [0.052, -0.06, 0], turn: [0, 0, PI / 2] };
    j.group(hang, () => {
      j.turned(
        look,
        [
          [0, 0.001],
          [0.032, 0.001],
          [0.039, 0.012],
          [0.041, 0.088],
          [0.0375, 0.088],
          [0.035, 0.012],
          [0, 0.006],
        ],
        { sides: 16 },
      );
      j.tube(
        look,
        through(
          [
            [0.038, 0.072, 0],
            [0.062, 0.068, 0],
            [0.066, 0.042, 0],
            [0.038, 0.022, 0],
          ],
          7,
        ),
        0.0055,
        { sides: 5, open: true },
      );
    });
  });
  j.tube(
    brass,
    through(
      [
        [0, 0.03, 0],
        [0, 0.006, 0.001],
        [0, -0.004, 0.009],
        [0, 0.006, 0.017],
      ],
      6,
    ),
    0.0028,
    { ...placing, turn: [0, 0, 0], sides: 6 },
  );
}

/** A worktop of long staves glued side by side, with a hole in it for the basin. */
const top = { y: 0.9, back: -0.43, front: 0.3, half: 0.79 } as const;
const basin = { at: [-0.05, -0.52], hole: 0.166 } as const;
function worktop(j: Joiner): void {
  const { y, back, front: edge, half } = top;
  const staves = [0xb08860, 0xa57c55, 0xb98f66, 0xaa825a, 0xb48b61, 0xa27a54, 0xb68d64];
  const wide = (edge - back) / staves.length;
  j.block(oak, [edge - back, 0.054, half * 2], {
    at: [(edge + back) / 2, y - 0.0275, 0],
    edge: 0,
    cells: [1, 1, 4],
    bare: '-x-y+y',
  });
  // The front is one piece, worn round.
  j.block(oak, [0.05, 0.056, half * 2 + 0.004], {
    at: [edge + 0.007, y - 0.028, 0],
    edge: 0.018,
    steps: 2,
    cells: [1, 1, 5],
    bare: '-x',
  });
  const [bx, bz] = basin.at;
  staves.forEach((tint, i) => {
    const [x0, x1] = [back + i * wide, back + (i + 1) * wide];
    const lay = (from: number, to: number, a: number, b: number) => {
      if (b - a < 1e-4) return;
      j.sheet(
        { ...oak, tint },
        (u, v) => [a + (b - a) * v, y, from + (to - from) * u],
        Math.ceil(abs(to - from) / 0.25),
        1,
        // Each stave comes from another part of the tree.
        { uv: ([x, , z]) => [z + i * 1.7, x + i * 0.43] },
      );
    };
    const { hole } = basin;
    lay(-half, bz - hole, x0, x1);
    lay(bz + hole, half, x0, x1);
    // Beside the basin, before it and behind it.
    lay(bz - hole, bz + hole, x0, Math.min(x1, max(x0, bx - hole)));
    lay(bz - hole, bz + hole, max(x0, Math.min(x1, bx + hole)), x1);
  });
}

/** Pressed out of one sheet of steel, with a drain. */
function sink(j: Joiner): void {
  const [bx, bz] = basin.at;
  const round = 7;
  const line = [
    [0.194, 0.0],
    [0.192, 0.005],
    [0.168, 0.0055],
    [0.16, -0.004],
    [0.156, -0.03],
    [0.148, -0.13],
    [0.128, -0.156],
    [0.07, -0.159],
    [0, -0.162],
  ] as const;
  j.sheet(
    steel,
    (u, v) => {
      const i = Math.min(line.length - 2, Math.floor(v * (line.length - 1) + 1e-9));
      const t = v * (line.length - 1) - i;
      const [a, b] = [line[i] ?? line[0], line[i + 1] ?? line[0]];
      const [r, y] = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      const [c, s] = [cos(-u * TAU), sin(-u * TAU)];
      const far = (abs(c) ** round + abs(s) ** round) ** (-1 / round);
      return [bx + c * far * r, top.y + y, bz + s * far * r];
    },
    32,
    line.length - 1,
    { size: [1.2, 0.4] },
  );
  j.turned(
    { ...steel, tint: 0x8c9698 },
    [
      [0.03, 0.001],
      [0.027, 0.004],
      [0.021, 0.002],
    ],
    { at: [bx, top.y - 0.161, bz], sides: 18 },
  );
  j.turned(
    { tint: 0x14181b },
    [
      [0.021, 0.002],
      [0, 0.002],
    ],
    { at: [bx, top.y - 0.161, bz], sides: 18 },
  );
  // The tap, with a cross of brass on each side of it.
  const x = -0.32;
  j.turned(
    steel,
    [
      [0.03, 0],
      [0.03, 0.006],
      [0.02, 0.016],
      [0.0165, 0.03],
      [0.0165, 0.06],
      [0.012, 0.066],
    ],
    { at: [x, top.y, bz], sides: 18 },
  );
  j.tube(
    steel,
    through(
      [
        [x, 0.95, bz],
        [x, 1.12, bz],
        [x + 0.035, 1.205, bz],
        [x + 0.12, 1.232, bz],
        [x + 0.2, 1.19, bz],
        [x + 0.215, 1.13, bz],
      ],
      14,
    ),
    0.0105,
    { sides: 10 },
  );
  j.turned(
    brass,
    [
      [0.013, 0],
      [0.0145, 0.004],
      [0.0145, 0.022],
      [0.012, 0.026],
    ],
    { at: [x + 0.215, 1.118, bz], sides: 14 },
  );
  for (const side of [-1, 1]) {
    const z = bz + side * 0.1;
    j.turned(
      steel,
      [
        [0.021, 0],
        [0.021, 0.005],
        [0.012, 0.014],
        [0.011, 0.04],
        [0.014, 0.046],
        [0.014, 0.056],
        [0, 0.059],
      ],
      { at: [x, top.y, z], sides: 14 },
    );
    for (const turn of [0.5, 0.5 + PI / 2])
      j.tube(
        brass,
        [
          [-0.028, 0, 0],
          [0.028, 0, 0],
        ],
        0.0052,
        { at: [x, top.y + 0.05, z], turn: [0, turn + side, 0], sides: 8 },
      );
  }
}

/** The pot that is always on, and the kettle beside it. */
function hob(j: Joiner, g: Forge): void {
  const { y } = top;
  j.block(steel, [0.5, 0.008, 0.66], { at: [-0.05, y + 0.004, 0.36], edge: 0.003, bare: '-y' });
  j.block({ tint: 0x12181c, of: made.enamel, gloss: 0.85 }, [0.484, 0.008, 0.644], {
    at: [-0.05, y + 0.009, 0.36],
    edge: 0.003,
    cells: [2, 1, 3],
    bare: '-y',
  });
  for (const z of [0.2, 0.52]) {
    j.turned(
      iron,
      [
        [0.142, 0],
        [0.14, 0.006],
        [0.128, 0.008],
        [0.12, 0.008],
      ],
      { at: [-0.05, y + 0.013, z], sides: 28 },
    );
    for (const [r, thick] of [
      [0.151, 0.002],
      [0.112, 0.007],
    ] as const)
      g.hoop(0xff8a4a, r, thick, 26, { at: [-0.05, y + 0.0155, z], turn: across, grain: 0 });
  }
  const pot: Look = { tint: 0xc2512f, of: made.enamel, gloss: 0.72 };
  const foot: Triple = [-0.05, 0.935, 0.2];
  j.turned(
    pot,
    [
      [0, 0],
      [0.118, 0],
      [0.13, 0.008],
      [0.136, 0.03],
      [0.139, 0.158],
      [0.143, 0.162],
      [0.143, 0.168],
    ],
    { at: foot, sides: 30 },
  );
  j.turned(
    steel,
    [
      [0.1445, 0.166],
      [0.1455, 0.17],
      [0.1445, 0.175],
      [0.138, 0.177],
    ],
    { at: foot, sides: 30 },
  );
  j.turned(
    pot,
    [
      [0.138, 0.175],
      [0.13, 0.186],
      [0.1, 0.199],
      [0.05, 0.206],
      [0, 0.207],
    ],
    { at: foot, sides: 30 },
  );
  j.turned(
    brass,
    [
      [0.02, 0.205],
      [0.011, 0.211],
      [0.01, 0.222],
      [0.021, 0.229],
      [0.022, 0.236],
      [0.016, 0.242],
      [0, 0.243],
    ],
    { at: foot, sides: 18 },
  );
  for (const side of [-1, 1])
    j.tube(
      pot,
      through(
        [
          [-0.035, 0, 0.132],
          [-0.032, 0.002, 0.162],
          [0, 0.004, 0.172],
          [0.032, 0.002, 0.162],
          [0.035, 0, 0.132],
        ],
        12,
      ),
      0.0085,
      {
        at: [foot[0], foot[1] + 0.13, foot[2]],
        turn: [0, side > 0 ? PI / 2 : -PI / 2, 0],
        sides: 8,
        open: true,
      },
    );
  const kettle: Triple = [-0.05, 0.935, 0.52];
  j.turned(
    { ...steel, tint: 0xc3cacb, gloss: 0.8 },
    [
      [0, 0],
      [0.094, 0],
      [0.105, 0.007],
      [0.109, 0.022],
      [0.107, 0.042],
      [0.097, 0.075],
      [0.078, 0.106],
      [0.056, 0.126],
      [0.05, 0.131],
      [0.05, 0.136],
      [0.044, 0.138],
      [0.036, 0.145],
      [0.02, 0.15],
      [0, 0.151],
    ],
    { at: kettle, sides: 28 },
  );
  j.turned(
    dark,
    [
      [0.007, 0.15],
      [0.006, 0.157],
      [0.012, 0.163],
      [0.012, 0.17],
      [0, 0.174],
    ],
    { at: kettle, sides: 14 },
  );
  j.tube(
    { ...steel, tint: 0xc3cacb, gloss: 0.8 },
    through(
      [
        [0, 0.036, 0.09],
        [0, 0.05, 0.125],
        [0, 0.09, 0.15],
        [0, 0.122, 0.178],
      ],
      9,
    ),
    (t) => 0.022 - 0.011 * t,
    { at: kettle, sides: 12, open: true },
  );
  // Its handle goes over the top, with wood where the hand goes.
  const arch = rounded(
    [
      [-0.078, 0.1],
      [-0.1, 0.25, 0.07],
      [0.1, 0.25, 0.07],
      [0.078, 0.1],
    ],
    6,
    false,
  ).map(([z, up]): Triple => [0, up, z]);
  j.tube(steel, arch, 0.005, { at: kettle, sides: 8, open: true });
  j.tube(
    dark,
    [
      [0, 0.25, -0.05],
      [0, 0.25, -0.044],
      [0, 0.25, 0.044],
      [0, 0.25, 0.05],
    ],
    (t) => (t === 0 || t === 1 ? 0.008 : 0.0115),
    { at: kettle, sides: 12 },
  );
}

/** Half of a pepper, a carrot that is nearly done, and the knife. */
function supper(j: Joiner): void {
  j.group({ at: [0.06, top.y, -0.16], turn: [0, 0.2, 0] }, () => {
    const plank = rounded(
      [
        [-0.12, -0.15, 0.03],
        [0.12, -0.15, 0.03],
        [0.12, 0.15, 0.03],
        [-0.12, 0.15, 0.03],
      ],
      4,
    );
    j.board({ ...oak, tint: 0xc89b69 }, plank, 0.02, {
      at: [0, 0.0105, 0],
      turn: [-PI / 2, 0, 0],
      edge: 0.005,
    });
    const y = 0.021;
    j.cushion({ ...leaf, tint: 0x7fae46, gloss: 0.7 }, [0.076, 0.082, 0.09], {
      at: [-0.02, y + 0.036, 0.075],
      full: 2.3,
      steps: 5,
      shape: ([x, up, z]) => {
        const pinch = 1 - 0.13 * cos(3 * Math.atan2(z, x)) * (1 - (up / 0.05) ** 2);
        return [x * pinch, up - (x * x + z * z < 2e-4 ? sign(up) * 0.01 : 0), z * pinch];
      },
    });
    j.tube(
      { ...leaf, tint: 0x4d7434 },
      [
        [-0.02, y + 0.064, 0.075],
        [-0.016, y + 0.092, 0.078],
      ],
      0.005,
      { sides: 6 },
    );
    const carrot: Look = { tint: 0xdf7a2e, of: made.enamel, gloss: 0.35 };
    j.tube(
      carrot,
      [
        [0.05, y + 0.016, 0.02],
        [0.045, y + 0.014, -0.05],
        [0.03, y + 0.008, -0.12],
      ],
      (t) => 0.0165 - 0.011 * t,
      { sides: 12 },
    );
    for (let i = 0; i < 4; i++)
      j.turned(
        { ...carrot, tint: 0xeb9444 },
        [
          [0.0165, 0],
          [0.0165, 0.005],
          [0, 0.0055],
        ],
        {
          at: [0.056 + (i % 2) * 0.006, y + 0.001 + (i === 3 ? 0.006 : 0), 0.045 + i * 0.022],
          turn: [0, i, i === 3 ? 0.2 : 0],
          sides: 12,
        },
      );
    j.board(
      { ...steel, gloss: 0.85 },
      [
        [-0.02, 0],
        [0.075, 0],
        [0.115, 0.012],
        [0.1, 0.022],
        [-0.02, 0.026],
      ],
      0.0018,
      { at: [-0.052, y + 0.002, -0.01], turn: [-PI / 2, 0, PI / 2], edge: 0.0006 },
    );
    j.block(dark, [0.022, 0.013, 0.1], {
      at: [-0.066, y + 0.007, 0.08],
      edge: 0.0055,
    });
  });
}

/** A place to cook. */
export function galley(): Fitting {
  const j = new Joiner();
  const g = new Forge(0);
  const shell: Look = { ...grey, tint: 0x6f858d };
  j.block(rubber, [0.62, 0.08, 1.46], { at: [-0.1, 0.04, 0], edge: 0, bare: '-x-y+y' });
  // The case, lower where the basin hangs in it.
  j.block(shell, [0.686, 0.77, 1.05], {
    at: [-0.067, 0.46, 0.245],
    edge: 0.012,
    cells: [2, 3, 3],
    bare: '-x-y+y',
  });
  j.block(shell, [0.686, 0.61, 0.49], {
    at: [-0.067, 0.38, -0.525],
    edge: 0.012,
    cells: [2, 2, 1],
    bare: '-x-y+y+z',
  });
  j.block(shell, [0.686, 0.18, 0.02], { at: [-0.067, 0.755, -0.76], edge: 0, bare: '-x-y+y' });
  j.block(shell, [0.02, 0.18, 0.48], { at: [0.266, 0.755, -0.52], edge: 0, bare: '-x-y+y' });
  j.block(gap, [0.004, 0.72, 1.49], { at: [0.277, 0.46, 0], edge: 0, bare: '-x' });
  const face = 0.292;
  // Under the basin a door, in the middle three drawers, and an oven under the hob.
  front(j, cream, [0.7, 0.485], { at: [face, 0.46, -0.5] });
  grip(j, brass, 0.13, 0.024, 0.0065, { at: [face + 0.013, 0.67, -0.315] });
  for (const [y, high] of [
    [0.735, 0.15],
    [0.55, 0.206],
    [0.277, 0.33],
  ] as const) {
    front(j, cream, [high, 0.485], { at: [face, y, 0] });
    pull(j, brass, 0.13, { at: [face + 0.013, y + high / 2 - 0.06, 0] });
  }
  j.block(cream, [0.026, 0.1, 0.485], { at: [face, 0.76, 0.5], edge: 0.008, bare: '-x' });
  for (const [i, turn] of [0.7, -0.4, 0].entries()) {
    const at: Triple = [face + 0.013, 0.762, 0.62 - i * 0.075];
    j.turned(
      i === 2 ? orange : brass,
      [
        [0.022, 0],
        [0.022, 0.004],
        [0.017, 0.007],
        [0.0155, 0.021],
        [0, 0.023],
      ],
      { at, turn: out, sides: 18 },
    );
    j.block({ tint: 0x2c2418 }, [0.001, 0.012, 0.0025], {
      at: [at[0] + 0.0235, at[1] + 0.008 * cos(turn), at[2] - 0.008 * sin(turn)],
      turn: [-turn, 0, 0],
      edge: 0,
      bare: '-x',
    });
  }
  j.block(cream, [0.026, 0.59, 0.485], {
    at: [face, 0.405, 0.5],
    edge: 0.008,
    cells: [1, 2, 2],
    bare: '-x',
  });
  j.block(steel, [0.008, 0.28, 0.37], { at: [face + 0.014, 0.41, 0.5], edge: 0.004, bare: '-x' });
  j.block({ tint: 0x1a1512, of: made.enamel, gloss: 0.9 }, [0.004, 0.244, 0.334], {
    at: [face + 0.0185, 0.41, 0.5],
    edge: 0.002,
    bare: '-x',
  });
  grip(j, steel, 0.36, 0.036, 0.0085, { at: [face + 0.013, 0.63, 0.5], turn: [PI / 2, 0, 0] });
  // A cloth that dries on its rail, folded over it.
  j.sheet(
    { ...rust, of: made.cloth },
    (u, v) => {
      const t = (v - 0.5) * 2;
      const long = t < 0 ? 0.25 : 0.2;
      const wave = 0.004 * sin(u * 15 + t) * abs(t);
      const bend = Math.min(1, abs(t) * 9);
      return [
        face + 0.049 - sign(t) * 0.0105 * bend + wave,
        0.6405 + 0.0095 * (1 - bend) - long * max(0, abs(t) - 0.06),
        0.62 - u * 0.15 + 0.004 * sin(t * 7),
      ];
    },
    10,
    [0, 0.15, 0.3, 0.44, 0.47, 0.485, 0.5, 0.515, 0.53, 0.56, 0.7, 0.85, 1],
    { both: true, size: [0.15, 0.45] },
  );
  worktop(j);
  sink(j);
  hob(j, g);
  supper(j);
  // Tiles behind it, each with its own gloss, and one course of them in the blue of the walls.
  j.block({ tint: 0x8d8a7e }, [0.012, 0.512, 1.51], {
    at: [-0.402, 1.157, 0],
    edge: 0,
    cells: [1, 3, 6],
    bare: '-x-y',
  });
  const some = dice(12);
  const [rows, count] = [4, 12];
  const [high, wide] = [0.5 / rows, 1.5 / count];
  for (let row = 0; row < rows; row++)
    for (let i = 0; i < count; i++) {
      const [y, z] = [0.906 + (row + 0.5) * high, 0.75 - (i + 0.5) * wide];
      const [a, b] = [high / 2 - 0.002, wide / 2 - 0.002];
      const [c, d] = [a - 0.004, b - 0.004];
      const shade = 0.93 + some() * 0.09;
      const at = (up: number, side: number, x: number): Triple => [x, y + up, z - side];
      const [low, face_] = [-0.3955, -0.3915];
      const rim = [at(-a, -b, low), at(-a, b, low), at(a, b, low), at(a, -b, low)];
      const mid = [at(-c, -d, face_), at(-c, d, face_), at(c, d, face_), at(c, -d, face_)];
      j.facets(
        {
          tint: row === 2 ? (i % 3 === 1 ? 0xcf6a36 : 0x3f6577) : 0xe9e2cf,
          of: made.enamel,
          gloss: 0.8,
          dim: shade,
        },
        [
          mid,
          ...[0, 1, 2, 3].map((k) => {
            const n = (k + 1) % 4;
            return [rim[k], rim[n], mid[n], mid[k]].filter((p): p is Triple => p !== undefined);
          }),
        ],
      );
    }
  // A rail for what is always wanted.
  j.tube(
    brass,
    [
      [-0.355, 1.36, 0.7],
      [-0.355, 1.36, 0.02],
    ],
    0.006,
    { sides: 10 },
  );
  for (const z of [0.66, 0.06])
    j.turned(
      brass,
      [
        [0.014, 0],
        [0.013, 0.004],
        [0.006, 0.008],
        [0.006, 0.04],
      ],
      { at: [-0.3915, 1.36, z], turn: out, sides: 12 },
    );
  const hook = (z: number) => {
    j.tube(
      steel,
      [
        [-0.355, 1.3, z],
        [-0.352, 1.36, z],
        [-0.349, 1.372, z],
        [-0.361, 1.374, z],
      ],
      0.0022,
      { sides: 5 },
    );
  };
  hook(0.6);
  j.tube(
    dark,
    [
      [-0.355, 1.31, 0.6],
      [-0.355, 1.2, 0.6],
    ],
    (t) => 0.0075 - 0.002 * t,
    { sides: 8 },
  );
  j.turned(
    steel,
    [
      [0, -0.03],
      [0.022, -0.024],
      [0.034, -0.008],
      [0.036, 0.004],
      [0.0345, 0.004],
      [0.03, -0.006],
      [0, -0.026],
    ],
    { at: [-0.345, 1.165, 0.6], sides: 18, turn: [0, 0, 0.35] },
  );
  j.tube(
    steel,
    [
      [-0.355, 1.21, 0.6],
      [-0.36, 1.17, 0.6],
    ],
    0.0035,
    { sides: 6 },
  );
  hook(0.47);
  j.board(
    { ...oak, tint: 0xc09468 },
    rounded(
      [
        [-0.007, 0],
        [0.007, 0],
        [0.009, 0.1],
        [0.027, 0.125, 0.01],
        [0.026, 0.19, 0.01],
        [-0.026, 0.19, 0.01],
        [-0.027, 0.125, 0.01],
        [-0.009, 0.1],
      ],
      3,
    )
      .map(([z, y]) => [z, -y] as const)
      .reverse(),
    0.007,
    { at: [-0.352, 1.312, 0.47], turn: [0, PI / 2, 0], edge: 0.002 },
  );
  hook(0.34);
  j.turned(
    { ...iron, gloss: 0.45 },
    [
      [0.058, 0],
      [0.066, 0.004],
      [0.072, 0.02],
      [0.069, 0.02],
      [0.062, 0.007],
      [0, 0.006],
    ],
    { at: [-0.376, 1.15, 0.34], turn: out, sides: 24 },
  );
  j.block(iron, [0.007, 0.1, 0.014], { at: [-0.358, 1.266, 0.34], edge: 0.003 });
  // Herbs in a jar of clay.
  const herbs: Triple = [-0.33, top.y, -0.14];
  j.turned(
    paints.clay,
    [
      [0.032, 0],
      [0.04, 0.05],
      [0.044, 0.052],
      [0.045, 0.066],
      [0.039, 0.066],
      [0.036, 0.058],
      [0, 0.06],
    ],
    { at: herbs, sides: 18 },
  );
  for (let i = 0; i < 12; i++)
    blade(
      j,
      { ...leaf, tint: i % 3 ? 0x5a9448 : 0x7ab25c },
      { long: some(0.06, 0.1), wide: 0.026, lift: some(0.6, 1.45), steps: 3 },
      { at: [herbs[0], herbs[1] + 0.058, herbs[2]], turn: [0, i * 2.4, 0] },
    );
  // The cupboard above, and four mugs on a rail under it.
  j.block(shell, [0.35, 0.5, 1.5], {
    at: [-0.235, 1.78, 0],
    edge: 0.02,
    steps: 2,
    cells: [1, 1, 3],
    bare: '-x',
  });
  j.block(gap, [0.004, 0.44, 1.44], { at: [-0.0585, 1.785, 0], edge: 0, bare: '-x' });
  for (const side of [-1, 1]) {
    front(j, cream, [0.43, 0.71], { at: [-0.0525, 1.785, side * 0.361] });
    j.block(orange, [0.014, 0.022, 0.24], {
      at: [-0.031, 1.612, side * 0.2],
      edge: 0.006,
      bare: '-x',
    });
    for (const y of [1.64, 1.93])
      j.tube(
        steel,
        [
          [-0.05, y - 0.02, side * 0.72],
          [-0.05, y + 0.02, side * 0.72],
        ],
        0.006,
        { sides: 8 },
      );
  }
  const rail = 1.508;
  j.block(dark, [0.03, 0.022, 0.62], { at: [-0.16, rail + 0.013, -0.36], edge: 0.004 });
  for (const [i, tint] of [0xe6dcc6, 0xd8622f, 0x5b8b93, 0xc79245].entries())
    hung(
      j,
      { tint, of: made.enamel, gloss: 0.66 },
      { at: [-0.16, rail - 0.03, -0.58 + i * 0.145], turn: [0, 1.05 + (i % 2) * 0.35, 0] },
    );
  j.block(steel, [0.07, 0.012, 1.24], { at: [-0.3, 1.526, 0], edge: 0.004, bare: '+y' });
  g.box(0xffe2b4, [0.05, 0.01, 1.2], { at: [-0.3, 1.517, 0], grain: 0 });
  return {
    cabin: inCorner(
      j,
      ...[-0.45, 0.1, 0.55].map((z) => ({
        at: [-0.2, 1.46, z] as Triple,
        colour: 0xffcf8a,
        power: 0.5,
        reach: 0.55,
      })),
      { at: [-0.05, 0.94, 0.36], colour: 0xff7a3a, power: 0.6, reach: 0.14 },
    ),
    glow: g.build(0.001),
  };
}

/** A head of salad: wide leaves with a ruffled rim, and a red heart. */
export function greens(): BufferGeometry {
  const j = new Joiner();
  const some = dice(19);
  const count = 12;
  for (let i = 0; i < count; i++) {
    // From the outside inwards, each leaf a little shorter and more upright.
    const t = i / (count - 1);
    const [long, wide] = [0.2 - 0.06 * t + some(-0.01, 0.01), 0.15 - 0.07 * t];
    const [lift, droop] = [0.55 + 0.85 * t, 0.5 - 0.75 * t];
    const wave = some(0, 6);
    j.sheet(
      {
        ...leaf,
        gloss: 0.4,
        // Pale along the rib, and red at the rim of the inner ones.
        tint: (_x, _y, _z, u, v) =>
          abs(u) < 0.1 || v < 0.1 ? 0xbfd98a : v > 0.6 && t > 0.45 ? 0x9a4a63 : 0x6fa845,
        dim: (_x, _y, _z, _u, v) => 0.42 + 0.55 * v - 0.12 * t,
      },
      (u, v) => {
        const bend = lift - droop * v * 1.5;
        const [x, y] = [
          0.008 + long * v * cos((lift + bend) / 2),
          long * v * sin((lift + bend) / 2),
        ];
        const half = (wide / 2) * sin(PI * (0.08 + 0.8 * v ** 0.8)) ** 0.7;
        const ruffle = 0.011 * abs(u) ** 2 * sin(v * 7.5 + wave + sign(u) * 1.4) * v;
        const up = abs(u) ** 1.6 * half * 0.55 + ruffle;
        return [x - sin(bend) * up, y + cos(bend) * up, -u * half];
      },
      t > 0.6 ? [-1, 0, 1] : [-1, -0.55, 0, 0.55, 1],
      t > 0.6 ? 3 : 5,
      { both: true, turn: [0, i * 2.4, 0] },
    );
  }
  return unlit(j);
}

/** Two trays of salad under their own light, with the water for them below. */
export function garden(): Fitting {
  const j = new Joiner();
  const g = new Forge(0);
  const some = dice(27);
  for (const x of [-0.36, 0.3])
    for (const z of [-0.74, 0.74]) {
      j.block({ ...grey, tint: 0x7f9298 }, [0.036, 1.93, 0.036], {
        at: [x, 0.985, z],
        edge: 0.01,
        cells: [1, 5, 1],
        bare: '-y',
      });
      j.turned(
        rubber,
        [
          [0.03, 0],
          [0.032, 0.006],
          [0.026, 0.022],
        ],
        { at: [x, 0, z], sides: 14 },
      );
    }
  for (const z of [-0.74, 0.74])
    for (const y of [0.1, 1.93])
      j.block({ ...grey, tint: 0x7f9298 }, [0.63, 0.028, 0.024], {
        at: [-0.03, y, z],
        edge: 0.006,
        cells: [2, 1, 1],
        bare: '-x+x',
      });
  const [w, d] = [0.72, 1.44];
  [0.52, 1.22].forEach((y, n) => {
    // The tray, of sheet that is folded over at the rim.
    j.block(cream, [w, 0.13, d], {
      at: [-0.03, y - 0.015, 0],
      edge: 0.014,
      cells: [2, 1, 4],
      bare: '+y',
    });
    for (const s of [-1, 1]) {
      j.block(cream, [0.024, 0.05, d], {
        at: [-0.03 + s * (w / 2 - 0.012), y + 0.067, 0],
        edge: 0.008,
        cells: [1, 1, 4],
        bare: '-y',
      });
      j.block(cream, [w, 0.05, 0.024], {
        at: [-0.03, y + 0.067, s * (d / 2 - 0.012)],
        edge: 0.008,
        bare: '-y',
      });
    }
    j.block(orange, [0.01, 0.022, 1.3], {
      at: [w / 2 - 0.027, y + 0.01, 0],
      edge: 0.004,
      bare: '-x',
    });
    // What grows in it, on a card in a clip.
    for (const [i, tint] of [0x7fae46, 0xb46a8a].entries()) {
      const z = 0.36 - i * 0.72;
      j.block(brass, [0.005, 0.05, 0.11], {
        at: [w / 2 - 0.026, y - 0.037, z],
        edge: 0.002,
        bare: '-x',
      });
      j.block({ tint: 0xf0e8d4 }, [0.002, 0.038, 0.098], {
        at: [w / 2 - 0.0235, y - 0.037, z],
        edge: 0,
        bare: '-x',
      });
      j.block({ tint }, [0.001, 0.038, 0.022], {
        at: [w / 2 - 0.022, y - 0.037, z + 0.038],
        edge: 0,
        bare: '-x',
      });
      for (const [up, wide] of [
        [0.007, 0.05],
        [-0.007, 0.036],
      ] as const)
        j.block({ tint: 0x55504a }, [0.001, 0.004, wide], {
          at: [w / 2 - 0.022, y - 0.037 + up, z + 0.02 - wide / 2],
          edge: 0,
          bare: '-x',
        });
    }
    // Raked, and banked up a little against the sides.
    const heap = (x: number, z: number) => {
      const rim = max(0, 1 - (0.7 - abs(z)) / 0.08, 1 - (0.336 - abs(x + 0.03)) / 0.08);
      return (
        0.012 * rim * rim +
        (1 - rim) *
          (0.007 * sin(x * 19 + 1 + n * 2) * sin(z * 11 + n) + 0.004 * sin(z * 29 + x * 17))
      );
    };
    j.sheet(
      soil,
      (u, v) => {
        const [x, z] = [-0.366 + u * 0.672, 0.7 - v * 1.4];
        return [x, y + 0.08 + heap(x, z), z];
      },
      [0, 0.06, 0.2, 0.4, 0.6, 0.8, 0.94, 1],
      16,
      { size: [0.67, 1.4] },
    );
    for (let i = 0; i < 12; i++) {
      const [x, z, r] = [some(-0.32, 0.26), some(-0.66, 0.66), some(0.012, 0.026)];
      j.cushion({ ...soil, tint: some() > 0.75 ? 0x9b8a72 : 0x54392a }, [r * 2, r * 1.4, r * 1.8], {
        at: [x, y + 0.084 + heap(x, z), z],
        turn: [some(0, 3), some(0, 6), 0],
        full: 2.6,
        steps: 2,
        bare: '-y',
      });
    }
    // A thin hose waters each head by itself.
    const hose = through(
      [
        [-0.36, y + 0.02, -0.715],
        [-0.33, y + 0.11, -0.7],
        [-0.17, y + 0.099, -0.6],
        [-0.16, y + 0.099, 0],
        [-0.17, y + 0.099, 0.62],
      ],
      16,
    );
    j.tube(rubber, hose, 0.0065, { sides: 6 });
    for (let i = 0; i < 5; i++) {
      const z = -0.58 + i * 0.29;
      j.turned(
        orange,
        [
          [0.0085, -0.009],
          [0.0085, 0.009],
        ],
        { at: [-0.163, y + 0.099, z], turn: across, sides: 8 },
      );
    }
    // The lamp over it.
    j.block(cream, [0.5, 0.05, 1.44], {
      at: [-0.05, y + 0.622, 0],
      edge: 0.018,
      steps: 2,
      cells: [1, 1, 4],
    });
    j.block({ ...grey, dim: 1.2 }, [0.42, 0.012, 1.36], {
      at: [-0.05, y + 0.594, 0],
      edge: 0.004,
      bare: '+y',
    });
    for (const x of [-0.17, -0.05, 0.07])
      g.box(n ? 0xffe0f4 : 0xf3dcff, [0.06, 0.01, 1.3], { at: [x, y + 0.585, 0], grain: 0 });
    for (let i = 0; i < 6; i++)
      j.block({ tint: 0x262c2f }, [0.22, 0.002, 0.01], {
        at: [-0.05, y + 0.6475, (i - 2.5) * 0.04],
        edge: 0,
        bare: '-y',
      });
    for (const z of [-0.74, 0.74])
      j.block({ ...grey, tint: 0x7f9298 }, [0.62, 0.022, 0.02], {
        at: [-0.03, y + 0.622, z],
        edge: 0.005,
        bare: '-x+x',
      });
  });
  // The tank lies in two saddles, held by straps.
  const [tx, ty] = [-0.08, 0.27];
  const shape = [
    [0, -0.56],
    [0.08, -0.556],
    [0.14, -0.54],
    [0.17, -0.51],
    [0.175, -0.48],
    [0.175, 0.48],
    [0.17, 0.51],
    [0.14, 0.54],
    [0.08, 0.556],
    [0, 0.56],
  ] as const;
  j.turned({ tint: 0x57808e, of: made.enamel, gloss: 0.55 }, shape, {
    at: [tx, ty, -0.08],
    turn: across,
    sides: 32,
    solid: true,
  });
  for (const z of [-0.42, 0.26]) {
    j.block(iron, [0.36, 0.13, 0.05], { at: [tx, 0.065, z], edge: 0.008, bare: '-y' });
    j.turned(
      steel,
      [
        [0.1765, -0.016],
        [0.179, -0.013],
        [0.179, 0.013],
        [0.1765, 0.016],
      ],
      { at: [tx, ty, z], turn: across, sides: 28 },
    );
  }
  j.turned(
    brass,
    [
      [0.034, 0],
      [0.034, 0.012],
      [0.026, 0.018],
      [0.025, 0.03],
      [0, 0.032],
    ],
    { at: [tx, ty + 0.172, -0.08], sides: 18 },
  );
  // How full it is.
  j.turned(
    brass,
    [
      [0.042, 0],
      [0.042, 0.014],
      [0.038, 0.017],
      [0.036, 0.012],
    ],
    { at: [tx + 0.168, ty + 0.03, 0.06], turn: out, sides: 22 },
  );
  j.turned(
    { tint: 0xf2ead8 },
    [
      [0.037, 0.012],
      [0, 0.012],
    ],
    { at: [tx + 0.168, ty + 0.03, 0.06], turn: out, sides: 22 },
  );
  j.block({ tint: 0xc8401f }, [0.001, 0.028, 0.0035], {
    at: [tx + 0.181, ty + 0.039, 0.054],
    turn: [0.6, 0, 0],
    edge: 0,
    bare: '-x',
  });
  j.tube(
    { ...steel, tint: 0xa9b2b3 },
    through(
      [
        [tx - 0.1, ty + 0.13, -0.5],
        [-0.3, 0.46, -0.6],
        [-0.335, 0.62, -0.7],
        [-0.335, 1.24, -0.7],
      ],
      16,
    ),
    0.008,
    { sides: 8 },
  );
  // The hose, wound up on its peg, and what the hands need.
  for (let i = 0; i < 3; i++)
    j.tube(
      { tint: 0x55845f, of: made.leather, gloss: 0.35 },
      Array.from({ length: 21 }, (_, k): Triple => {
        const a = (k / 20) * TAU;
        const r = 0.104 - i * 0.006;
        return [i * 0.012, sin(a) * r * 1.12, cos(a) * r];
      }),
      0.0085,
      { at: [0.325, 0.25 - i * 0.006, 0.6], sides: 6, ring: true },
    );
  j.turned(
    brass,
    [
      [0.01, 0],
      [0.01, 0.05],
      [0.017, 0.053],
      [0.016, 0.06],
      [0, 0.062],
    ],
    { at: [0.3, 0.349, 0.6], turn: out, sides: 12 },
  );
  j.group({ at: [0.12, 0, 0.55], turn: [0, 0.5, 0] }, () => {
    const can: Look = { tint: 0xd8622f, of: made.enamel, gloss: 0.6 };
    j.turned(
      can,
      [
        [0.062, 0.004],
        [0.068, 0.01],
        [0.066, 0.14],
        [0.05, 0.158],
        [0.044, 0.159],
        [0.044, 0.15],
        [0, 0.148],
      ],
      { sides: 22, solid: true },
    );
    j.tube(
      can,
      [
        [0.055, 0.03, 0],
        [0.1, 0.07, 0],
        [0.145, 0.165, 0],
      ],
      (t) => 0.013 - 0.004 * t,
      { sides: 9 },
    );
    j.turned(
      brass,
      [
        [0.009, 0],
        [0.022, 0.018],
        [0, 0.022],
      ],
      { at: [0.142, 0.158, 0], turn: [0, 0, -0.75], sides: 14 },
    );
    j.tube(
      can,
      through(
        [
          [-0.064, 0.05, 0],
          [-0.115, 0.1, 0],
          [-0.09, 0.19, 0],
          [0, 0.2, 0],
          [0.04, 0.156, 0],
        ],
        14,
      ),
      0.0065,
      { sides: 8 },
    );
  });
  return {
    cabin: inCorner(
      j,
      ...[1.05, 1.75].flatMap((y) =>
        [-0.45, 0, 0.45].map((z) => ({
          at: [-0.03, y, z] as Triple,
          colour: y > 1.5 ? 0xffc8f0 : 0xe6c4ff,
          power: 0.55,
          reach: 0.5,
        })),
      ),
    ),
    glow: g.build(0.001),
  };
}
