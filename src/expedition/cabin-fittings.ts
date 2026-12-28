import type { BufferGeometry } from 'three';
import {
  blade,
  books,
  crystal,
  grip,
  inCorner,
  mug,
  paints,
  picture,
  pull,
  unlit,
  type Triple,
} from './cabin-bits';
import { Forge } from './forge';
import { dice, ease, Joiner, made, rounded, TAU, through, type Look } from './joinery';

/**
 * Furniture for the corners of a room. Each stands with its back to -X and faces +X, on a floor at
 * 0. What hands take hold of (home-grasps.ts) and what people walk into (habitat-solids.ts) says
 * how large each of them is.
 */
interface Fitting {
  readonly cabin: BufferGeometry;
  readonly glow?: BufferGeometry;
}
const { abs, cos, PI, sin } = Math;
const { cream, pale, orange, navy, grey, steel, brass, rubber, oak, dark, linen, sea } = paints;

/** Three tall lockers in one case, with a drawer under each. */
export function locker(): Fitting {
  const j = new Joiner();
  const shell: Look = { ...grey, tint: 0x6f858d };
  const paint: Look = { ...grey, tint: 0x8fa5a9, gloss: 0.5 };
  j.block(rubber, [0.52, 0.08, 1.5], { at: [-0.14, 0.04, 0], edge: 0, bare: '-x-y+y' });
  j.block(shell, [0.61, 1.98, 1.57], {
    at: [-0.125, 1.07, 0],
    edge: 0.028,
    steps: 2,
    cells: [2, 5, 3],
    bare: '-x-y',
  });
  // What is seen between the doors.
  j.block({ tint: 0x181d20, dim: 0.5 }, [0.006, 1.9, 1.5], {
    at: [0.182, 1.07, 0],
    edge: 0,
    bare: '-x',
  });
  const tabs = [0xe0662f, 0x3d6478, 0x7f9c5c];
  const front = (i: number) => {
    const z = (i - 1) * 0.52;
    const door = (low: number, high: number) => {
      const [y, tall] = [(low + high) / 2, high - low];
      j.block(paint, [0.034, tall, 0.488], {
        at: [0.185, y, z],
        edge: 0.011,
        steps: 2,
        cells: [1, Math.max(1, Math.round(tall / 0.35)), 1],
        bare: '-x',
      });
      // A field pressed into it, so that thin metal stays stiff.
      const [w, h] = [0.4, tall - 0.09];
      const line = rounded(
        [
          [-w / 2, -h / 2, 0.035],
          [w / 2, -h / 2, 0.035],
          [w / 2, h / 2, 0.035],
          [-w / 2, h / 2, 0.035],
        ],
        4,
      ).map(([across, up]): Triple => [0.2, y + up, z - across]);
      const [first] = line;
      if (first) line.push(first);
      j.tube({ ...paint, dim: 0.86 }, line, 0.0052, { sides: 4, ring: true });
    };
    door(0.8, 2.03);
    door(0.11, 0.79);
    // The handle, on a plate with a lock under it.
    j.block({ ...steel, tint: 0x8c9698 }, [0.006, 0.27, 0.052], {
      at: [0.204, 1.22, z + 0.15],
      edge: 0.003,
      bare: '-x',
    });
    grip(j, steel, 0.17, 0.024, 0.0105, { at: [0.204, 1.255, z + 0.15] });
    j.turned(
      brass,
      [
        [0.012, 0],
        [0.011, 0.004],
        [0, 0.005],
      ],
      { at: [0.207, 1.115, z + 0.15], turn: [0, 0, -PI / 2], sides: 12 },
    );
    j.block({ tint: 0x14181b }, [0.001, 0.011, 0.003], {
      at: [0.2125, 1.115, z + 0.15],
      edge: 0,
      bare: '-x',
    });
    pull(j, steel, 0.15, { at: [0.203, 0.605, z] });
    // A card in a frame of brass, with a corner of colour.
    j.block(brass, [0.006, 0.074, 0.178], { at: [0.203, 1.82, z - 0.06], edge: 0.003, bare: '-x' });
    j.block({ tint: 0xf0e8d4 }, [0.002, 0.056, 0.16], {
      at: [0.2065, 1.82, z - 0.06],
      edge: 0,
      bare: '-x',
    });
    j.block({ tint: tabs[i] ?? 0xe0662f }, [0.002, 0.056, 0.036], {
      at: [0.2072, 1.82, z + 0.002],
      edge: 0,
      bare: '-x',
    });
    for (const [y, wide] of [
      [1.832, 0.085],
      [1.814, 0.06],
    ] as const)
      j.block({ tint: 0x55504a }, [0.001, 0.0045, wide], {
        at: [0.2078, y, z - 0.08 + (0.085 - wide) / 2],
        edge: 0,
        bare: '-x',
      });
    // Slots for air, each under a lip of its own.
    for (let n = 0; n < 5; n++) {
      const y = 0.9 + n * 0.028;
      j.block({ tint: 0x1a1f22, dim: 0.7 }, [0.002, 0.009, 0.2], {
        at: [0.2025, y, z - 0.03],
        edge: 0,
        bare: '-x',
      });
      j.block(paint, [0.012, 0.005, 0.21], {
        at: [0.2045, y + 0.007, z - 0.03],
        turn: [0, 0, -0.5],
        edge: 0,
        bare: '-x',
      });
    }
    for (const y of [0.98, 1.86])
      j.turned(
        steel,
        [
          [0, -0.03],
          [0.007, -0.028],
          [0.007, 0.028],
          [0, 0.03],
        ],
        { at: [0.196, y, z - 0.247], sides: 8 },
      );
  };
  // The doors stand where they always did, so that whatever was hung on one still does.
  j.group({ at: [0.012, 0, 0] }, () => {
    for (let i = 0; i < 3; i++) front(i);
  });
  // Things put down on top and forgotten: a sleeping bag under two straps, and an enamel tin.
  const top = 2.06;
  j.cushion(sea, [0.27, 0.23, 0.5], {
    at: [-0.12, top + 0.113, -0.42],
    turn: [0, 0.14, 0],
    full: 3.2,
    steps: 7,
  });
  for (const z of [-0.12, 0.12])
    j.group({ at: [-0.12, top + 0.113, -0.42], turn: [0, 0.14, 0] }, () => {
      const loop = Array.from({ length: 19 }, (_, n): Triple => {
        const a = (n / 18) * TAU;
        const far = (abs(cos(a)) ** 3.2 + abs(sin(a)) ** 3.2) ** (-1 / 3.2);
        return [cos(a) * far * 0.136, sin(a) * far * 0.116, z];
      });
      j.tube(paints.hide, loop, 0.0055, { sides: 5, ring: true });
      j.block(brass, [0.006, 0.03, 0.026], { at: [0.138, 0.01, z], edge: 0.003, bare: '-x' });
    });
  j.turned(
    { ...orange, tint: (_x, y) => (y > 0.17 ? 0xe9e1cc : 0xd9612c) },
    [
      [0.078, 0],
      [0.085, 0.007],
      [0.085, 0.168],
      [0.085, 0.172],
      [0.088, 0.176],
      [0.088, 0.19],
      [0.078, 0.2],
      [0.03, 0.206],
      [0, 0.206],
    ],
    { at: [-0.04, top, 0.2], sides: 28, solid: true },
  );
  j.turned(
    brass,
    [
      [0.008, 0],
      [0.007, 0.012],
      [0.014, 0.02],
      [0.012, 0.031],
      [0, 0.034],
    ],
    { at: [-0.04, top + 0.205, 0.2], sides: 14 },
  );
  return { cabin: inCorner(j) };
}

/** A bed built into its corner, with drawers under it and a lamp to read by. */
export function bunk(): Fitting {
  const j = new Joiner();
  j.block(rubber, [0.74, 0.07, 1.54], { at: [-0.03, 0.035, 0], edge: 0, bare: '-x-y+y' });
  j.block(oak, [0.84, 0.28, 1.62], {
    at: [0, 0.21, 0],
    edge: 0.012,
    steps: 2,
    cells: [2, 1, 4],
    bare: '-x-y+y',
  });
  for (const z of [-0.4, 0.4]) {
    j.block({ tint: 0x17120e, dim: 0.6 }, [0.004, 0.212, 0.742], {
      at: [0.42, 0.2, z],
      edge: 0,
      bare: '-x',
    });
    j.block({ ...oak, tint: 0xb9916a }, [0.022, 0.2, 0.73], {
      at: [0.426, 0.2, z],
      edge: 0.006,
      steps: 2,
      bare: '-x',
    });
    pull(j, brass, 0.12, { at: [0.437, 0.232, z] });
  }
  // A raised lip, so that nobody rolls out in a swell.
  j.block(oak, [0.03, 0.075, 1.62], { at: [0.41, 0.36, 0], edge: 0.012, steps: 2, bare: '-x-y' });
  const some = dice(5);
  j.cushion(linen, [0.8, 0.17, 1.56], { at: [-0.005, 0.43, 0], full: 9, steps: 5, bare: '-y' });
  // The quilt, stitched in squares, hangs a little over the edge.
  const soft = [some(), some(), some(), some()].map((n) => n * 6);
  const quilt = (x: number, z: number) => {
    const [a, b] = [((x + 0.45) / 0.15) % 1, ((z + 0.9) / 0.17) % 1];
    const puff = (sin(a * PI) * sin(b * PI)) ** 0.45;
    const lie = 0.007 * sin(x * 7 + (soft[0] ?? 0)) + 0.006 * sin(z * 6 + x * 4 + (soft[1] ?? 0));
    return { puff, lie };
  };
  const [z0, z1] = [0.775, -0.26];
  const across = Array.from({ length: 23 }, (_, i) => i / 22);
  j.sheet(
    {
      ...navy,
      tint: 0x41637a,
      dim: (x, _y, z) => 0.62 + 0.38 * quilt(x, z).puff,
    },
    (u, v) => {
      const z = z0 + (z1 - z0) * v;
      const { puff, lie } = quilt(flatX(u), z);
      const thick = 0.012 + 0.024 * puff + lie;
      const foot = 0.035 * ease((0.07 - v) / 0.07);
      const over = flatX(u) - 0.375;
      // Past the edge of the mattress it turns down.
      if (over > 0) {
        const t = over / 0.13;
        const turn = Math.min(1, t * 1.6) * (PI / 2);
        return [
          0.375 + sin(turn) * (0.03 + thick),
          0.483 + cos(turn) * (0.03 + thick) - 0.13 * Math.max(0, t - 0.6),
          z,
        ];
      }
      return [flatX(u), 0.513 + thick - foot, z];
    },
    across,
    26,
    { uv: (_at, u, v) => [flatX(u), v * 1.03] },
  );
  // Its top end is turned back, and shows the sheet that is under it.
  j.cushion(linen, [0.83, 0.052, 0.2], {
    at: [0.0, 0.549, -0.28],
    full: 4,
    steps: 7,
    shape: ([x, y, z]) => [
      x,
      y + 0.006 * sin(x * 11) + 0.004 * sin(z * 30),
      z + 0.012 * sin(x * 5 + 1),
    ],
  });
  j.cushion({ ...paints.rust }, [0.845, 0.05, 0.3], {
    at: [0.005, 0.566, 0.52],
    full: 6,
    steps: 7,
    shape: ([x, y, z]) => [x, y + 0.005 * sin(x * 9 + 2), z + 0.01 * sin(x * 6)],
  });
  j.cushion({ ...linen, tint: 0xf1ead9 }, [0.6, 0.15, 0.38], {
    at: [-0.06, 0.575, -0.575],
    turn: [0.12, 0.07, 0.02],
    full: 2.7,
    steps: 9,
    shape: ([x, y, z]) => {
      // Drawn out at its corners, and pressed in where a head has been.
      const corner = abs(x / 0.3) * abs(z / 0.19);
      const dent = Math.exp(-((x / 0.12) ** 2) - (z / 0.1) ** 2) * (y > 0 ? 0.024 : 0);
      return [x * (1 + 0.12 * corner), y - dent, z * (1 + 0.12 * corner)];
    },
  });
  // Upright battens of oak behind it, under a cap.
  j.block({ ...dark, dim: 0.5 }, [0.012, 0.66, 1.58], {
    at: [-0.435, 0.83, 0],
    edge: 0,
    bare: '-x',
  });
  for (let i = 0; i < 26; i++)
    j.block(
      { ...oak, tint: [0xb08860, 0xb88f66, 0xa67f58][i % 3] ?? 0xb08860 },
      [0.022, 0.64, 0.053],
      {
        at: [-0.41, 0.83, (i - 12.5) * 0.0607],
        edge: 0.009,
        bare: '-x-y+y',
      },
    );
  j.block(oak, [0.06, 0.03, 1.62], { at: [-0.412, 1.158, 0], edge: 0.011, steps: 2, bare: '-x' });
  // The shelf over it, with a rail that keeps things on it.
  const board = 1.42;
  j.block(oak, [0.2, 0.028, 1.5], {
    at: [-0.34, board, 0],
    edge: 0.011,
    steps: 2,
    cells: [1, 1, 3],
    bare: '-x',
  });
  for (const z of [-0.55, 0.55])
    j.board(
      dark,
      [
        [-0.44, board - 0.14],
        [-0.42, board - 0.14],
        [-0.27, board - 0.014],
        [-0.44, board - 0.014],
      ],
      0.02,
      { at: [0, 0, z], edge: 0.004 },
    );
  j.tube(
    brass,
    [
      [-0.252, board + 0.045, -0.72],
      [-0.252, board + 0.045, 0.72],
    ],
    0.0045,
    { sides: 7 },
  );
  for (const z of [-0.715, -0.24, 0.24, 0.715])
    j.tube(
      brass,
      [
        [-0.252, board + 0.012, z],
        [-0.252, board + 0.045, z],
      ],
      0.004,
      { sides: 6, open: true },
    );
  books(j, 6, 12, { at: [-0.265, board + 0.014, 0.4] });
  mug(
    j,
    { ...cream, tint: 0x3f6d7c, gloss: 0.7 },
    { at: [-0.33, board + 0.014, 0.12], turn: [0, -0.7, 0] },
  );
  picture(j, 0.46, 0.34, { at: [-0.49, 1.83, 0.02] });
  // The lamp hangs from the shelf by a bent arm.
  j.tube(
    brass,
    through(
      [
        [-0.32, board - 0.01, -0.6],
        [-0.32, 1.36, -0.6],
        [-0.3, 1.325, -0.6],
        [-0.27, 1.3, -0.6],
      ],
      8,
    ),
    0.007,
    { sides: 8, open: true },
  );
  j.turned(
    { ...orange, tint: 0xd9612c },
    [
      [0.074, -0.052],
      [0.07, -0.02],
      [0.052, 0.018],
      [0.026, 0.042],
      [0.018, 0.062],
      [0, 0.066],
    ],
    { at: [-0.262, 1.245, -0.6], turn: [0, 0, 0.22], sides: 26 },
  );
  j.turned(
    { ...pale, dim: 1.5 },
    [
      [0.022, 0.038],
      [0.05, 0.015],
      [0.068, -0.02],
      [0.0725, -0.052],
    ],
    { at: [-0.262, 1.245, -0.6], turn: [0, 0, 0.22], sides: 26 },
  );
  const g = new Forge(0);
  g.rock(0xffdba0, 0.026, { at: [-0.258, 1.224, -0.6], grain: 0 }, 2);
  return {
    cabin: inCorner(j, { at: [-0.2, 1.12, -0.6], colour: 0xffb45c, power: 1.1, reach: 0.34 }),
    glow: g.build(0.001),
  };
}
/** Across the quilt: more points where it goes over the edge of the bed. */
function flatX(u: number): number {
  return u < 0.8 ? -0.41 + (0.785 * u) / 0.8 : 0.375 + ((u - 0.8) / 0.2) * 0.13;
}

/** Shelves of oak, with a rail along each because the floor may move. */
export function shelf(): Fitting {
  const j = new Joiner();
  const side = rounded(
    [
      [-0.43, 0],
      [-0.04, 0, 0.02],
      [-0.04, 0.55, 0.4],
      [-0.09, 1.3, 0.4],
      [-0.09, 1.9, 0.09],
      [-0.43, 1.9],
    ],
    5,
  );
  for (const s of [-1, 1]) j.board(oak, side, 0.034, { at: [0, 0, s * 0.74], edge: 0.008 });
  j.block({ ...dark, dim: 0.72 }, [0.014, 1.8, 1.45], {
    at: [-0.424, 0.98, 0],
    edge: 0,
    cells: [1, 5, 4],
    bare: '-x-y',
  });
  const depth = (y: number) => (y > 1 ? 0.325 : 0.37);
  const rows = [0.12, 0.62, 1.12, 1.62] as const;
  for (const y of rows) {
    const deep = depth(y);
    j.block(oak, [deep, 0.03, 1.446], {
      at: [-0.42 + deep / 2, y, 0],
      edge: 0.009,
      steps: 2,
      cells: [2, 1, 5],
      bare: '-x',
    });
    if (y < 0.5) continue;
    const x = -0.42 + deep - 0.018;
    j.tube(
      brass,
      [
        [x, y + 0.052, -0.722],
        [x, y + 0.052, 0.722],
      ],
      0.0045,
      { sides: 7, open: true },
    );
    for (const z of [-0.36, 0, 0.36])
      j.tube(
        brass,
        [
          [x, y + 0.012, z],
          [x, y + 0.052, z],
        ],
        0.004,
        { sides: 6, open: true },
      );
  }
  j.block(rubber, [0.33, 0.08, 1.44], { at: [-0.25, 0.05, 0], edge: 0, bare: '-x-y+y' });
  // From the top down: a print, a fern in a pot, and a find under glass.
  const [low, second, third, top] = rows.map((y) => y + 0.0155) as [number, number, number, number];
  picture(j, 0.42, 0.3, { at: [-0.36, top + 0.148, 0.36], turn: [0, 0, 0.13] });
  j.turned(
    paints.clay,
    [
      [0.066, 0],
      [0.084, 0.1],
      [0.094, 0.103],
      [0.096, 0.13],
      [0.087, 0.13],
      [0.084, 0.112],
    ],
    { at: [-0.25, top, -0.42], sides: 26, solid: true },
  );
  j.turned(
    paints.soil,
    [
      [0.085, 0.112],
      [0, 0.118],
    ],
    { at: [-0.25, top, -0.42], sides: 16 },
  );
  const some = dice(9);
  for (let i = 0; i < 17; i++) {
    const long = some(0.17, 0.3);
    blade(
      j,
      {
        ...paints.leaf,
        tint: some() > 0.3 ? 0x4d8544 : 0x82ab54,
        dim: (_x, _y, _z, _u, v) => 0.6 + 0.5 * v,
      },
      { long, wide: some(0.022, 0.034), lift: some(0.9, 1.45), droop: some(0.7, 1.5), blunt: 0.8 },
      { at: [-0.25, top + 0.11, -0.42], turn: [0, i * 2.4, 0] },
    );
  }
  books(j, 9, 3, { at: [-0.12, third, -0.7] });
  crystal(
    j,
    { tint: (_x, y) => (y > 0.1 ? 0xd9f1f4 : 0x7fb6c8), of: made.enamel, gloss: 0.95 },
    0.045,
    0.21,
    { at: [-0.23, third, 0.16], turn: [0, 0.3, 0.07] },
  );
  crystal(j, { tint: 0x9fd0dc, of: made.enamel, gloss: 0.95 }, 0.028, 0.12, {
    at: [-0.2, third, 0.225],
    turn: [0.24, 0.9, -0.12],
  });
  j.cushion({ tint: 0x8d7196, of: made.leather, gloss: 0.3 }, [0.14, 0.11, 0.17], {
    at: [-0.24, third + 0.047, 0.45],
    full: 2.4,
    steps: 6,
    shape: ([x, y, z]) => {
      const lump = 1 + 0.13 * sin(x * 60 + z * 25) * sin(z * 48 + y * 30);
      return [x * lump, y * lump, z * lump];
    },
  });
  mug(
    j,
    { ...cream, tint: 0xe7dfca, gloss: 0.7 },
    { at: [-0.16, second, -0.1], turn: [0, 0.9, 0] },
  );
  // Books that lie, a lamp with its shade on straight for once, and a bag and a basket below.
  const covers = [0x2f5168, 0xb98a3e, 0x8a4432, 0x4a6848];
  covers.forEach((tint, i) => {
    const wide = 0.3 - i * 0.022;
    j.group(
      {
        at: [-0.24, second + 0.02 + i * 0.041, 0.4],
        turn: [0, [0.02, -0.09, 0.12, -0.02][i] ?? 0, 0],
      },
      () => {
        j.block({ tint: 0xe9dfc8 }, [0.205, 0.03, wide - 0.012], {
          at: [-0.004, 0, 0],
          edge: 0,
          bare: '-x-y+y',
        });
        for (const y of [-0.0175, 0.0175])
          j.block({ tint, of: made.cloth }, [0.215, 0.004, wide], {
            at: [0, y, 0],
            edge: 0.0015,
            bare: '-x',
          });
        j.block({ tint, of: made.cloth }, [0.005, 0.038, wide], {
          at: [0.105, 0, 0],
          edge: 0.002,
          bare: '-x',
        });
      },
    );
  });
  j.turned(
    brass,
    [
      [0.058, 0],
      [0.06, 0.008],
      [0.03, 0.022],
      [0.009, 0.034],
      [0.007, 0.06],
      [0.007, 0.19],
      [0, 0.192],
    ],
    { at: [-0.2, second, -0.45], sides: 24 },
  );
  j.turned(
    { ...orange, dim: (_x, y) => 1.35 - 0.5 * ease((y - 0.13) / 0.12) },
    [
      [0.108, 0.13],
      [0.052, 0.255],
    ],
    { at: [-0.2, second, -0.45], sides: 30 },
  );
  j.turned(
    { ...pale, dim: 1.7 },
    [
      [0.0505, 0.255],
      [0.1065, 0.13],
    ],
    { at: [-0.2, second, -0.45], sides: 30 },
  );
  j.turned(
    brass,
    [
      [0.109, 0.128],
      [0.1095, 0.133],
      [0.107, 0.134],
    ],
    { at: [-0.2, second, -0.45], sides: 30 },
  );
  j.cushion(sea, [0.27, 0.27, 0.54], {
    at: [-0.23, low + 0.13, -0.36],
    full: 3,
    steps: 8,
    shape: ([x, y, z]) => [x, y + 0.012 * sin(z * 14), z],
  });
  for (const z of [-0.12, 0.12])
    j.tube(
      paints.hide,
      through(
        [
          [-0.02, -0.1, z],
          [0.1, -0.06, z],
          [0.137, 0.03, z],
          [0.1, 0.12, z],
          [0.0, 0.142, z],
        ],
        10,
      ),
      0.007,
      { at: [-0.23, low + 0.13, -0.36], sides: 6 },
    );
  j.tube(
    paints.hide,
    through(
      [
        [0.09, 0.125, -0.12],
        [0.13, 0.175, -0.06],
        [0.14, 0.182, 0],
        [0.13, 0.175, 0.06],
        [0.09, 0.125, 0.12],
      ],
      12,
    ),
    0.008,
    { at: [-0.23, low + 0.13, -0.36], sides: 7 },
  );
  j.turned(
    { tint: (_x, y) => (abs(y - 0.12) < 0.035 ? 0xb45732 : 0xcfab74), of: made.wool },
    [
      [0.125, 0],
      [0.15, 0.03],
      [0.16, 0.085],
      [0.161, 0.155],
      [0.158, 0.21],
      [0.163, 0.225],
      [0.155, 0.235],
      [0.146, 0.22],
      [0.146, 0.15],
    ],
    { at: [-0.23, low, 0.4], sides: 28, solid: true },
  );
  j.cushion(linen, [0.25, 0.13, 0.25], {
    at: [-0.23, low + 0.19, 0.4],
    full: 2.4,
    steps: 6,
    shape: ([x, y, z]) => [x, y + 0.02 * sin(x * 30) * sin(z * 26), z],
  });
  const g = new Forge(0);
  g.rock(0xffdba0, 0.03, { at: [-0.2, second + 0.17, -0.45], grain: 0 }, 2);
  return {
    cabin: inCorner(j, {
      at: [-0.13, second + 0.12, -0.45],
      colour: 0xffb45c,
      power: 1.1,
      reach: 0.28,
    }),
    glow: g.build(0.001),
  };
}

/** One young plant for the planter. It is drawn apart, because it grows. */
export function sprout(): BufferGeometry {
  const j = new Joiner();
  const some = dice(4);
  for (let i = 0; i < 9; i++) {
    const inner = i > 5;
    blade(
      j,
      {
        ...paints.leaf,
        // Its colours are those of the land it comes from.
        tint: (_x, _y, _z, u, v) => (abs(u) < 0.01 ? 0xc48a58 : v > 0.72 ? 0xbd744a : 0x8a4c34),
        dim: (_x, _y, _z, _u, v) => 0.32 + 0.6 * v,
      },
      {
        long: inner ? some(0.4, 0.52) : some(0.46, 0.66),
        wide: some(0.1, 0.13),
        lift: inner ? 1.42 : some(1.0, 1.25),
        droop: inner ? 0.35 : some(0.7, 1.15),
        steps: 6,
      },
      { turn: [0, i * 2.4, 0] },
    );
  }
  return unlit(j);
}

/** A trough on a cabinet, under a lamp that plants like. */
export function planter(): Fitting {
  const j = new Joiner();
  j.block(rubber, [0.66, 0.07, 1.5], { at: [-0.05, 0.035, 0], edge: 0, bare: '-x-y+y' });
  j.block({ ...grey, tint: 0xa9aea2 }, [0.76, 0.44, 1.58], {
    at: [-0.03, 0.285, 0],
    edge: 0.02,
    steps: 2,
    cells: [1, 1, 3],
    bare: '-x-y+y',
  });
  for (const z of [-0.385, 0.385]) {
    j.block({ tint: 0x181d20, dim: 0.6 }, [0.004, 0.372, 0.742], {
      at: [0.35, 0.28, z],
      edge: 0,
      bare: '-x',
    });
    j.block(cream, [0.022, 0.36, 0.73], {
      at: [0.356, 0.28, z],
      edge: 0.008,
      steps: 2,
      bare: '-x',
    });
    grip(j, steel, 0.13, 0.024, 0.0065, { at: [0.366, 0.37, z], turn: [PI / 2, 0, 0] });
  }
  j.block(orange, [0.014, 0.024, 1.54], { at: [0.352, 0.497, 0], edge: 0.005, bare: '-x' });
  // The trough, with a rim that is rolled over.
  const [w, d] = [0.8, 1.62];
  for (const [size, at] of [
    [
      [w, 0.23, 0.035],
      [-0.02, 0.63, d / 2 - 0.0175],
    ],
    [
      [w, 0.23, 0.035],
      [-0.02, 0.63, -d / 2 + 0.0175],
    ],
    [
      [0.035, 0.23, d - 0.06],
      [w / 2 - 0.0375, 0.63, 0],
    ],
    [
      [0.035, 0.23, d - 0.06],
      [-w / 2 - 0.0025, 0.63, 0],
    ],
  ] as const)
    j.block(cream, size, { at, edge: 0.012, steps: 2, bare: '-y' });
  const rim = rounded(
    [
      [-w / 2 + 0.005, -d / 2 + 0.018, 0.03],
      [w / 2 - 0.038, -d / 2 + 0.018, 0.03],
      [w / 2 - 0.038, d / 2 - 0.018, 0.03],
      [-w / 2 + 0.005, d / 2 - 0.018, 0.03],
    ],
    4,
  ).map(([x, z]): Triple => [x, 0.748, z]);
  const [corner] = rim;
  if (corner) rim.push(corner);
  j.tube(steel, rim, 0.0125, { sides: 8, ring: true });
  const some = dice(8);
  const heap = (x: number, z: number) =>
    0.012 * sin(x * 13 + 1) * sin(z * 9) + 0.008 * sin(z * 23 + x * 17);
  j.sheet(
    paints.soil,
    (u, v) => {
      const [x, z] = [-0.38 + u * 0.72, 0.78 - v * 1.56];
      return [x, 0.73 + heap(x, z), z];
    },
    8,
    16,
    { size: [0.72, 1.56] },
  );
  for (let i = 0; i < 22; i++) {
    const [x, z, r] = [some(-0.34, 0.3), some(-0.72, 0.72), some(0.016, 0.036)];
    j.cushion(
      { ...paints.soil, tint: some() > 0.8 ? 0x9b8a72 : 0x54392a },
      [r * 2, r * 1.4, r * 1.8],
      {
        at: [x, 0.735 + heap(x, z), z],
        turn: [some(0, 3), some(0, 6), 0],
        full: 2.6,
        steps: 2,
        bare: '-y',
      },
    );
  }
  // Two posts and the lamp, and a hose that waters each plant.
  for (const s of [-1, 1]) {
    j.tube(
      steel,
      [
        [-0.4, 0.74, s * 0.7],
        [-0.4, 1.95, s * 0.7],
      ],
      0.0145,
      { sides: 10, open: true },
    );
    j.turned(
      steel,
      [
        [0.032, 0],
        [0.032, 0.008],
        [0.015, 0.014],
      ],
      { at: [-0.4, 0.75, s * 0.7], sides: 14 },
    );
  }
  j.block(cream, [0.5, 0.075, 1.56], {
    at: [-0.17, 1.985, 0],
    edge: 0.03,
    steps: 3,
    cells: [1, 1, 3],
  });
  j.block({ ...grey, dim: 1.2 }, [0.38, 0.02, 1.44], {
    at: [-0.14, 1.945, 0],
    edge: 0.006,
    bare: '+y',
  });
  for (let i = 0; i < 7; i++)
    j.block({ tint: 0x262c2f }, [0.26, 0.002, 0.012], {
      at: [-0.17, 2.0235, (i - 3) * 0.05],
      edge: 0,
      bare: '-y',
    });
  j.tube(
    rubber,
    through(
      [
        [-0.36, 0.77, -0.7],
        [-0.345, 0.765, -0.3],
        [-0.35, 0.77, 0.2],
        [-0.345, 0.768, 0.7],
      ],
      12,
    ),
    0.008,
    { sides: 6 },
  );
  const g = new Forge(0);
  for (const x of [-0.24, -0.05])
    g.box(0xf3dcff, [0.07, 0.012, 1.36], { at: [x, 1.933, 0], grain: 0 });
  return {
    cabin: inCorner(
      j,
      ...[-0.5, 0, 0.5].map((z) => ({
        at: [-0.14, 1.75, z] as Triple,
        colour: 0xe6c4ff,
        power: 0.5,
        reach: 0.7,
      })),
    ),
    glow: g.build(0.001),
  };
}

/** Cells in a rack, with a window in each that shows how full it is. */
export function battery(): Fitting {
  const j = new Joiner();
  const g = new Forge(0);
  j.block(rubber, [0.62, 0.07, 1.5], { at: [-0.1, 0.035, 0], edge: 0, bare: '-x-y+y' });
  j.block({ ...grey, tint: 0x6f858d }, [0.7, 0.1, 1.56], {
    at: [-0.08, 0.12, 0],
    edge: 0.018,
    steps: 2,
    bare: '-x-y',
  });
  j.block({ ...grey, tint: 0x6f858d }, [0.6, 0.09, 1.56], {
    at: [-0.1, 1.765, 0],
    edge: 0.02,
    steps: 2,
    cells: [1, 1, 2],
    bare: '-x',
  });
  j.block({ ...grey, tint: 0x4c5c63, dim: 0.7 }, [0.02, 1.56, 1.5], {
    at: [-0.4, 0.94, 0],
    edge: 0,
    cells: [1, 3, 2],
    bare: '-x',
  });
  for (const z of [-0.755, 0.755])
    for (const x of [-0.36, 0.14])
      j.block(steel, [0.03, 1.56, 0.03], { at: [x, 0.945, z], edge: 0.006 });
  for (let i = 0; i < 4; i++) {
    const z = (i - 1.5) * 0.362;
    // A can with round corners, held by a strap.
    j.board(
      i % 2 ? { ...cream, tint: 0xddd4bd } : cream,
      rounded(
        [
          [-0.24, -0.158, 0.05],
          [0.24, -0.158, 0.05],
          [0.24, 0.158, 0.05],
          [-0.24, 0.158, 0.05],
        ],
        4,
      ),
      1.24,
      { at: [-0.11, 0.8, z], turn: [-PI / 2, 0, 0], edge: 0.014 },
    );
    j.behind([-0.34, 0.2, z - 0.15], [0.12, 1.4, z + 0.15]);
    for (const y of [0.32, 1.27]) {
      const loop = rounded(
        [
          [-0.242, -0.16, 0.05],
          [0.242, -0.16, 0.05],
          [0.242, 0.16, 0.05],
          [-0.242, 0.16, 0.05],
        ],
        3,
      );
      const [first] = loop;
      if (first) loop.push(first);
      j.sheet(
        orange,
        (u, v) => {
          const [a, b] = [loop[Math.floor(u)] ?? [0, 0], loop[Math.ceil(u)] ?? [0, 0]];
          const [x, d] = [a[0] + (b[0] - a[0]) * (u % 1), a[1] + (b[1] - a[1]) * (u % 1)];
          return [-0.11 + x * 1.006, y - 0.016 + v * 0.032, z - d * 1.012];
        },
        loop.map((_, n) => n),
        1,
        { uv: (_at, u, v) => [u * 0.05, v * 0.03] },
      );
    }
    // The gauge, behind a window with a frame round it.
    j.block(steel, [0.008, 0.86, 0.13], { at: [0.133, 0.8, z], edge: 0.004, bare: '-x' });
    j.block({ tint: 0x11181c }, [0.002, 0.82, 0.092], {
      at: [0.1375, 0.8, z],
      edge: 0,
      bare: '-x',
    });
    for (let n = 0; n < 12; n++)
      g.box(n > 9 ? 0xffdc97 : 0x7fe0c0, [0.002, 0.044, 0.07], {
        at: [0.139, 0.43 + n * 0.067, z],
        grain: 0,
      });
    for (const y of [0.385, 1.215])
      j.screw(steel, 0.006, { at: [0.137, y, z], turn: [0, 0, -PI / 2] });
    // Its pole, and the thick lead to the next.
    j.turned(
      rubber,
      [
        [0.052, 0],
        [0.05, 0.02],
        [0.034, 0.026],
      ],
      { at: [-0.12, 1.42, z], sides: 18 },
    );
    j.turned(
      brass,
      [
        [0.026, 0.02],
        [0.026, 0.055],
        [0.015, 0.06],
        [0.015, 0.078],
        [0, 0.08],
      ],
      { at: [-0.12, 1.42, z], sides: 14 },
    );
    if (i < 3)
      j.tube(
        i % 2 ? rubber : { ...orange, gloss: 0.25 },
        through(
          [
            [-0.12, 1.49, z],
            [-0.1, 1.58, z + 0.09],
            [-0.1, 1.585, z + 0.27],
            [-0.12, 1.49, z + 0.362],
          ],
          12,
        ),
        0.0135,
        { sides: 8 },
      );
  }
  j.block({ tint: 0xf0e8d4 }, [0.002, 0.05, 0.2], {
    at: [0.201, 1.765, -0.52],
    edge: 0,
    bare: '-x',
  });
  j.block({ tint: 0xe0662f }, [0.002, 0.05, 0.04], {
    at: [0.2015, 1.765, -0.44],
    edge: 0,
    bare: '-x',
  });
  return {
    cabin: inCorner(j, { at: [0.5, 0.9, 0], colour: 0x7fe0c0, power: 0.35, reach: 0.4 }),
    glow: g.build(0.001),
  };
}

/** Where hand tools and suits are charged: two padded forks and a lead on a hook. */
export function cradle(): Fitting {
  const j = new Joiner();
  const g = new Forge(0);
  j.block(rubber, [0.6, 0.07, 1.44], { at: [-0.1, 0.035, 0], edge: 0, bare: '-x-y+y' });
  j.block({ ...grey, tint: 0x6f858d }, [0.68, 0.66, 1.5], {
    at: [-0.09, 0.39, 0],
    edge: 0.02,
    steps: 2,
    cells: [1, 1, 3],
    bare: '-x-y+y',
  });
  for (const z of [-0.365, 0.365]) {
    j.block({ tint: 0x181d20, dim: 0.6 }, [0.004, 0.55, 0.7], {
      at: [0.25, 0.39, z],
      edge: 0,
      bare: '-x',
    });
    j.block({ ...grey, tint: 0x8fa5a9, gloss: 0.5 }, [0.024, 0.538, 0.688], {
      at: [0.258, 0.39, z],
      edge: 0.009,
      steps: 2,
      bare: '-x',
    });
    grip(j, steel, 0.13, 0.024, 0.0075, { at: [0.269, 0.57, z], turn: [PI / 2, 0, 0] });
  }
  j.board(
    oak,
    rounded(
      [
        [-0.4, -0.78, 0.03],
        [0.34, -0.78, 0.05],
        [0.34, 0.78, 0.05],
        [-0.4, 0.78, 0.03],
      ],
      4,
    ),
    0.044,
    { at: [-0.05, 0.748, 0], turn: [-PI / 2, 0, 0], edge: 0.01 },
  );
  // The board behind it.
  j.block(cream, [0.04, 0.72, 1.44], {
    at: [-0.42, 1.2, 0],
    edge: 0.016,
    steps: 2,
    cells: [1, 2, 3],
    bare: '-x',
  });
  j.block(orange, [0.006, 0.026, 1.36], { at: [-0.399, 1.5, 0], edge: 0.002, bare: '-x' });
  for (const z of [-0.68, 0.68])
    for (const y of [0.88, 1.525])
      j.screw(steel, 0.0095, { at: [-0.4, y, z], turn: [0, 0, -PI / 2] });
  for (const z of [-0.42, 0.42]) {
    j.turned(
      steel,
      [
        [0.075, 0.77],
        [0.075, 0.778],
        [0.03, 0.79],
        [0.019, 0.81],
        [0.019, 1.08],
      ],
      { at: [-0.05, 0, z], sides: 22 },
    );
    j.block(steel, [0.05, 0.03, 0.25], { at: [-0.05, 1.075, z], edge: 0.011, steps: 2 });
    for (const s of [-1, 1]) {
      j.tube(
        steel,
        through(
          [
            [-0.05, 1.08, z + s * 0.1],
            [-0.05, 1.16, z + s * 0.108],
            [-0.05, 1.25, z + s * 0.125],
          ],
          5,
        ),
        0.013,
        { sides: 10 },
      );
      j.cushion({ ...orange, of: made.leather, gloss: 0.35 }, [0.13, 0.17, 0.042], {
        at: [-0.05, 1.18, z + s * 0.092],
        turn: [s * 0.13, 0, 0],
        full: 3.4,
        steps: 5,
      });
    }
  }
  // A lead, coiled and hung up by its middle.
  j.tube(
    brass,
    [
      [-0.4, 1.4, -0.42],
      [-0.34, 1.4, -0.42],
      [-0.325, 1.425, -0.42],
    ],
    0.009,
    { sides: 10 },
  );
  const coil = Array.from({ length: 73 }, (_, i): Triple => {
    const a = (i / 24) * TAU;
    const r = 0.118 + 0.006 * sin(i * 0.7);
    return [-0.375 + i * 0.00065, 1.285 + cos(a) * r, -0.42 + sin(a) * r * 0.82];
  });
  j.tube(rubber, coil, 0.0092, { sides: 6 });
  // The gauge of what is charging.
  j.block(rubber, [0.016, 0.36, 0.5], {
    at: [-0.394, 1.26, 0.3],
    edge: 0.007,
    steps: 2,
    bare: '-x',
  });
  j.block({ tint: 0x10171b }, [0.002, 0.3, 0.44], {
    at: [-0.3855, 1.26, 0.3],
    edge: 0,
    bare: '-x',
  });
  for (let i = 0; i < 9; i++) {
    const high = 0.04 + i * 0.024;
    g.box(i > 7 ? 0xffe2b0 : 0xffb45c, [0.002, high, 0.03], {
      at: [-0.384, 1.13 + high / 2, 0.12 + i * 0.045],
      grain: 0,
    });
  }
  return {
    cabin: inCorner(j, { at: [-0.1, 1.3, 0.3], colour: 0xffb45c, power: 0.6, reach: 0.4 }),
    glow: g.build(0.001),
  };
}

/** A slice of reef behind glass. The water in it and its fish are drawn apart. */
export function tank(): Fitting {
  const j = new Joiner();
  const g = new Forge(0);
  j.block(rubber, [0.6, 0.07, 1.44], { at: [-0.08, 0.035, 0], edge: 0, bare: '-x-y+y' });
  j.block(oak, [0.684, 0.66, 1.52], {
    at: [-0.068, 0.4, 0],
    edge: 0.014,
    steps: 2,
    cells: [1, 1, 3],
    bare: '-x-y',
  });
  for (const z of [-0.5, 0, 0.5]) {
    j.block({ tint: 0x17120e, dim: 0.6 }, [0.004, 0.52, 0.47], {
      at: [0.2745, 0.39, z],
      edge: 0,
      bare: '-x',
    });
    j.block({ ...oak, tint: 0xb9916a }, [0.02, 0.51, 0.458], {
      at: [0.28, 0.39, z],
      edge: 0.006,
      steps: 2,
      bare: '-x',
    });
    j.turned(
      brass,
      [
        [0.008, 0],
        [0.008, 0.012],
        [0.017, 0.018],
        [0.016, 0.027],
        [0, 0.03],
      ],
      { at: [0.289, 0.56, z + 0.16], turn: [0, 0, -PI / 2], sides: 16 },
    );
  }
  // Sand that lies in ripples, and the wall behind it, which is darker the deeper it goes.
  const some = dice(27);
  const bed = (x: number, z: number) =>
    0.83 + 0.014 * sin(z * 19 + x * 8) + 0.03 * ease((-x - 0.02) / 0.3);
  j.sheet(
    { tint: 0xe2cd9c, of: made.leather },
    (u, v) => {
      const [x, z] = [-0.33 + u * 0.58, 0.7 - v * 1.4];
      return [x, bed(x, z), z];
    },
    7,
    18,
    { size: [0.58, 1.4] },
  );
  j.block(
    {
      tint: (_x, y) =>
        [0x143c47, 0x1d5561, 0x2b7480, 0x3c929c, 0x55b0b6][Math.round((y / 0.86 + 0.5) * 4)] ??
        0x2b7480,
    },
    [0.02, 0.86, 1.44],
    {
      at: [-0.36, 1.2, 0],
      edge: 0,
      cells: [1, 4, 1],
      bare: '-x',
    },
  );
  j.block({ tint: 0xcdb98a, dim: 1.9 }, [0.57, 0.07, 0.004], {
    at: [-0.045, 0.79, 0.712],
    edge: 0,
  });
  j.block({ tint: 0xcdb98a, dim: 1.9 }, [0.57, 0.07, 0.004], {
    at: [-0.045, 0.79, -0.712],
    edge: 0,
  });
  j.block({ tint: 0xcdb98a, dim: 1.9 }, [0.004, 0.07, 1.42], { at: [0.247, 0.79, 0], edge: 0 });
  for (let i = 0; i < 9; i++) {
    const r = some(0.07, 0.13);
    const [x, z] = [some(-0.26, 0.04), -0.58 + i * 0.145];
    const tint = [0x7d5a6a, 0x5a7a78, 0xa8765a][i % 3] ?? 0x7d5a6a;
    j.cushion(
      { tint, of: made.leather, dim: (_x, y) => 0.8 + y * 4 },
      [r * 1.8, r * (1.3 + (i % 2) * 0.5), r * 1.7],
      {
        at: [x, bed(x, z) + r * 0.3, z],
        turn: [0, some(0, 6), 0],
        full: 2.4,
        steps: 4,
        shape: ([px, py, pz]) => {
          const lump = 1 + 0.2 * sin(px * 70 + i) * sin(pz * 55 + py * 40);
          return [px * lump, py * lump, pz * lump];
        },
      },
    );
  }
  // Weed that stands in the water, and coral with short thick fingers.
  for (let i = 0; i < 16; i++) {
    const [x, z] = [some(-0.28, 0.1), some(-0.62, 0.62)];
    blade(
      j,
      {
        of: made.enamel,
        gloss: 0.2,
        tint: i % 4 ? (some() > 0.5 ? 0x3f9468 : 0x6bb274) : 0xc9708f,
        dim: (_x, _y, _z, _u, v) => 0.5 + 0.6 * v,
      },
      {
        long: some(0.24, 0.5),
        wide: some(0.018, 0.034),
        lift: 1.5,
        droop: some(-0.25, 0.4),
        steps: 5,
        blunt: 0.9,
      },
      { at: [x, bed(x, z) - 0.01, z], turn: [0, some(0, 6), 0] },
    );
  }
  for (const [x, z, tint] of [
    [0.05, -0.36, 0xe8875f],
    [0.02, 0.3, 0xd9698c],
  ] as const)
    for (let n = 0; n < 8; n++) {
      const [a, up] = [n * 2.4, some(0.06, 0.13)];
      const out = 0.02 + 0.006 * n;
      j.tube(
        { tint, of: made.leather, gloss: 0.2, dim: (_x, y) => 0.6 + (y - 0.8) * 3 },
        through(
          [
            [x, bed(x, z) - 0.01, z],
            [x + cos(a) * out, bed(x, z) + up * 0.6, z + sin(a) * out],
            [x + cos(a) * out * 1.3, bed(x, z) + up, z + sin(a) * out * 1.3],
          ],
          4,
        ),
        (t) => 0.0125 - 0.003 * t,
        { sides: 6 },
      );
    }
  for (const [x, z] of [
    [0.27, -0.72],
    [0.27, 0.72],
    [-0.37, -0.72],
    [-0.37, 0.72],
  ] as const)
    j.block(brass, [0.026, 0.92, 0.026], { at: [x, 1.19, z], edge: 0.007 });
  for (const [size, at] of [
    [
      [0.026, 0.026, 1.44],
      [0.27, 0.752, 0],
    ],
    [
      [0.62, 0.026, 0.026],
      [-0.05, 0.752, 0.72],
    ],
    [
      [0.62, 0.026, 0.026],
      [-0.05, 0.752, -0.72],
    ],
  ] as const)
    j.block(brass, size, { at, edge: 0.007 });
  j.block(oak, [0.74, 0.13, 1.54], {
    at: [-0.05, 1.705, 0],
    edge: 0.024,
    steps: 3,
    cells: [1, 1, 3],
    bare: '-x',
  });
  j.block({ ...brass }, [0.004, 0.034, 0.17], { at: [0.321, 1.705, 0], edge: 0.0015, bare: '-x' });
  g.box(0xd6fff4, [0.5, 0.012, 1.3], { at: [-0.05, 1.636, 0], grain: 0 });
  return {
    cabin: inCorner(
      j,
      ...[-0.4, 0.4].map((z) => ({
        at: [-0.02, 1.58, z] as Triple,
        colour: 0x8ff0e0,
        power: 1.0,
        reach: 0.55,
      })),
    ),
    glow: g.build(0.001),
  };
}

/** A case for one thing that is worth looking at, on a cabinet of oak. */
export function vitrine(): Fitting {
  const j = new Joiner();
  const g = new Forge(0);
  j.block(rubber, [0.54, 0.07, 0.82], { at: [-0.04, 0.035, 0], edge: 0, bare: '-x-y+y' });
  j.block(oak, [0.604, 0.79, 0.9], {
    at: [-0.028, 0.465, 0],
    edge: 0.014,
    steps: 2,
    cells: [1, 2, 2],
    bare: '-y+y',
  });
  for (const z of [-0.215, 0.215]) {
    j.block({ tint: 0x17120e, dim: 0.6 }, [0.004, 0.66, 0.41], {
      at: [0.2745, 0.45, z],
      edge: 0,
      bare: '-x',
    });
    j.block({ ...oak, tint: 0xb9916a }, [0.02, 0.65, 0.4], {
      at: [0.28, 0.45, z],
      edge: 0.006,
      steps: 2,
      bare: '-x',
    });
    j.turned(
      brass,
      [
        [0.008, 0],
        [0.008, 0.012],
        [0.016, 0.018],
        [0.015, 0.026],
        [0, 0.029],
      ],
      { at: [0.289, 0.6, z * 0.22], turn: [0, 0, -PI / 2], sides: 16 },
    );
  }
  j.board(
    dark,
    rounded(
      [
        [-0.35, -0.49, 0.03],
        [0.35, -0.49, 0.03],
        [0.35, 0.49, 0.03],
        [-0.35, 0.49, 0.03],
      ],
      4,
    ),
    0.05,
    { at: [-0.02, 0.888, 0], turn: [-PI / 2, 0, 0], edge: 0.012 },
  );
  // A plate with two lines on it, and a round of dark cloth for what is shown.
  j.block(brass, [0.004, 0.044, 0.2], { at: [0.3315, 0.888, 0], edge: 0.0015, bare: '-x' });
  for (const [y, wide] of [
    [0.896, 0.13],
    [0.88, 0.09],
  ] as const)
    j.block({ tint: 0x4a3a20 }, [0.0006, 0.004, wide], { at: [0.3338, y, 0], edge: 0, bare: '-x' });
  j.turned(
    navy,
    [
      [0.215, 0],
      [0.215, 0.03],
      [0.206, 0.046],
      [0.19, 0.05],
      [0, 0.05],
    ],
    { at: [-0.02, 0.913, 0], sides: 40 },
  );
  j.turned(
    brass,
    [
      [0.219, 0],
      [0.219, 0.012],
      [0.214, 0.012],
    ],
    { at: [-0.02, 0.913, 0], sides: 40 },
  );
  const [x0, x1, z1] = [-0.31, 0.27, 0.42];
  for (const x of [x0, x1])
    for (const z of [-z1, z1])
      j.block(brass, [0.018, 0.86, 0.018], { at: [x, 1.35, z], edge: 0.005 });
  for (const y of [0.922, 1.768]) {
    for (const z of [-z1, z1])
      j.block(brass, [x1 - x0, 0.016, 0.016], { at: [(x0 + x1) / 2, y, z], edge: 0.004 });
    for (const x of [x0, x1])
      j.block(brass, [0.016, 0.016, z1 * 2], { at: [x, y, 0], edge: 0.004 });
  }
  j.block(oak, [0.66, 0.084, 0.94], {
    at: [-0.02, 1.818, 0],
    edge: 0.02,
    steps: 3,
    cells: [1, 1, 2],
  });
  j.turned(
    steel,
    [
      [0.15, 0],
      [0.142, -0.01],
      [0.13, -0.004],
    ].reverse() as [number, number][],
    { at: [-0.02, 1.776, 0], sides: 30 },
  );
  g.tube(0xfff0cc, 0.13, 0.13, 0.006, 28, { at: [-0.02, 1.7705, 0], grain: 0 });
  return {
    cabin: inCorner(j, { at: [-0.02, 1.7, 0], colour: 0xffe0a8, power: 1.2, reach: 0.45 }),
    glow: g.build(0.001),
  };
}
